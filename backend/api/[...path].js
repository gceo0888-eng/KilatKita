/*
 * Vercel catch-all function.
 * Semua request /api/* diteruskan ke handler KilatKita.
 */
const { handler } = require("../src/server");

module.exports = handler;
