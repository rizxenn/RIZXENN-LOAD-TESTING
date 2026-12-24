const $ = (id) => document.getElementById(id);
let activeId = null; let poller = null;
const defaults = window.Rizxenn.settings();
if (defaults.targetUrl) $('targetUrl').value = defaults.targetUrl;
if (defaults.concurrency) $('concurrency').value = defaults.concurrency;
if (defaults.durationSeconds) $('durationSeconds').value = defaults.durationSeconds;
if (defaults.requestsPerSecond) $('requestsPerSecond').value = defaults.requestsPerSecond;
window.drawChart([]);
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
  if (test.status !== 'running') {
    clearInterval(poller); poller = null; activeId = null;
    $('start-btn').disabled = false; $('stop-btn').disabled = true;
    window.Rizxenn.saveHistory(test);
  }
}
async function poll() {
  if (!activeId) return;
  const response = await fetch(`/api/test-status?id=${encodeURIComponent(activeId)}`);
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Gagal membaca status tes.');
  render(data.test);
}
$('test-form').addEventListener('submit', async (event) => {
  event.preventDefault(); $('message').textContent = '';
  $('start-btn').disabled = true;
  try {
    const response = await fetch('/api/start-test', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({
      targetUrl: $('targetUrl').value, method: $('method').value,
      concurrency: Number($('concurrency').value), durationSeconds: Number($('durationSeconds').value),
      requestsPerSecond: Number($('requestsPerSecond').value), ownershipConfirmed: $('ownershipConfirmed').checked,
    })});
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Tes gagal dimulai.');
    activeId = data.test.id; $('stop-btn').disabled = false; render(data.test);
    poller = setInterval(() => poll().catch((e) => { $('message').textContent = e.message; clearInterval(poller); }), 1000);
  } catch (error) { $('message').textContent = error.message; $('start-btn').disabled = false; }
});
$('stop-btn').addEventListener('click', async () => {
  if (!activeId) return;
  await fetch('/api/stop-test', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id: activeId }) });
  await poll().catch(() => {});
});
