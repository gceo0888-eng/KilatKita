/*
 * KilatKita provider integration.
 * Midtrans Snap + Digiflazz.
 */

const crypto = require("crypto");
const E = process.env;

function safeEq(a, b) {
  const x = Buffer.from(String(a || ""));
  const y = Buffer.from(String(b || ""));
  if (x.length !== y.length) return false;
  return crypto.timingSafeEqual(x, y);
}

function required(name) {
  const value = E[name];
  if (!value) {
    const error = new Error(`Konfigurasi ${name} belum tersedia`);
    error.status = 503;
    throw error;
  }
  return value;
}

async function requestJson(url, options = {}) {
  let response;
  try {
    response = await fetch(url, {
      ...options,
      signal: AbortSignal.timeout(20000),
      headers: {
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    });
  } catch (_) {
    const error = new Error("Koneksi ke penyedia layanan gagal atau timeout");
    error.status = 503;
    throw error;
  }

  const raw = await response.text();
  let data;
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch (_) {
    const error = new Error("Respons penyedia bukan JSON yang valid");
    error.status = 502;
    throw error;
  }

  if (!response.ok) {
    const message =
      data.message ||
      (Array.isArray(data.error_messages) ? data.error_messages.join(", ") : "") ||
      "Permintaan ke penyedia gagal";

    const error = new Error(message);
    error.status = response.status >= 500 ? 503 : 502;
    throw error;
  }

  return data;
}

const midtrans = {
  async createTopup(orderId, amount, user) {
    const serverKey = required("MIDTRANS_SERVER_KEY");
    const production = String(E.MIDTRANS_IS_PRODUCTION).toLowerCase() === "true";

    const endpoint = production
      ? "https://app.midtrans.com/snap/v1/transactions"
      : "https://app.sandbox.midtrans.com/snap/v1/transactions";

    const auth = Buffer.from(serverKey + ":").toString("base64");

    const result = await requestJson(endpoint, {
      method: "POST",
      headers: { Authorization: "Basic " + auth },
      body: JSON.stringify({
        transaction_details: {
          order_id: orderId,
          gross_amount: Math.round(Number(amount))
        },
        customer_details: {
          first_name: String(user.name || "Pelanggan").slice(0, 50),
          email: user.email
        }
      })
    });

    if (!result.redirect_url) {
      const error = new Error("Midtrans tidak memberikan URL pembayaran");
      error.status = 503;
      throw error;
    }

    return result.redirect_url;
  },

  verify(notification) {
    const key = E.MIDTRANS_SERVER_KEY;
    if (!key) return false;

    const signature = crypto
      .createHash("sha512")
      .update(
        String(notification.order_id || "") +
        String(notification.status_code || "") +
        String(notification.gross_amount || "") +
        key
      )
      .digest("hex");

    return safeEq(signature, notification.signature_key);
  },

  isPaid(notification) {
    return notification.transaction_status === "settlement" ||
      (
        notification.transaction_status === "capture" &&
        notification.fraud_status === "accept"
      );
  }
};

const digiflazz = {
  async priceList() {
    const username = required("DIGIFLAZZ_USERNAME");
    const apiKey = required("DIGIFLAZZ_API_KEY");

    const sign = crypto
      .createHash("md5")
      .update(username + apiKey + "pricelist")
      .digest("hex");

    const result = await requestJson(
      "https://api.digiflazz.com/v1/price-list",
      {
        method: "POST",
        body: JSON.stringify({
          cmd: "prepaid",
          username,
          sign
        })
      }
    );

    if (!Array.isArray(result.data)) {
      const error = new Error("Format daftar harga Digiflazz tidak sesuai");
      error.status = 502;
      throw error;
    }

    return result.data;
  },

  async buy(sku, target, refId) {
    const username = required("DIGIFLAZZ_USERNAME");
    const apiKey = required("DIGIFLAZZ_API_KEY");

    const sign = crypto
      .createHash("md5")
      .update(username + apiKey + refId)
      .digest("hex");

    const result = await requestJson(
      "https://api.digiflazz.com/v1/transaction",
      {
        method: "POST",
        body: JSON.stringify({
          username,
          buyer_sku_code: sku,
          customer_no: target,
          ref_id: refId,
          sign
        })
      }
    );

    if (!result.data) {
      const error = new Error("Respons transaksi Digiflazz tidak valid");
      error.status = 502;
      throw error;
    }

    return {
      status: result.data.status,
      sn: result.data.sn || null,
      message: result.data.message || ""
    };
  },

  verify(rawBody, signature) {
    const secret = E.DIGIFLAZZ_WEBHOOK_SECRET;
    if (!secret || !signature) return false;

    const expected = "sha1=" + crypto
      .createHmac("sha1", secret)
      .update(rawBody)
      .digest("hex");

    return safeEq(expected, signature);
  }
};

module.exports = { midtrans, digiflazz, safeEq };
