window.drawChart = function drawChart(series = []) {
  const canvas = document.getElementById('chart'); if (!canvas) return;
  const ctx = canvas.getContext('2d'); const { width, height } = canvas;
  ctx.clearRect(0, 0, width, height); ctx.strokeStyle = '#24365a'; ctx.lineWidth = 1;
  for (let i = 1; i < 5; i++) { const y = (height / 5) * i; ctx.beginPath(); ctx.moveTo(42, y); ctx.lineTo(width - 18, y); ctx.stroke(); }
  if (!series.length) { ctx.fillStyle = '#7c8dab'; ctx.font = '16px system-ui'; ctx.fillText('Grafik muncul saat tes berjalan', 52, height / 2); return; }
  const maxReq = Math.max(1, ...series.map((x) => x.requests));
  const maxLat = Math.max(1000, ...series.map((x) => x.avgLatencyMs));
  const point = (item, i, value, max) => [42 + (i / Math.max(1, series.length - 1)) * (width - 70), height - 34 - (value / max) * (height - 70)];
  const line = (key, max, color) => { ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); series.forEach((item, i) => { const [x, y] = point(item, i, item[key], max); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); }); ctx.stroke(); };
  line('requests', maxReq, '#38bdf8'); line('avgLatencyMs', maxLat, '#f59e0b');
  ctx.fillStyle = '#38bdf8'; ctx.fillText(`Request/detik (maks ${maxReq})`, 48, 24); ctx.fillStyle = '#f59e0b'; ctx.fillText(`Avg latency (skala ${maxLat} ms)`, 300, 24);
};
