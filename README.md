# RIZXENN LOAD TESTING

Real Load — alat uji ketahanan server (load testing) dengan dashboard, history, dan settings.

> Gunakan hanya untuk server milik Anda sendiri atau server yang Anda punya izin tertulis untuk mengetesnya.

## Versi web (Vercel)

Struktur project:

- `index.html`, `history.html`, `settings.html` — halaman dashboard, riwayat, pengaturan
- `assets/css/`, `assets/js/`, `assets/images/` — aset frontend
- `api/` — serverless API: `health`, `run-batch` (batch stateless 1 detik yang dipakai dashboard), `start-test`, `stop-test`, `test-status`, `history`
- `lib/` — `load-engine`, `metrics`, `validator`, `limiter`, `database`
- `config/settings.js` — batas keamanan dan nilai default
- `package.json`, `vercel.json` — konfigurasi deploy Vercel

Deploy: impor repo ini ke Vercel, atau jalankan `vercel dev` dari folder ini.

Batas keamanan bawaan: concurrency maks. 50.000, durasi maks. 300 detik, 5.000 request/detik,
100.000 request per tes, target lokal/private diblokir, dan konfirmasi kepemilikan/izin wajib.

## Versi Python (RPS Monitor)

Tanpa dependensi, Python 3.9+:

```bash
python3 rps_monitor.py
```

Lalu buka http://127.0.0.1:8765

Mode: konstan, stress bertahap, spike, endurance. Metode GET/HEAD/POST/PUT/DELETE/PATCH/OPTIONS.
Fitur advanced: koneksi baru tiap request, multi-path, cache-bust, rotasi User-Agent,
HTTP/1.0, body + padding, header kustom, mode FLOOD, dan preset NUCLEAR.
Laporan tersedia sebagai HTML dan JSON dari dashboard. Tekan ESC untuk emergency stop.

Catatan: `rps_monitor.py` (Brutal Edition) belum memiliki batas atas RPS/worker/durasi/body,
dan header kustom ikut tercetak di laporan. Jalankan hanya secara lokal,
hanya ke server milik sendiri atau yang berizin, dan jangan bagikan laporan
yang berisi header rahasia.


## Integrasi tools load testing terkait

- **Grafana k6** — script di `integrations/k6/load-test.js`, bisa dijalankan manual
  lewat GitHub Actions (`.github/workflows/k6-load-test.yml`, workflow_dispatch)
  atau dari dashboard lewat tombol **Export k6**. Cocok untuk tes besar di luar
  batas serverless Vercel.
- **Locust** — `integrations/locust/locustfile.py`, atau tombol **Export Locust**
  di dashboard. Cocok untuk distributed worker Python.
- **autocannon** — `integrations/autocannon/run.js`, atau tombol
  **Salin autocannon** di dashboard untuk perintah `npx autocannon`.

Semua integrasi hanya untuk server milik sendiri atau yang berizin untuk dites.
