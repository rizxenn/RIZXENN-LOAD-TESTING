function percentile(values, p) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return Math.round(sorted[Math.max(0, index)]);
}
function summarize(test) {
  const elapsedSeconds = Math.max(0.001, ((test.finishedAt || Date.now()) - test.startedAt) / 1000);
  const latencies = test.latencies;
  return {
    id: test.id, targetUrl: test.targetUrl, method: test.method, status: test.status,
    startedAt: new Date(test.startedAt).toISOString(),
    finishedAt: test.finishedAt ? new Date(test.finishedAt).toISOString() : null,
    elapsedSeconds: Number(elapsedSeconds.toFixed(2)),
    totalRequests: test.total, successfulRequests: test.success, failedRequests: test.failed,
    successRate: test.total ? Number(((test.success / test.total) * 100).toFixed(2)) : 0,
    requestsPerSecond: Number((test.total / elapsedSeconds).toFixed(2)),
    bytesReceived: test.bytes, statusCodes: test.statusCodes, errors: test.errors.slice(0, 10),
    latencyMs: {
      min: latencies.length ? Math.round(Math.min(...latencies)) : 0,
      avg: latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0,
      p50: percentile(latencies, 50), p95: percentile(latencies, 95), p99: percentile(latencies, 99),
      max: latencies.length ? Math.round(Math.max(...latencies)) : 0,
    },
    series: test.series,
  };
}
module.exports = { percentile, summarize };
