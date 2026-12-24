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
      test.latencyMs = {
        min: latencies.length ? Math.round(Math.min(...latencies)) : 0,
        avg: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0,
        p50: percentile(latencies, 50), p95: percentile(latencies, 95), p99: percentile(latencies, 99),
        max: latencies.length ? Math.round(Math.max(...latencies)) : 0,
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
