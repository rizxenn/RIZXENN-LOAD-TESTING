async function loadHistory() {
  const local = JSON.parse(localStorage.getItem('rizxenn-history') || '[]');
  let remote = [];
  try { const data = await (await fetch('/api/history')).json(); remote = data.history || []; } catch {}
  const byId = new Map([...remote, ...local].map((item) => [item.id, item]));
  const items = [...byId.values()].sort((a, b) => new Date(b.startedAt) - new Date(a.startedAt));
  document.getElementById('history-empty').style.display = items.length ? 'none' : 'block';
  document.getElementById('history-body').innerHTML = items.map((item) => `<tr>
    <td>${new Date(item.startedAt).toLocaleString('id-ID')}</td><td>${item.targetUrl}</td><td>${item.status}</td>
    <td>${item.totalRequests}</td><td>${item.successRate}%</td><td>${item.latencyMs?.p95 ?? 0} ms</td></tr>`).join('');
}
document.getElementById('clear-history').addEventListener('click', () => { localStorage.removeItem('rizxenn-history'); loadHistory(); });
loadHistory();
