function send(res, status, data) { res.status(status).json(data); }
function methodGuard(req, res, method) {
  if (req.method !== method) { send(res, 405, { ok: false, error: 'Method not allowed' }); return false; }
  return true;
}
const settings = require('../config/settings');
module.exports = (req, res) => {
  if (!methodGuard(req, res, 'GET')) return;
  send(res, 200, { ok: true, app: settings.appName, time: new Date().toISOString(), limits: settings.limits });
};
