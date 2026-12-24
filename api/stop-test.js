function send(res, status, data) { res.status(status).json(data); }
function methodGuard(req, res, method) {
  if (req.method !== method) { send(res, 405, { ok: false, error: 'Method not allowed' }); return false; }
  return true;
}
const { stopTest } = require('../lib/load-engine');
const { summarize } = require('../lib/metrics');
module.exports = (req, res) => {
  if (!methodGuard(req, res, 'POST')) return;
  const test = stopTest(req.body?.id);
  if (!test) return send(res, 404, { ok: false, error: 'Tes tidak ditemukan di instance ini.' });
  send(res, 200, { ok: true, test: summarize(test) });
};
