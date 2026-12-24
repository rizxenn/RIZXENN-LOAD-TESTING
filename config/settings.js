module.exports = {
  appName: 'RIZXENN LOAD TESTING',
  limits: {
    maxConcurrency: 50000,
    maxDurationSeconds: 300,
    maxRequestsPerSecond: 5000,
    maxTotalRequests: 100000,
    maxActiveTests: 2,
    startsPerIpPer10Minutes: 5,
    requestTimeoutMs: 10000,
  },
  defaults: { method: 'GET', concurrency: 10, durationSeconds: 15, requestsPerSecond: 20 },
};
