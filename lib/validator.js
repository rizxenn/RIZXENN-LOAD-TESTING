const net = require('net');
const settings = require('../config/settings');

function isPrivateIp(host) {
  if (net.isIPv4(host)) {
    const [a, b] = host.split('.').map(Number);
    return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
  }
  if (net.isIPv6(host)) {
    const h = host.toLowerCase();
    return h === '::1' || h.startsWith('fe8') || h.startsWith('fe9') || h.startsWith('fea') ||
      h.startsWith('feb') || h.startsWith('fc') || h.startsWith('fd') || h.startsWith('::ffff:127.') ||
      h.startsWith('::ffff:10.') || h.startsWith('::ffff:192.168.');
  }
  return false;
}
function validateTestInput(body = {}) {
  let url;
  try { url = new URL(String(body.targetUrl || '')); } catch { throw new Error('URL target tidak valid.'); }
  if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Hanya URL http:// atau https:// yang diizinkan.');
  if (url.username || url.password) throw new Error('URL tidak boleh berisi username/password.');
  const host = url.hostname.toLowerCase();
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal') ||
      host === 'metadata.google.internal' || isPrivateIp(host)) {
    throw new Error('Target lokal/private tidak diizinkan dari deployment publik.');
  }
  if (body.ownershipConfirmed !== true) {
    throw new Error('Centang konfirmasi bahwa server ini milik Anda atau Anda berizin mengetesnya.');
  }
  const method = String(body.method || settings.defaults.method).toUpperCase();
  if (!['GET', 'HEAD'].includes(method)) throw new Error('Method yang diizinkan hanya GET dan HEAD.');
  const number = (value, fallback, min, max, label) => {
    const n = Number(value ?? fallback);
    if (!Number.isFinite(n) || n < min || n > max) throw new Error(`${label} harus antara ${min} dan ${max}.`);
    return Math.floor(n);
  };
  return {
    targetUrl: url.toString(), method,
    concurrency: number(body.concurrency, settings.defaults.concurrency, 1, settings.limits.maxConcurrency, 'Concurrency'),
    durationSeconds: number(body.durationSeconds, settings.defaults.durationSeconds, 1, settings.limits.maxDurationSeconds, 'Durasi'),
    requestsPerSecond: number(body.requestsPerSecond, settings.defaults.requestsPerSecond, 1, settings.limits.maxRequestsPerSecond, 'Request per detik'),
  };
}
module.exports = { validateTestInput, isPrivateIp };
