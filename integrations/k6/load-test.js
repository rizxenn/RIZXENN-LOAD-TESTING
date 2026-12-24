// RIZXENN Load Testing x Grafana k6
// Contoh:
// TARGET_URL=https://server-anda.example/health RPS=100 CONCURRENCY=50 DURATION=30s k6 run integrations/k6/load-test.js
import http from 'k6/http';
import { check } from 'k6';

const targetUrl = __ENV.TARGET_URL;
const method = (__ENV.METHOD || 'GET').toUpperCase();
const rps = Number(__ENV.RPS || 20);
const concurrency = Number(__ENV.CONCURRENCY || 10);
const duration = __ENV.DURATION || '15s';

if (!targetUrl) throw new Error('TARGET_URL wajib diisi. Gunakan hanya server milik Anda atau yang berizin.');

export const options = {
  scenarios: {
    rizxenn_load: {
      executor: 'constant-arrival-rate',
      rate: rps,
      timeUnit: '1s',
      duration,
      preAllocatedVUs: concurrency,
      maxVUs: concurrency,
    },
  },
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<2000'],
  },
};

export default function () {
  const response = http.request(method, targetUrl, null, {
    tags: { name: 'rizxenn-target' },
  });
  check(response, { 'status bukan 5xx': (r) => r.status < 500 });
}
