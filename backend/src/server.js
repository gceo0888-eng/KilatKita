
/*
 * KilatKita API handler
 * Target: Node.js 22+, Neon PostgreSQL, Vercel Functions
 *
 * File: backend/src/server.js
 *
 * Required db.js exports:
 *   query(text, params)
 *   tx(callback)              // callback receives a PostgreSQL client
 *   addLedger(client, userId, amount, note, ref)
 *   ensureSchema()
 *
 * Required providers.js exports:
 *   midtrans.createTopup(), midtrans.verify(), midtrans.isPaid()
 *   digiflazz.priceList(), digiflazz.buy(), digiflazz.verify()
 *   safeEq()
 */

if (typeof process.loadEnvFile === "function") {
  try {
    process.loadEnvFile();
  } catch (_) {
    // .env is optional. Vercel uses Environment Variables.
  }
}

const crypto = require("crypto");
const {
  query,
  tx,
  addLedger,
  ensureSchema
} = require("./db");
const {
  midtrans,
  digiflazz,
  safeEq
} = require("./providers");

const E = process.env;

const MAP = Object.freeze({
  Sukses: "Sukses",
  Pending: "Pending",
  Gagal: "Gagal"
});

const hits = new Map();
let schemaPromise = null;

function err(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requireConfig() {
  if (!E.APP_SECRET || E.APP_SECRET.length < 32) {
    throw err(
      503,
      "APP_SECRET belum dikonfigurasi (minimal 32 karakter)"
    );
  }
}

async function readyDatabase() {
  if (!schemaPromise) {
    schemaPromise = Promise.resolve()
      .then(() => ensureSchema())
      .catch(error => {
        schemaPromise = null;
        throw error;
      });
  }

  return schemaPromise;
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
  return crypto
    .createHmac("sha256", E.APP_SECRET)
    .update(value)
    .digest("base64url");
}

function signToken(uid) {
  const payload = b64({
    uid: String(uid),
    exp: Date.now() + 7 * 864e5
  });

  return payload + "." + mac(payload);
}

function readToken(token) {
  const parts = String(token || "").split(".");

  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }

  if (!safeEq(mac(parts[0]), parts[1])) {
    return null;
  }

  try {
    const data = JSON.parse(
      Buffer.from(parts[0], "base64url").toString("utf8")
    );

    return data && data.exp > Date.now()
      ? data.uid
      : null;
  } catch (_) {
    return null;
  }
}

function hashPass(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto
    .scryptSync(password, salt, 64)
    .toString("hex");

  return salt + ":" + hash;
}

function checkPass(password, stored) {
  try {
    const parts = String(stored || "").split(":");
    const salt = parts[0];
    const expected = parts[1];

    if (!salt || !expected) return false;

    const actual = crypto
      .scryptSync(password, salt, 64)
      .toString("hex");

    return safeEq(actual, expected);
  } catch (_) {
    return false;
  }
}

function limit(ip, max = 10) {
  const now = Date.now();
  const item = hits.get(ip);

  if (!item || item.until <= now) {
    hits.set(ip, {
      until: now + 60000,
      count: 1
    });
    return;
  }

  item.count += 1;

  if (item.count > max) {
    throw err(
      429,
      "Terlalu banyak percobaan. Coba lagi sebentar."
    );
  }
}

function markup(base) {
  const percent = Number(E.MARKUP_PERCENT) || 0;
  const flat = Number(E.MARKUP_FLAT) || 0;

  return Math.ceil(base * (1 + percent / 100)) + flat;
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
  if (req.rawBody !== undefined && req.rawBody !== null) {
    return Buffer.isBuffer(req.rawBody)
      ? req.rawBody
      : Buffer.from(String(req.rawBody));
  }

  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) return req.body;

    if (typeof req.body === "string") {
      return Buffer.from(req.body);
    }

    throw err(
      400,
      "Raw request body tidak tersedia. Pastikan bodyParser=false pada Vercel."
    );
  }

  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let finished = false;

    req.on("data", chunk => {
      if (finished) return;

      size += chunk.length;

      if (size > maxBytes) {
        finished = true;
        reject(err(413, "Data terlalu besar"));
        return;
      }

      chunks.push(Buffer.from(chunk));
    });

    req.on("end", () => {
      if (finished) return;

      finished = true;
      resolve(Buffer.concat(chunks));
    });

    req.on("error", error => {
      if (finished) return;

      finished = true;
      reject(error);
    });
  });
}

async function readJson(req) {
  const raw = await readRaw(req);

  if (!raw.length) return {};

  try {
    const parsed = JSON.parse(raw.toString("utf8"));

    if (
      !parsed ||
      typeof parsed !== "object" ||
      Array.isArray(parsed)
    ) {
      throw new Error("JSON body harus berupa object");
    }

    return parsed;
  } catch (_) {
    throw err(400, "Format JSON tidak valid");
  }
}

async function authUser(req) {
  const header = String(req.headers.authorization || "");
  const token = header.replace(/^Bearer\s+/i, "");
  const uid = readToken(token);

  if (!uid) {
    throw err(401, "Sesi berakhir. Silakan masuk lagi.");
  }

  const result = await query(
    "SELECT id, name, email, balance FROM users WHERE id=$1",
    [uid]
  );

  if (!result.rows.length) {
    throw err(401, "Pengguna tidak ditemukan");
  }

  return result.rows[0];
}

async function setOrder(id, status, sn) {
  await tx(async client => {
    const result = await client.query(
      "SELECT * FROM orders WHERE id=$1 FOR UPDATE",
      [id]
    );

    const order = result.rows[0];

    if (!order) return;

    if (
      order.status === "Sukses" ||
      order.status === "Gagal"
    ) {
      return;
    }

    await client.query(
      `UPDATE orders
       SET status=$1,
           sn=COALESCE($2,sn),
           updated_at=NOW()
       WHERE id=$3`,
      [status, sn || null, id]
    );

    if (status === "Gagal" && !order.refunded) {
      await client.query(
        `UPDATE orders
         SET refunded=TRUE, updated_at=NOW()
         WHERE id=$1`,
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

  if (!product) {
    throw err(404, "Produk tidak tersedia");
  }

  const price = Number(product.sell_price);

  if (!Number.isSafeInteger(price) || price <= 0) {
    throw err(500, "Harga produk tidak valid");
  }

  const id = newId("KK");

  await tx(async client => {
    const locked = await client.query(
      "SELECT balance FROM users WHERE id=$1 FOR UPDATE",
      [user.id]
    );

    if (!locked.rows.length) {
      throw err(404, "Pengguna tidak ditemukan");
    }

    await addLedger(
      client,
      user.id,
      -price,
      "Pesanan " + product.name,
      id
    );

    await client.query(
      `INSERT INTO orders
       (id,user_id,sku,name,brand,category,target,price,status)
       VALUES($1,$2,$3,$4,$5,$6,$7,$8,'Pending')`,
      [
        id,
        user.id,
        product.sku,
        product.name,
        product.brand || "",
        product.category || "",
        target,
        price
      ]
    );
  });

  try {
    const response = await digiflazz.buy(
      product.sku,
      target,
      id
    );

    const status = MAP[response.status] || "Pending";

    await setOrder(
      id,
      status,
      response.sn || null
    );
  } catch (error) {
    // Jangan refund otomatis jika hasil transaksi belum pasti.
    console.error(
      "Digiflazz order error:",
      error.message
    );
  }

  const result = await query(
    `SELECT id,name,brand,category,target,price,status,sn,created_at
     FROM orders
     WHERE id=$1`,
    [id]
  );

  return result.rows[0] || null;
}

async function syncProducts() {
  const list = await digiflazz.priceList();

  if (!Array.isArray(list)) {
    throw err(502, "Daftar produk Digiflazz tidak valid");
  }

  let count = 0;

  await tx(async client => {
    await client.query(
      "UPDATE products SET active=FALSE"
    );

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
    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    const password = String(body.password || "");

    if (name.length < 2 || name.length > 40) {
      throw err(400, "Nama harus 2 sampai 40 karakter");
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw err(400, "Email tidak valid");
    }

    if (password.length < 8 || password.length > 128) {
      throw err(
        400,
        "Kata sandi harus 8 sampai 128 karakter"
      );
    }

    const user = await tx(async client => {
      const inserted = await client.query(
        `INSERT INTO users(name,email,pass)
         VALUES($1,$2,$3)
         ON CONFLICT(email) DO NOTHING
         RETURNING id,name,email,balance`,
        [name, email, hashPass(password)]
      );

      if (!inserted.rows.length) {
        throw err(409, "Email sudah terdaftar");
      }

      return inserted.rows[0];
    });

    return {
      token: signToken(user.id),
      user: publicUser(user)
    };
  },

  "POST /api/auth/login": async (req, body, ip) => {
    limit(ip, 10);

    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    const password = String(body.password || "");

    const result = await query(
      `SELECT id,name,email,pass,balance
       FROM users
       WHERE email=$1`,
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

  "GET /api/me": async req => {
    return publicUser(await authUser(req));
  },

  "GET /api/products": async () => {
    const result = await query(
      `SELECT sku,name,category,brand,
              sell_price AS price
       FROM products
       WHERE active=TRUE
       ORDER BY category,brand,sell_price`
    );

    return result.rows;
  },

  "GET /api/wallet": async req => {
    const user = await authUser(req);

    const result = await query(
      `SELECT amount,balance_after,note,ref,created_at
       FROM ledger
       WHERE user_id=$1
       ORDER BY id DESC
       LIMIT 100`,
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
      `SELECT id,name,brand,category,target,
              price,status,sn,created_at
       FROM orders
       WHERE user_id=$1
       ORDER BY created_at DESC
       LIMIT 100`,
      [user.id]
    );

    return result.rows.map(row => ({
      ...row,
      price: Number(row.price)
    }));
  },

  "POST /api/orders": async (req, body) => {
    const user = await authUser(req);
    return createOrder(user, body);
  },

  "POST /api/topups": async (req, body) => {
    const user = await authUser(req);
    const amount = Math.round(Number(body.amount));

    if (
      !Number.isSafeInteger(amount) ||
      amount < 10000 ||
      amount > 5000000
    ) {
      throw err(
        400,
        "Nominal top up Rp10.000 sampai Rp5.000.000"
      );
    }

    const id = newId("TP");

    const redirectUrl = await midtrans.createTopup(
      id,
      amount,
      user
    );

    await query(
      `INSERT INTO topups
       (id,user_id,amount,status,redirect_url)
       VALUES($1,$2,$3,'Pending',$4)`,
      [id, user.id, amount, redirectUrl]
    );

    return {
      id,
      redirect_url: redirectUrl,
      status: "Pending"
    };
  },

  "POST /api/admin/sync-products": async req => {
    const configured = E.ADMIN_KEY;
    const supplied = String(
      req.headers["x-admin-key"] || ""
    );

    if (!configured || !safeEq(supplied, configured)) {
      throw err(403, "Tidak diizinkan");
    }

    return {
      synced: await syncProducts()
    };
  }
};

async function handleWebhook(key, raw, req) {
  if (
    key === "POST /api/webhooks/midtrans" ||
    key === "POST /webhooks/midtrans"
  ) {
    let notification;

    try {
      notification = JSON.parse(
        raw.toString("utf8") || "{}"
      );
    } catch (_) {
      throw err(400, "Payload Midtrans tidak valid");
    }

    if (!midtrans.verify(notification)) {
      throw err(401, "Signature Midtrans tidak valid");
    }

    const result = await query(
      "SELECT * FROM topups WHERE id=$1",
      [String(notification.order_id || "")]
    );

    const topup = result.rows[0];

    if (
      !topup ||
      Number(notification.gross_amount) !== Number(topup.amount)
    ) {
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
            `UPDATE topups
             SET status='Sukses'
             WHERE id=$1`,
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
    } else if (
      ["deny", "cancel", "expire"].includes(
        notification.transaction_status
      )
    ) {
      await query(
        `UPDATE topups
         SET status='Gagal'
         WHERE id=$1 AND status='Pending'`,
        [topup.id]
      );
    }

    return { ok: true };
  }

  if (
    key === "POST /api/webhooks/digiflazz" ||
    key === "POST /webhooks/digiflazz"
  ) {
    const signature = req.headers["x-hub-signature"];

    if (!digiflazz.verify(raw, signature)) {
      throw err(401, "Signature Digiflazz tidak valid");
    }

    let payload;

    try {
      payload = JSON.parse(
        raw.toString("utf8") || "{}"
      );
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

    if (
      order &&
      order.status === "Pending" &&
      status
    ) {
      await setOrder(
        order.id,
        status,
        data.sn || null
      );
    }

    return { ok: true };
  }

  throw err(404, "Webhook tidak ditemukan");
}

function applyCors(req, res) {
  const origin = req.headers.origin;

  const allowed = String(E.ALLOWED_ORIGIN || "")
    .split(",")
    .map(value => value.trim())
    .filter(Boolean);

  if (
    origin &&
    (allowed.includes("*") || allowed.includes(origin))
  ) {
    res.setHeader(
      "Access-Control-Allow-Origin",
      allowed.includes("*") ? "*" : origin
    );

    res.setHeader("Vary", "Origin");
  }

  res.setHeader(
    "Access-Control-Allow-Headers",
    "Authorization, Content-Type, X-Admin-Key, X-Hub-Signature"
  );

  res.setHeader(
    "Access-Control-Allow-Methods",
    "GET, POST, OPTIONS"
  );

  res.setHeader("Access-Control-Max-Age", "86400");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Cache-Control", "no-store");
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader(
    "Content-Type",
    "application/json; charset=utf-8"
  );

  return res.end(JSON.stringify(data));
}

async function handler(req, res) {
  applyCors(req, res);

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  try {
    requireConfig();
    await readyDatabase();

    const path = String(req.url || "/")
      .split("?")[0]
      .replace(/\/+$/, "") || "/";

    const key = req.method + " " + path;

    const ip = String(
      req.headers["x-forwarded-for"] ||
      req.socket?.remoteAddress ||
      ""
    )
      .split(",")[0]
      .trim();

    if (
      key === "GET /health" ||
      key === "GET /api/health"
    ) {
      return sendJson(res, 200, {
        ok: true,
        service: "KilatKita API",
        database: "connected"
      });
    }

    if (
      key === "POST /api/webhooks/midtrans" ||
      key === "POST /api/webhooks/digiflazz" ||
      key === "POST /webhooks/midtrans" ||
      key === "POST /webhooks/digiflazz"
    ) {
      const raw = await readRaw(req);
      const result = await handleWebhook(key, raw, req);

      return sendJson(res, 200, result);
    }

    const route = routes[key];

    if (!route) {
      return sendJson(res, 404, {
        error: "Endpoint tidak ditemukan"
      });
    }

    const body = req.method === "POST"
      ? await readJson(req)
      : {};

    const result = await route(req, body, ip);

    return sendJson(res, 200, result);
  } catch (error) {
    if (!error.status || error.status >= 500) {
      console.error("KilatKita API error:", error);
    }

    return sendJson(
      res,
      error.status || 500,
      {
        error: error.status
          ? error.message
          : "Terjadi kesalahan di server"
      }
    );
  }
}

module.exports = { handler };
