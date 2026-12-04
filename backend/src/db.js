/*
 * KilatKita database layer: Neon PostgreSQL.
 * Semua query menggunakan parameter terikat ($1, $2, ...).
 */

const { Pool, neonConfig } = require("@neondatabase/serverless");
const WebSocket = require("ws");

neonConfig.webSocketConstructor = WebSocket;

if (!process.env.DATABASE_URL) {
  throw new Error("DATABASE_URL belum diatur. Tambahkan connection string Neon.");
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000
});

let schemaPromise;

async function ensureSchema() {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      await pool.query(`
        CREATE TABLE IF NOT EXISTS users (
          id BIGSERIAL PRIMARY KEY,
          name VARCHAR(40) NOT NULL,
          email VARCHAR(254) UNIQUE NOT NULL,
          pass TEXT NOT NULL,
          balance BIGINT NOT NULL DEFAULT 0 CHECK (balance >= 0),
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS ledger (
          id BIGSERIAL PRIMARY KEY,
          user_id BIGINT NOT NULL REFERENCES users(id),
          amount BIGINT NOT NULL,
          balance_after BIGINT NOT NULL,
          note TEXT NOT NULL,
          ref TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS ledger_user_created_idx
          ON ledger(user_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS products (
          sku TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          category TEXT,
          brand TEXT,
          base_price BIGINT NOT NULL,
          sell_price BIGINT NOT NULL,
          active BOOLEAN NOT NULL DEFAULT TRUE,
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE TABLE IF NOT EXISTS orders (
          id TEXT PRIMARY KEY,
          user_id BIGINT NOT NULL REFERENCES users(id),
          sku TEXT NOT NULL,
          name TEXT,
          brand TEXT,
          category TEXT,
          target TEXT NOT NULL,
          price BIGINT NOT NULL,
          status TEXT NOT NULL,
          sn TEXT,
          refunded BOOLEAN NOT NULL DEFAULT FALSE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS orders_user_created_idx
          ON orders(user_id, created_at DESC);

        CREATE TABLE IF NOT EXISTS topups (
          id TEXT PRIMARY KEY,
          user_id BIGINT NOT NULL REFERENCES users(id),
          amount BIGINT NOT NULL,
          status TEXT NOT NULL,
          redirect_url TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );

        CREATE INDEX IF NOT EXISTS topups_user_created_idx
          ON topups(user_id, created_at DESC);
      `);
    })().catch(error => {
      schemaPromise = null;
      throw error;
    });
  }

  return schemaPromise;
}

async function query(text, params = []) {
  await ensureSchema();
  return pool.query(text, params);
}

async function tx(callback) {
  await ensureSchema();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");
    const result = await callback(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch (_) {}
    throw error;
  } finally {
    client.release();
  }
}

async function addLedger(client, userId, amount, note, ref = null) {
  const value = Math.round(Number(amount));

  if (!Number.isSafeInteger(value) || value === 0) {
    throw new Error("Nominal ledger tidak valid");
  }

  const result = await client.query(
    "SELECT balance FROM users WHERE id=$1 FOR UPDATE",
    [userId]
  );

  if (!result.rows.length) {
    const error = new Error("Pengguna tidak ditemukan");
    error.status = 404;
    throw error;
  }

  const current = Number(result.rows[0].balance);
  const next = current + value;

  if (next < 0) {
    const error = new Error("Saldo tidak cukup");
    error.status = 402;
    throw error;
  }

  await client.query(
    "UPDATE users SET balance=$1 WHERE id=$2",
    [next, userId]
  );

  await client.query(
    `INSERT INTO ledger(user_id, amount, balance_after, note, ref)
     VALUES($1,$2,$3,$4,$5)`,
    [userId, value, next, note, ref]
  );

  return next;
}

module.exports = { pool, query, tx, addLedger, ensureSchema };
