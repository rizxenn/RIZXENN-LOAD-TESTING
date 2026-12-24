const saved = window.Rizxenn.settings();
const fields = { defaultTargetUrl: 'targetUrl', defaultConcurrency: 'concurrency', defaultDurationSeconds: 'durationSeconds', defaultRequestsPerSecond: 'requestsPerSecond' };
Object.entries(fields).forEach(([id, key]) => { document.getElementById(id).value = saved[key] ?? ({ concurrency: 10, durationSeconds: 15, requestsPerSecond: 20 }[key] || ''); });
document.getElementById('settings-form').addEventListener('submit', (event) => {
  event.preventDefault();
  localStorage.setItem('rizxenn-settings', JSON.stringify({
    targetUrl: document.getElementById('defaultTargetUrl').value,
    concurrency: Number(document.getElementById('defaultConcurrency').value),
    durationSeconds: Number(document.getElementById('defaultDurationSeconds').value),
    requestsPerSecond: Number(document.getElementById('defaultRequestsPerSecond').value),
  }));
  document.getElementById('settings-message').style.color = '#86efac';
  document.getElementById('settings-message').textContent = 'Pengaturan tersimpan.';
});
