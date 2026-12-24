module.exports = {
  appName: 'RIZXENN LOAD TESTING',
  limits: {
    maxConcurrency: 5000,
    maxDurationSeconds: 60,
    maxRequestsPerSecond: 100,
    maxTotalRequests: 5000,
    maxActiveTests: 2,
    startsPerIpPer10Minutes: 5,
    requestTimeoutMs: 10000,
  },
  defaults: { method: 'GET', concurrency: 10, durationSeconds: 15, requestsPerSecond: 20 },
};
