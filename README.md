# RIZXENN LOAD TESTING

Real Load — alat uji ketahanan server (load testing) dengan dashboard, history, dan settings.

> Gunakan hanya untuk server milik Anda sendiri atau server yang Anda punya izin tertulis untuk mengetesnya.

## Versi web (Vercel)

Struktur project:

- `index.html`, `history.html`, `settings.html` — halaman dashboard, riwayat, pengaturan
- `assets/css/`, `assets/js/`, `assets/images/` — aset frontend
- `api/` — serverless API: `health`, `start-test`, `stop-test`, `test-status`, `history`
- `lib/` — `load-engine`, `metrics`, `validator`, `limiter`, `database`
- `config/settings.js` — batas keamanan dan nilai default
- `package.json`, `vercel.json` — konfigurasi deploy Vercel

Deploy: impor repo ini ke Vercel, atau jalankan `vercel dev` dari folder ini.

Batas keamanan bawaan: concurrency maks. 50, durasi maks. 60 detik, 100 request/detik,
5.000 request per tes, target lokal/private diblokir, dan konfirmasi kepemilikan/izin wajib.

## Versi Python (RPS Monitor)

Tanpa dependensi, Python 3.9+:

```bash
python3 rps_monitor.py
```

Lalu buka http://127.0.0.1:8765

Mode: konstan, stress bertahap, spike, endurance. Metode GET/HEAD.
Laporan tersedia sebagai HTML dan JSON dari dashboard.

Catatan: `rps_monitor.py` belum memiliki batas atas RPS/worker/durasi,
jadi jalankan hanya secara lokal dan hanya ke target yang berizin.
