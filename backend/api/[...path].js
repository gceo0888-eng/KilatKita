
/*
 * KilatKita Vercel API Catch-All
 * Meneruskan request ke handler utama.
 * Raw body dipertahankan untuk verifikasi webhook.
 */

const { handler } = require("../src/server");

module.exports = handler;

module.exports.config = {
  api: {
    bodyParser: false
  }
};
