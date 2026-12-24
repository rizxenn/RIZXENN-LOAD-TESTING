function send(res, status, data) { res.status(status).json(data); }
function methodGuard(req, res, method) {
  if (req.method !== method) { send(res, 405, { ok: false, error: 'Method not allowed' }); return false; }
  return true;
}
const { validateTestInput } = require('../lib/validator');
const { assertCanStart } = require('../lib/limiter');
const { startTest } = require('../lib/load-engine');
const { summarize } = require('../lib/metrics');
module.exports = async (req, res) => {
  if (!methodGuard(req, res, 'POST')) return;
  try {
    assertCanStart(req);
    const input = validateTestInput(req.body || {});
    const test = startTest(input);
    send(res, 202, { ok: true, test: summarize(test) });
  } catch (error) { send(res, 400, { ok: false, error: error.message }); }
};
