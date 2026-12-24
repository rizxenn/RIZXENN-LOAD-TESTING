// Penyimpanan in-memory untuk demo/serverless. Data bisa hilang saat instance berganti.
// Untuk produksi, ganti modul ini dengan database eksternal (mis. Postgres/Redis).
const db = globalThis.__rizxennDb || (globalThis.__rizxennDb = { tests: new Map(), history: [], startsByIp: new Map() });
function saveHistory(summary) {
  const existing = db.history.findIndex((item) => item.id === summary.id);
  if (existing >= 0) db.history[existing] = summary; else db.history.unshift(summary);
  db.history = db.history.slice(0, 100);
}
module.exports = { db, saveHistory };
