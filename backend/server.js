/* KilatKita API. Jalankan: npm start. Lihat .env.example untuk konfigurasi. */
try { process.loadEnvFile(); } catch (e) { /* .env opsional, bisa lewat environment hosting */ }
const http = require("http"), crypto = require("crypto");
const E = process.env;
if (!E.APP_SECRET || E.APP_SECRET.length < 32) { console.error("APP_SECRET wajib diisi minimal 32 karakter."); process.exit(1); }
const { db, tx, addLedger } = require("./db");
const { midtrans, digiflazz, safeEq } = require("./providers");

/* ---------- Util ---------- */
const b64 = o => Buffer.from(JSON.stringify(o)).toString("base64url");
const mac = s => crypto.createHmac("sha256", E.APP_SECRET).update(s).digest("base64url");
const signToken = uid => { const p = b64({ uid: uid, exp: Date.now() + 7 * 864e5 }); return p + "." + mac(p); };
function readToken(t) {
  const [p, s] = String(t || "").split(".");
  if (!p || !s || !safeEq(mac(p), s)) return null;
  try { const o = JSON.parse(Buffer.from(p, "base64url")); return o.exp > Date.now() ? o.uid : null; } catch (e) { return null; }
}
function hashPass(pw) { const s = crypto.randomBytes(16).toString("hex"); return s + ":" + crypto.scryptSync(pw, s, 64).toString("hex"); }
function checkPass(pw, st) { const [s, h] = st.split(":"); return safeEq(crypto.scryptSync(pw, s, 64).toString("hex"), h); }
const err = (status, msg) => Object.assign(new Error(msg), { status: status });
const newId = p => p + Date.now().toString(36).toUpperCase() + crypto.randomBytes(3).toString("hex").toUpperCase();
const hits = new Map();
function limit(ip, max) { const n = Date.now(), h = hits.get(ip); if (!h || h.t < n) { hits.set(ip, { t: n + 60000, c: 1 }); return; } if (++h.c > max) throw err(429, "Terlalu banyak percobaan. Coba lagi sebentar."); }
const price = base => Math.ceil(base * (1 + (+E.MARKUP_PERCENT || 0) / 100)) + (+E.MARKUP_FLAT || 0);
const pub = u => ({ id: u.id, name: u.name, email: u.email, balance: u.balance });
const MAP = { Sukses: "Sukses", Pending: "Pending", Gagal: "Gagal" };

function body(req) {
  return new Promise((res, rej) => {
    let d = ""; req.on("data", c => { d += c; if (d.length > 100000) { rej(err(413, "Data terlalu besar")); req.destroy(); } });
    req.on("end", () => res(d)); req.on("error", rej);
  });
}
function authUser(req) {
  const uid = readToken((req.headers.authorization || "").replace(/^Bearer /, ""));
  const u = uid && db.prepare("SELECT * FROM users WHERE id=?").get(uid);
  if (!u) throw err(401, "Sesi berakhir. Masuk lagi.");
  return u;
}

/* ---------- Logika bisnis ---------- */
function refund(orderId) {
  tx(() => {
    const o = db.prepare("SELECT * FROM orders WHERE id=?").get(orderId);
    if (!o || o.refunded) return;
    db.prepare("UPDATE orders SET refunded=1 WHERE id=?").run(orderId);
    addLedger(o.user_id, o.price, "Pengembalian saldo " + o.name, orderId);
  });
}
function setOrder(id, status, sn) {
  db.prepare("UPDATE orders SET status=?, sn=COALESCE(?,sn), updated_at=CURRENT_TIMESTAMP WHERE id=?").run(status, sn || null, id);
  if (status === "Gagal") refund(id);
}
async function createOrder(u, b) {
  const target = String(b.target || "").trim();
  if (!/^[0-9A-Za-z@._|\-]{3,40}$/.test(target)) throw err(400, "Nomor tujuan tidak valid");
  const p = db.prepare("SELECT * FROM products WHERE sku=? AND active=1").get(String(b.sku || ""));
  if (!p) throw err(404, "Produk tidak tersedia");
  const id = newId("KK");
  tx(() => {
    addLedger(u.id, -p.sell_price, "Pesanan " + p.name, id);
    db.prepare("INSERT INTO orders(id,user_id,sku,name,brand,category,target,price,status) VALUES(?,?,?,?,?,?,?,?,'Pending')").run(id, u.id, p.sku, p.name, p.brand, p.category, target, p.sell_price);
  });
  try {
    const r = await digiflazz.buy(p.sku, target, id);
    setOrder(id, MAP[r.status] || "Pending", r.sn);
  } catch (e) {
    if (e.status === 503) setOrder(id, "Gagal"); /* distributor belum diatur: dana dikembalikan */
    /* kesalahan jaringan: status tetap Pending, diselesaikan webhook; JANGAN refund sebelum ada kepastian */
  }
  return db.prepare("SELECT id,name,brand,category,target,price,status,sn,created_at FROM orders WHERE id=?").get(id);
}
async function syncProducts() {
  const list = await digiflazz.priceList();
  let n = 0;
  tx(() => {
    db.prepare("UPDATE products SET active=0").run();
    const st = db.prepare("INSERT INTO products(sku,name,category,brand,base_price,sell_price,active) VALUES(?,?,?,?,?,?,1) ON CONFLICT(sku) DO UPDATE SET name=excluded.name,category=excluded.category,brand=excluded.brand,base_price=excluded.base_price,sell_price=excluded.sell_price,active=1");
    list.forEach(i => { if (i.buyer_product_status && i.seller_product_status && Number(i.price) > 0) { st.run(i.buyer_sku_code, i.product_name, i.category, i.brand, Math.round(i.price), price(Math.round(i.price))); n++; } });
  });
  return n;
}

/* ---------- Rute ---------- */
const routes = {
  "POST /api/auth/register": async (req, b, ip) => {
    limit(ip, 10);
    const name = String(b.name || "").trim(), email = String(b.email || "").trim().toLowerCase(), pw = String(b.password || "");
    if (name.length < 2 || name.length > 40) throw err(400, "Nama 2 sampai 40 karakter");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw err(400, "Email tidak valid");
    if (pw.length < 8) throw err(400, "Kata sandi minimal 8 karakter");
    if (db.prepare("SELECT 1 FROM users WHERE email=?").get(email)) throw err(409, "Email sudah terdaftar");
    const r = db.prepare("INSERT INTO users(name,email,pass) VALUES(?,?,?)").run(name, email, hashPass(pw));
    return { token: signToken(Number(r.lastInsertRowid)), user: pub(db.prepare("SELECT * FROM users WHERE id=?").get(r.lastInsertRowid)) };
  },
  "POST /api/auth/login": async (req, b, ip) => {
    limit(ip, 10);
    const u = db.prepare("SELECT * FROM users WHERE email=?").get(String(b.email || "").trim().toLowerCase());
    if (!u || !checkPass(String(b.password || ""), u.pass)) throw err(401, "Email atau kata sandi salah");
    return { token: signToken(u.id), user: pub(u) };
  },
  "GET /api/me": async req => pub(authUser(req)),
  "GET /api/products": async () => db.prepare("SELECT sku,name,category,brand,sell_price AS price FROM products WHERE active=1 ORDER BY category,brand,sell_price").all(),
  "GET /api/wallet": async req => { const u = authUser(req); return { balance: u.balance, ledger: db.prepare("SELECT amount,balance_after,note,created_at FROM ledger WHERE user_id=? ORDER BY id DESC LIMIT 100").all(u.id) }; },
  "GET /api/orders": async req => db.prepare("SELECT id,name,brand,category,target,price,status,sn,created_at FROM orders WHERE user_id=? ORDER BY created_at DESC LIMIT 100").all(authUser(req).id),
  "POST /api/orders": async (req, b) => createOrder(authUser(req), b),
  "POST /api/topups": async (req, b) => {
    const u = authUser(req), amount = Math.round(Number(b.amount));
    if (!(amount >= 10000 && amount <= 5000000)) throw err(400, "Nominal top up 10.000 sampai 5.000.000");
    const id = newId("TP"), url = await midtrans.createTopup(id, amount, u);
    db.prepare("INSERT INTO topups(id,user_id,amount,status,redirect_url) VALUES(?,?,?,'Pending',?)").run(id, u.id, amount, url);
    return { id: id, redirect_url: url };
  },
  "POST /api/admin/sync-products": async req => {
    if (!E.ADMIN_KEY || !safeEq(String(req.headers["x-admin-key"] || ""), E.ADMIN_KEY)) throw err(403, "Tidak diizinkan");
    return { synced: await syncProducts() };
  }
};
/* Webhook memakai raw body agar tanda tangan bisa diverifikasi */
const hooks = {
  "POST /webhooks/midtrans": async raw => {
    const n = JSON.parse(raw || "{}");
    if (!midtrans.verify(n)) throw err(401, "Signature tidak valid");
    const t = db.prepare("SELECT * FROM topups WHERE id=?").get(String(n.order_id));
    if (!t || Number(n.gross_amount) !== t.amount) throw err(400, "Data tidak cocok");
    if (midtrans.isPaid(n)) tx(() => {
      const r = db.prepare("UPDATE topups SET status='Sukses' WHERE id=? AND status!='Sukses'").run(t.id);
      if (r.changes) addLedger(t.user_id, t.amount, "Top up saldo", t.id); /* hanya sekali */
    });
    else if (["deny", "cancel", "expire"].includes(n.transaction_status)) db.prepare("UPDATE topups SET status='Gagal' WHERE id=? AND status='Pending'").run(t.id);
    return { ok: true };
  },
  "POST /webhooks/digiflazz": async (raw, req) => {
    if (!digiflazz.verify(raw, req.headers["x-hub-signature"])) throw err(401, "Signature tidak valid");
    const d = (JSON.parse(raw || "{}").data) || {};
    const o = db.prepare("SELECT id,status FROM orders WHERE id=?").get(String(d.ref_id));
    if (o && o.status === "Pending" && MAP[d.status]) setOrder(o.id, MAP[d.status], d.sn);
    return { ok: true };
  }
};

const server = http.createServer(async (req, res) => {
  const send = (code, obj) => { res.writeHead(code, { "Content-Type": "application/json", "X-Content-Type-Options": "nosniff", "Access-Control-Allow-Origin": E.ALLOWED_ORIGIN || "", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Allow-Methods": "GET,POST,OPTIONS", "Vary": "Origin" }); res.end(JSON.stringify(obj)); };
  if (req.method === "OPTIONS") return send(204, {});
  const path = (req.url || "").split("?")[0], key = req.method + " " + path;
  try {
    const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
    if (key === "GET /health") return send(200, { ok: true });
    const raw = req.method === "POST" ? await body(req) : "";
    if (hooks[key]) return send(200, await hooks[key](raw, req));
    if (!routes[key]) return send(404, { error: "Tidak ditemukan" });
    let b = {}; try { b = raw ? JSON.parse(raw) : {}; } catch (e) { throw err(400, "Format data salah"); }
    send(200, await routes[key](req, b, ip));
  } catch (e) {
    if (!e.status) console.error(e);
    send(e.status || 500, { error: e.status ? e.message : "Terjadi kesalahan di server" });
  }
});
if (require.main === module) server.listen(+E.PORT || 3000, () => console.log("KilatKita API port " + (E.PORT || 3000)));
module.exports = server;
