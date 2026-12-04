/*
 * KilatKita API handler.
 * Bisa dijalankan lokal dengan npm start dan dipakai Vercel Functions.
 */

try {
  process.loadEnvFile();
} catch (_) {
  // .env opsional; Vercel menggunakan Environment Variables.
}

const http = require("http");
const crypto = require("crypto");
const { query, tx, addLedger, ensureSchema } = require("./db");
const { midtrans, digiflazz, safeEq } = require("./providers");

const E = process.env;
const MAP = { Sukses: "Sukses", Pending: "Pending", Gagal: "Gagal" };
const hits = new Map();

function err(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function newId(prefix) {
  return prefix +
    Date.now().toString(36).toUpperCase() +
    crypto.randomBytes(4).toString("hex").toUpperCase();
}

function b64(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function mac(value) {
  return crypto.createHmac("sha256", E.APP_SECRET).update(value).digest("base64url");
}

function signToken(uid) {
  const payload = b64({ uid: String(uid), exp: Date.now() + 7 * 864e5 });
  return payload + "." + mac(payload);
}

function readToken(token) {
  const parts = String(token || "").split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) return null;
  if (!safeEq(mac(parts[0]), parts[1])) return null;

  try {
    const data = JSON.parse(Buffer.from(parts[0], "base64url").toString("utf8"));
    return data.exp > Date.now() ? data.uid : null;
  } catch (_) {
    return null;
  }
}

function hashPass(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return salt + ":" + crypto.scryptSync(password, salt, 64).toString("hex");
}

function checkPass(password, stored) {
  try {
    const [salt, hash] = String(stored).split(":");
    if (!salt || !hash) return false;
    const actual = crypto.scryptSync(password, salt, 64).toString("hex");
    return safeEq(actual, hash);
  } catch (_) {
    return false;
  }
}

function limit(ip, max = 10) {
  const now = Date.now();
  const item = hits.get(ip);

  if (!item || item.until <= now) {
    hits.set(ip, { until: now + 60000, count: 1 });
    return;
  }

  item.count += 1;
  if (item.count > max) throw err(429, "Terlalu banyak percobaan. Coba lagi sebentar.");
}

function markup(base) {
  return Math.ceil(base * (1 + (Number(E.MARKUP_PERCENT) || 0) / 100)) +
    (Number(E.MARKUP_FLAT) || 0);
}

function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    balance: Number(user.balance)
  };
}

async function readRaw(req, maxBytes = 100000) {
  // Jika platform menyediakan rawBody, gunakan byte asli untuk verifikasi webhook.
  if (req.rawBody) {
    return Buffer.isBuffer(req.rawBody)
      ? req.rawBody
      : Buffer.from(String(req.rawBody));
  }

  if (req.body !== undefined && req.body !== null && typeof req.body !== "object") {
    return Buffer.from(String(req.body));
  }

  // Untuk webhook bertanda tangan, body harus diterima sebagai raw stream.
  // Jangan mengandalkan JSON.stringify(req.body), karena serialisasi ulang
  // dapat mengubah byte dan membuat signature tidak cocok.
  if (req.body && typeof req.body === "object") {
    throw err(400, "Raw request body tidak tersedia untuk verifikasi webhook");
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;

    req.on("data", chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(err(413, "Data terlalu besar"));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on("end", () => resolve(Buffer.concat(chunks)));
    req.on("error", reject);
  });
}

async function readJson(req) {
  const raw = await readRaw(req);
  if (!raw.length) return {};
  try {
    return JSON.parse(raw.toString("utf8"));
  } catch (_) {
    throw err(400, "Format JSON tidak valid");
  }
}

async function authUser(req) {
  const header = String(req.headers.authorization || "");
  const token = header.replace(/^Bearer\s+/i, "");
  const uid = readToken(token);

  if (!uid) throw err(401, "Sesi berakhir. Silakan masuk lagi.");

  const result = await query(
    "SELECT id, name, email, balance FROM users WHERE id=$1",
    [uid]
  );

  if (!result.rows.length) throw err(401, "Pengguna tidak ditemukan");
  return result.rows[0];
}

async function refund(orderId) {
  await tx(async client => {
    const result = await client.query(
      "SELECT * FROM orders WHERE id=$1 FOR UPDATE",
      [orderId]
    );

    const order = result.rows[0];
    if (!order || order.refunded) return;

    await client.query(
      "UPDATE orders SET refunded=TRUE, updated_at=NOW() WHERE id=$1",
      [orderId]
    );

    await addLedger(
      client,
      order.user_id,
      Number(order.price),
      "Pengembalian saldo " + (order.name || orderId),
      orderId
    );
  });
}

async function setOrder(id, status, sn) {
  await tx(async client => {
    const result = await client.query(
      "SELECT id, status FROM orders WHERE id=$1 FOR UPDATE",
      [id]
    );

    if (!result.rows.length) return;

    await client.query(
      `UPDATE orders
       SET status=$1, sn=COALESCE($2,sn), updated_at=NOW()
       WHERE id=$3`,
      [status, sn || null, id]
    );

    if (status === "Gagal") {
      const full = await client.query(
        "SELECT * FROM orders WHERE id=$1 FOR UPDATE",
        [id]
      );
      const order = full.rows[0];

      if (order && !order.refunded) {
        await client.query(
          "UPDATE orders SET refunded=TRUE WHERE id=$1",
          [id]
        );
        await addLedger(
          client,
          order.user_id,
          Number(order.price),
          "Pengembalian saldo " + (order.name || id),
          id
        );
      }
    }
  });
}

async function createOrder(user, body) {
  const target = String(body.target || "").trim();
  if (!/^[0-9A-Za-z@._|\-]{3,40}$/.test(target)) {
    throw err(400, "Nomor atau tujuan tidak valid");
  }

  const productResult = await query(
    "SELECT * FROM products WHERE sku=$1 AND active=TRUE",
    [String(body.sku || "")]
  );

  const product = productResult.rows[0];
  if (!product) throw err(404, "Produk tidak tersedia");

  const id = newId("KK");

  await tx(async client => {
    const locked = await client.query(
      "SELECT balance FROM users WHERE id=$1 FOR UPDATE",
      [user.id]
    );
    if (!locked.rows.length) throw err(404, "Pengguna tidak ditemukan");

    await addLedger(
      client,
      user.id,
      -Number(product.sell_price),
      "Pesanan " + product.name,
      id
    );

    await client.query(
      `INSERT INTO orders
       (id,user_id,sku,name,brand,category,target,price,status)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,'Pending')`,
      [
        id, user.id, product.sku, product.name, product.brand,
        product.category, target, Number(product.sell_price)
      ]
    );
  });

  try {
    const response = await digiflazz.buy(product.sku, target, id);
    const status = MAP[response.status] || "Pending";
    await setOrder(id, status, response.sn);
  } catch (error) {
    /*
     * Jangan otomatis refund jika terjadi timeout atau koneksi putus:
     * distributor mungkin sudah memproses pesanan. Status tetap Pending
     * sampai webhook/status provider memastikan hasilnya.
     */
    console.error("Digiflazz order error:", error.message);
  }

  const result = await query(
    `SELECT id,name,brand,category,target,price,status,sn,created_at
     FROM orders WHERE id=$1`,
    [id]
  );

  return result.rows[0];
}

async function syncProducts() {
  const list = await digiflazz.priceList();
  let count = 0;

  await tx(async client => {
    await client.query("UPDATE products SET active=FALSE");

    for (const item of list) {
      if (
        item.buyer_product_status &&
        item.seller_product_status &&
        Number(item.price) > 0 &&
        item.buyer_sku_code
      ) {
        const base = Math.round(Number(item.price));
        await client.query(
          `INSERT INTO products
           (sku,name,category,brand,base_price,sell_price,active,updated_at)
           VALUES($1,$2,$3,$4,$5,$6,TRUE,NOW())
           ON CONFLICT(sku) DO UPDATE SET
             name=EXCLUDED.name,
             category=EXCLUDED.category,
             brand=EXCLUDED.brand,
             base_price=EXCLUDED.base_price,
             sell_price=EXCLUDED.sell_price,
             active=TRUE,
             updated_at=NOW()`,
          [
            item.buyer_sku_code,
            item.product_name || item.buyer_sku_code,
            item.category || "",
            item.brand || "",
            base,
            markup(base)
          ]
        );
        count += 1;
      }
    }
  });

  return count;
}

const routes = {
  "POST /api/auth/register": async (req, body, ip) => {
    limit(ip, 10);

    const name = String(body.name || "").trim();
    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");

    if (name.length < 2 || name.length > 40) throw err(400, "Nama harus 2 sampai 40 karakter");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw err(400, "Email tidak valid");
    if (password.length < 8 || password.length > 128) throw err(400, "Kata sandi harus 8 sampai 128 karakter");

    const result = await tx(async client => {
      const inserted = await client.query(
        `INSERT INTO users(name,email,pass)
         VALUES($1,$2,$3)
         ON CONFLICT(email) DO NOTHING
         RETURNING id,name,email,balance`,
        [name, email, hashPass(password)]
      );

      if (!inserted.rows.length) throw err(409, "Email sudah terdaftar");
      return inserted.rows[0];
    });

    return { token: signToken(result.id), user: publicUser(result) };
  },

  "POST /api/auth/login": async (req, body, ip) => {
    limit(ip, 10);

    const email = String(body.email || "").trim().toLowerCase();
    const password = String(body.password || "");
    const result = await query(
      "SELECT id,name,email,pass,balance FROM users WHERE email=$1",
      [email]
    );

    const user = result.rows[0];
    if (!user || !checkPass(password, user.pass)) {
      throw err(401, "Email atau kata sandi salah");
    }

    return {
      token: signToken(user.id),
      user: publicUser(user)
    };
  },

  "GET /api/me": async req => publicUser(await authUser(req)),

  "GET /api/products": async () => {
    const result = await query(
      `SELECT sku,name,category,brand,sell_price AS price
       FROM products WHERE active=TRUE
       ORDER BY category,brand,sell_price`
    );
    return result.rows;
  },

  "GET /api/wallet": async req => {
    const user = await authUser(req);
    const result = await query(
      `SELECT amount,balance_after,note,ref,created_at
       FROM ledger WHERE user_id=$1
       ORDER BY id DESC LIMIT 100`,
      [user.id]
    );

    return {
      balance: Number(user.balance),
      ledger: result.rows.map(row => ({
        ...row,
        amount: Number(row.amount),
        balance_after: Number(row.balance_after)
      }))
    };
  },

  "GET /api/orders": async req => {
    const user = await authUser(req);
    const result = await query(
      `SELECT id,name,brand,category,target,price,status,sn,created_at
       FROM orders WHERE user_id=$1
       ORDER BY created_at DESC LIMIT 100`,
      [user.id]
    );
    return result.rows.map(row => ({ ...row, price: Number(row.price) }));
  },

  "POST /api/orders": async (req, body) => {
    const user = await authUser(req);
    return createOrder(user, body);
  },

  "POST /api/topups": async (req, body) => {
    const user = await authUser(req);
    const amount = Math.round(Number(body.amount));

    if (!Number.isSafeInteger(amount) || amount < 10000 || amount > 5000000) {
      throw err(400, "Nominal top up Rp10.000 sampai Rp5.000.000");
    }

    const id = newId("TP");
    const redirectUrl = await midtrans.createTopup(id, amount, user);

    await query(
      `INSERT INTO topups(id,user_id,amount,status,redirect_url)
       VALUES($1,$2,$3,'Pending',$4)`,
      [id, user.id, amount, redirectUrl]
    );

    return { id, redirect_url: redirectUrl, status: "Pending" };
  },

  "POST /api/admin/sync-products": async req => {
    const configured = E.ADMIN_KEY;
    const supplied = String(req.headers["x-admin-key"] || "");

    if (!configured || !safeEq(supplied, configured)) {
      throw err(403, "Tidak diizinkan");
    }

    return { synced: await syncProducts() };
  }
};

async function handleWebhook(key, raw, req) {
  if (key === "POST /api/webhooks/midtrans" || key === "POST /webhooks/midtrans") {
    let notification;
    try {
      notification = JSON.parse(raw.toString("utf8") || "{}");
    } catch (_) {
      throw err(400, "Payload Midtrans tidak valid");
    }

    if (!midtrans.verify(notification)) {
      throw err(401, "Signature Midtrans tidak valid");
    }

    const result = await query(
      "SELECT * FROM topups WHERE id=$1",
      [String(notification.order_id)]
    );

    const topup = result.rows[0];
    if (!topup || Number(notification.gross_amount) !== Number(topup.amount)) {
      throw err(400, "Data top up tidak cocok");
    }

    if (midtrans.isPaid(notification)) {
      await tx(async client => {
        const locked = await client.query(
          "SELECT * FROM topups WHERE id=$1 FOR UPDATE",
          [topup.id]
        );
        const current = locked.rows[0];

        if (current && current.status !== "Sukses") {
          await client.query(
            "UPDATE topups SET status='Sukses' WHERE id=$1",
            [topup.id]
          );
          await addLedger(
            client,
            current.user_id,
            Number(current.amount),
            "Top up saldo",
            current.id
          );
        }
      });
    } else if (["deny", "cancel", "expire"].includes(notification.transaction_status)) {
      await query(
        `UPDATE topups SET status='Gagal'
         WHERE id=$1 AND status='Pending'`,
        [topup.id]
      );
    }

    return { ok: true };
  }

  if (key === "POST /api/webhooks/digiflazz" || key === "POST /webhooks/digiflazz") {
    const signature = req.headers["x-hub-signature"];
    if (!digiflazz.verify(raw, signature)) {
      throw err(401, "Signature Digiflazz tidak valid");
    }

    let payload;
    try {
      payload = JSON.parse(raw.toString("utf8") || "{}");
    } catch (_) {
      throw err(400, "Payload Digiflazz tidak valid");
    }

    const data = payload.data || {};
    const result = await query(
      "SELECT id,status FROM orders WHERE id=$1",
      [String(data.ref_id || "")]
    );

    const order = result.rows[0];
    const status = MAP[data.status];

    if (order && order.status === "Pending" && status) {
      await setOrder(order.id, status, data.sn || null);
    }

    return { ok: true };
  }

  throw err(404, "Webhook tidak ditemukan");
}

function cors(req, res) {
  const origin = req.headers.origin;
  const allowed = String(E.ALLOWED_ORIGIN || "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean);

  if (origin && (allowed.includes("*") || allowed.includes(origin))) {
    res.setHeader("Access-Control-Allow-Origin", allowed.includes("*") ? "*" : origin);
    res.setHeader("Vary", "Origin");
  }

  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, X-Admin-Key, X-Hub-Signature");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
}

async function handler(req, res) {
  cors(req, res);

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  const path = String(req.url || "/").split("?")[0].replace(/\/+$/, "") || "/";
  const key = req.method + " " + path;
  const ip = String(req.headers["x-forwarded-for"] || req.socket?.remoteAddress || "")
    .split(",")[0].trim();

  try {
    if (key === "GET /health" || key === "GET /api/health") {
      await ensureSchema();
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ ok: true, service: "KilatKita API", database: "connected" }));
    }

    if (
      key === "POST /api/webhooks/midtrans" ||
      key === "POST /api/webhooks/digiflazz" ||
      key === "POST /webhooks/midtrans" ||
      key === "POST /webhooks/digiflazz"
    ) {
      const raw = await readRaw(req);
      const result = await handleWebhook(key, raw, req);
      res.statusCode = 200;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify(result));
    }

    const route = routes[key];
    if (!route) {
      res.statusCode = 404;
      res.setHeader("Content-Type", "application/json");
      return res.end(JSON.stringify({ error: "Endpoint tidak ditemukan" }));
    }

    const body = req.method === "POST" ? await readJson(req) : {};
    const result = await route(req, body, ip);

    res.statusCode = 200;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify(result));
  } catch (error) {
    if (!error.status || error.status >= 500) {
      console.error("KilatKita API error:", error);
    }

    res.statusCode = error.status || 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    return res.end(JSON.stringify({
      error: error.status ? error.message : "Terjadi kesalahan di server"
    }));
  }
}

if (require.main === module) {
  const port = Number(E.PORT) || 3000;
  http.createServer(handler).listen(port, async () => {
    try {
      await ensureSchema();
      console.log("KilatKita API berjalan di http://localhost:" + port);
    } catch (error) {
      console.error("Gagal menghubungkan database:", error.message);
      process.exit(1);
    }
  });
}

module.exports = { handler };
