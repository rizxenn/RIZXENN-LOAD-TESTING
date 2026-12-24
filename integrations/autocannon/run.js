// RIZXENN Load Testing x autocannon (Node.js)
// Contoh:
// TARGET_URL=https://server-anda.example/health RPS=100 CONCURRENCY=50 DURATION=30 node integrations/autocannon/run.js
// Perlu: npm install autocannon  (atau jalankan lewat npx autocannon)
const autocannon = require('autocannon');

const targetUrl = process.env.TARGET_URL;
const method = (process.env.METHOD || 'GET').toUpperCase();
const rps = Number(process.env.RPS || 20);
const concurrency = Number(process.env.CONCURRENCY || 10);
const duration = Number(process.env.DURATION || 15);

if (!targetUrl) {
  console.error('TARGET_URL wajib diisi. Gunakan hanya server milik Anda atau yang berizin.');
  process.exit(1);
}

const instance = autocannon({
  url: targetUrl,
  method,
  connections: concurrency,
  duration,
  amount: rps * duration,
  overallRate: rps,
}, (error, result) => {
  if (error) {
    console.error(error);
    process.exit(1);
  }
  console.log(JSON.stringify(result, null, 2));
});

autocannon.track(instance, { renderProgressBar: true });
