const { DatabaseSync } = require("node:sqlite");
const fs = require("fs"), path = require("path");
const file = process.env.DB_FILE || path.join(__dirname, "..", "data", "kilatkita.db");
fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
const db = new DatabaseSync(file);
db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT UNIQUE NOT NULL, pass TEXT NOT NULL,
  balance INTEGER NOT NULL DEFAULT 0 CHECK(balance>=0), created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, amount INTEGER NOT NULL, balance_after INTEGER NOT NULL,
  note TEXT NOT NULL, ref TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS products(sku TEXT PRIMARY KEY, name TEXT NOT NULL, category TEXT, brand TEXT, base_price INTEGER NOT NULL,
  sell_price INTEGER NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS orders(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, sku TEXT NOT NULL, name TEXT, brand TEXT, category TEXT,
  target TEXT NOT NULL, price INTEGER NOT NULL, status TEXT NOT NULL, sn TEXT, refunded INTEGER NOT NULL DEFAULT 0,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT);
CREATE TABLE IF NOT EXISTS topups(id TEXT PRIMARY KEY, user_id INTEGER NOT NULL, amount INTEGER NOT NULL, status TEXT NOT NULL,
  redirect_url TEXT, created_at TEXT DEFAULT CURRENT_TIMESTAMP);`);

/* Transaksi atomik. Semua perubahan saldo wajib lewat tx() dan addLedger(). */
function tx(fn) {
  db.exec("BEGIN IMMEDIATE");
  try { const r = fn(); db.exec("COMMIT"); return r; } catch (e) { db.exec("ROLLBACK"); throw e; }
}
function addLedger(userId, amount, note, ref) {
  const u = db.prepare("SELECT balance FROM users WHERE id=?").get(userId);
  if (!u) throw new Error("Pengguna tidak ditemukan");
  if (u.balance + amount < 0) { const e = new Error("Saldo tidak cukup"); e.status = 402; throw e; }
  const after = u.balance + amount;
  db.prepare("UPDATE users SET balance=? WHERE id=?").run(after, userId);
  db.prepare("INSERT INTO ledger(user_id,amount,balance_after,note,ref) VALUES(?,?,?,?,?)").run(userId, amount, after, note, ref || null);
  return after;
}
module.exports = { db, tx, addLedger };
