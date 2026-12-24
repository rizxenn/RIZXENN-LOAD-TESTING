const settings = require('../config/settings');
const { db } = require('./database');
function clientIp(req) {
  return String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
}
function assertCanStart(req) {
  const active = [...db.tests.values()].filter((t) => t.status === 'running').length;
  if (active >= settings.limits.maxActiveTests) throw new Error('Terlalu banyak tes aktif. Coba lagi sebentar lagi.');
  const ip = clientIp(req);
  const now = Date.now();
  const starts = (db.startsByIp.get(ip) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (starts.length >= settings.limits.startsPerIpPer10Minutes) throw new Error('Batas memulai tes tercapai. Coba lagi dalam 10 menit.');
  starts.push(now); db.startsByIp.set(ip, starts);
}
function assertCanBatch(req) {
  const ip = clientIp(req);
  const now = Date.now();
  const key = `batch:${ip}`;
  const starts = (db.startsByIp.get(key) || []).filter((t) => now - t < 10 * 60 * 1000);
  if (starts.length >= 600) throw new Error('Batas batch tes tercapai. Coba lagi dalam 10 menit.');
  starts.push(now); db.startsByIp.set(key, starts);
}
module.exports = { assertCanStart, assertCanBatch, clientIp };
