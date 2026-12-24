function send(res, status, data) { res.status(status).json(data); }
function methodGuard(req, res, method) {
  if (req.method !== method) { send(res, 405, { ok: false, error: 'Method not allowed' }); return false; }
  return true;
}
const { validateTestInput } = require('../lib/validator');
const { assertCanBatch } = require('../lib/limiter');
const { runBatch } = require('../lib/load-engine');
// Stateless: setiap request menjalankan satu batch pendek (maks. 2 detik) dan
// langsung mengembalikan hasilnya. Dashboard mengulang batch sampai durasi
// selesai, jadi tidak bergantung pada instance serverless yang sama.
module.exports = async (req, res) => {
  if (!methodGuard(req, res, 'POST')) return;
  try {
    assertCanBatch(req);
    const input = validateTestInput(req.body || {});
    const batch = await runBatch(input, req.body?.batchSeconds);
    send(res, 200, { ok: true, batch });
  } catch (error) { send(res, 400, { ok: false, error: error.message }); }
};
