const crypto = require('crypto');
const settings = require('../config/settings');
const { db, saveHistory } = require('./database');
const { summarize } = require('./metrics');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function runTest(test) {
  const deadline = test.startedAt + test.durationSeconds * 1000;
  const plannedRequests = Math.ceil(test.requestsPerSecond * test.durationSeconds);
  const effectiveWorkers = Math.max(1, Math.min(test.concurrency, plannedRequests, settings.limits.maxTotalRequests));
  const intervalMs = Math.max(0, (effectiveWorkers / test.requestsPerSecond) * 1000);
  async function worker() {
    while (!test.stopRequested && Date.now() < deadline && test.total < settings.limits.maxTotalRequests) {
      const started = Date.now();
      test.total += 1;
      try {
        const response = await fetch(test.targetUrl, {
          method: test.method, redirect: 'manual',
          headers: { 'user-agent': 'RIZXENN-Load-Testing/1.0', accept: '*/*' },
          signal: AbortSignal.timeout(settings.limits.requestTimeoutMs),
        });
        const body = test.method === 'HEAD' ? null : await response.arrayBuffer();
        test.bytes += body ? body.byteLength : Number(response.headers.get('content-length') || 0);
        test.statusCodes[response.status] = (test.statusCodes[response.status] || 0) + 1;
        if (response.status >= 200 && response.status < 400) test.success += 1; else test.failed += 1;
      } catch (error) {
        test.failed += 1;
        if (test.errors.length < 20) test.errors.push(String(error.message || error));
      }
      const latency = Date.now() - started;
      test.latencies.push(latency);
      const second = Math.floor((Date.now() - test.startedAt) / 1000);
      const bucket = test.series[second] || (test.series[second] = { second, requests: 0, errors: 0, totalLatencyMs: 0 });
      bucket.requests += 1; bucket.totalLatencyMs += latency;
      const wait = intervalMs - latency;
      if (wait > 0) await sleep(wait);
    }
  }
  try {
    await Promise.all(Array.from({ length: effectiveWorkers }, () => worker()));
    test.status = test.stopRequested ? 'stopped' : 'completed';
  } catch (error) {
    test.status = 'failed';
    test.errors.push(String(error.message || error));
  } finally {
    test.finishedAt = Date.now();
    test.series = test.series.filter(Boolean).map((b) => ({
      second: b.second, requests: b.requests,
      avgLatencyMs: b.requests ? Math.round(b.totalLatencyMs / b.requests) : 0,
    }));
    saveHistory(summarize(test));
  }
}
function startTest(input) {
  const test = {
    id: crypto.randomUUID(), ...input, status: 'running', stopRequested: false,
    startedAt: Date.now(), finishedAt: null, total: 0, success: 0, failed: 0, bytes: 0,
    statusCodes: {}, errors: [], latencies: [], series: [],
  };
  db.tests.set(test.id, test);
  test.promise = runTest(test);
  return test;
}
function getTest(id) { return db.tests.get(id) || null; }
function stopTest(id) {
  const test = getTest(id);
  if (!test) return null;
  test.stopRequested = true;
  return test;
}
async function runBatch(input, batchSeconds = 1) {
  const seconds = Math.min(2, Math.max(1, Number(batchSeconds) || 1));
  const test = {
    id: crypto.randomUUID(), ...input, durationSeconds: seconds,
    status: 'running', stopRequested: false,
    startedAt: Date.now(), finishedAt: null, total: 0, success: 0, failed: 0, bytes: 0,
    statusCodes: {}, errors: [], latencies: [], series: [],
  };
  await runTest(test);
  return { ...summarize(test), latencies: test.latencies };
}
module.exports = { startTest, getTest, stopTest, runBatch };
