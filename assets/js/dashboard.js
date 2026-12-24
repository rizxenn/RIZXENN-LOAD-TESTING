const $ = (id) => document.getElementById(id);
let running = false;
let stopRequested = false;
const defaults = window.Rizxenn.settings();
if (defaults.targetUrl) $('targetUrl').value = defaults.targetUrl;
if (defaults.concurrency) $('concurrency').value = defaults.concurrency;
if (defaults.durationSeconds) $('durationSeconds').value = defaults.durationSeconds;
if (defaults.requestsPerSecond) $('requestsPerSecond').value = defaults.requestsPerSecond;
window.drawChart([]);
function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return Math.round(sorted[Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1)]);
}
function render(test) {
  $('status').textContent = test.status;
  $('stat-total').textContent = test.totalRequests;
  $('stat-success').textContent = `${test.successRate}%`;
  $('stat-rps').textContent = test.requestsPerSecond;
  $('stat-avg').textContent = `${test.latencyMs.avg} ms`;
  $('stat-p95').textContent = `${test.latencyMs.p95} ms`;
  $('stat-failed').textContent = test.failedRequests;
  $('details').textContent = JSON.stringify(test, null, 2);
  window.drawChart(test.series || []);
}
// Stateless batch loop: serverless tidak menjamin instance yang sama antar
// request, jadi status tes tidak disimpan di server. Setiap batch 1 detik
// dijalankan lewat /api/run-batch dan hasilnya digabung di browser.
$('test-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (running) return;
  $('message').textContent = '';
  const config = {
    targetUrl: $('targetUrl').value, method: $('method').value,
    concurrency: Number($('concurrency').value), durationSeconds: Number($('durationSeconds').value),
    requestsPerSecond: Number($('requestsPerSecond').value), ownershipConfirmed: $('ownershipConfirmed').checked,
  };
  const test = {
    id: (crypto.randomUUID ? crypto.randomUUID() : String(Date.now())),
    targetUrl: config.targetUrl, method: config.method, status: 'running',
    startedAt: new Date().toISOString(), finishedAt: null, elapsedSeconds: 0,
    totalRequests: 0, successfulRequests: 0, failedRequests: 0, successRate: 0,
    requestsPerSecond: 0, bytesReceived: 0, statusCodes: {}, errors: [],
    latencyMs: { min: 0, avg: 0, p50: 0, p95: 0, p99: 0, max: 0 }, series: [],
  };
  const latencies = [];
  running = true; stopRequested = false;
  $('start-btn').disabled = true; $('stop-btn').disabled = false;
  render(test);
  const startedAt = Date.now();
  try {
    while (!stopRequested && (Date.now() - startedAt) / 1000 < config.durationSeconds) {
      const response = await fetch('/api/run-batch', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ...config, batchSeconds: 1 }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Batch tes gagal.');
      const batch = data.batch;
      test.totalRequests += batch.totalRequests;
      test.successfulRequests += batch.successfulRequests;
      test.failedRequests += batch.failedRequests;
      test.bytesReceived += batch.bytesReceived;
      for (const [code, count] of Object.entries(batch.statusCodes || {})) {
        test.statusCodes[code] = (test.statusCodes[code] || 0) + count;
      }
      test.errors = [...test.errors, ...(batch.errors || [])].slice(0, 10);
      latencies.push(...(batch.latencies || []));
      test.series.push({ second: test.series.length + 1, requests: batch.totalRequests, avgLatencyMs: batch.latencyMs ? batch.latencyMs.avg : 0 });
      test.elapsedSeconds = Number(((Date.now() - startedAt) / 1000).toFixed(2));
      test.successRate = test.totalRequests ? Number(((test.successfulRequests / test.totalRequests) * 100).toFixed(2)) : 0;
      test.requestsPerSecond = Number((test.totalRequests / Math.max(0.001, test.elapsedSeconds)).toFixed(2));
      let minLatency = 0; let maxLatency = 0; let sumLatency = 0;
      for (const value of latencies) {
        if (!minLatency || value < minLatency) minLatency = value;
        if (value > maxLatency) maxLatency = value;
        sumLatency += value;
      }
      test.latencyMs = {
        min: Math.round(minLatency),
        avg: latencies.length ? Math.round(sumLatency / latencies.length) : 0,
        p50: percentile(latencies, 50), p95: percentile(latencies, 95), p99: percentile(latencies, 99),
        max: Math.round(maxLatency),
      };
      render(test);
      if (test.totalRequests >= 100000) break;
    }
    test.status = stopRequested ? 'stopped' : 'completed';
  } catch (error) {
    test.status = 'failed';
    $('message').textContent = error.message;
  } finally {
    test.finishedAt = new Date().toISOString();
    test.elapsedSeconds = Number(((Date.now() - startedAt) / 1000).toFixed(2));
    running = false;
    $('start-btn').disabled = false; $('stop-btn').disabled = true;
    render(test);
    if (test.totalRequests > 0) window.Rizxenn.saveHistory(test);
  }
});
$('stop-btn').addEventListener('click', () => { stopRequested = true; });


// Export konfigurasi dashboard ke tools load testing open-source terkait.
function currentConfig() {
  return {
    targetUrl: $('targetUrl').value, method: $('method').value,
    concurrency: Number($('concurrency').value), durationSeconds: Number($('durationSeconds').value),
    requestsPerSecond: Number($('requestsPerSecond').value),
  };
}
function downloadFile(name, content) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain' }));
  const a = document.createElement('a');
  a.href = url; a.download = name; a.click();
  URL.revokeObjectURL(url);
}
function exportReady(config) {
  if (!config.targetUrl) { $('message').textContent = 'Isi URL target dulu sebelum export.'; return false; }
  if (!$('ownershipConfirmed').checked) { $('message').textContent = 'Centang konfirmasi kepemilikan/izin dulu sebelum export.'; return false; }
  return true;
}
$('export-k6-btn').addEventListener('click', () => {
  const c = currentConfig(); if (!exportReady(c)) return;
  downloadFile('rizxenn-k6-load-test.js', `import http from 'k6/http';
import { check } from 'k6';
export const options = {
  scenarios: { rizxenn_load: {
    executor: 'constant-arrival-rate', rate: ${c.requestsPerSecond}, timeUnit: '1s',
    duration: '${c.durationSeconds}s', preAllocatedVUs: ${c.concurrency}, maxVUs: ${c.concurrency},
  } },
  thresholds: { http_req_failed: ['rate<0.05'], http_req_duration: ['p(95)<2000'] },
};
export default function () {
  const response = http.request('${c.method}', ${JSON.stringify(c.targetUrl)});
  check(response, { 'status bukan 5xx': (r) => r.status < 500 });
}
`);
  $('message').textContent = 'Script k6 terunduh. Jalankan: k6 run rizxenn-k6-load-test.js';
});
$('export-locust-btn').addEventListener('click', () => {
  const c = currentConfig(); if (!exportReady(c)) return;
  const u = new URL(c.targetUrl);
  downloadFile('locustfile.py', `from locust import HttpUser, between, task

class RizxennUser(HttpUser):
    host = ${JSON.stringify(u.origin)}
    wait_time = between(0.1, 0.5)

    @task
    def load_target(self):
        self.client.request('${c.method}', ${JSON.stringify(u.pathname + u.search)}, name='rizxenn-target')
`);
  $('message').textContent = `locustfile.py terunduh. Jalankan: locust -f locustfile.py --headless -u ${c.concurrency} -r 10 -t ${c.durationSeconds}s`;
});
$('copy-autocannon-btn').addEventListener('click', async () => {
  const c = currentConfig(); if (!exportReady(c)) return;
  const command = `npx autocannon -c ${c.concurrency} -d ${c.durationSeconds} -m ${c.method} ${c.targetUrl}`;
  try {
    await navigator.clipboard.writeText(command);
    $('message').textContent = `Perintah autocannon tersalin: ${command}`;
  } catch {
    $('message').textContent = command;
  }
});
