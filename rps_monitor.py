#!/usr/bin/env python3
"""RPS Monitor - uji ketahanan server. Python 3.9+, tanpa dependensi.

Jalankan:  python3 rps_monitor.py   lalu buka http://127.0.0.1:8765
"""
import http.client
import html
import json
import math
import queue
import socket
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

UI_PORT = 8765
USER_AGENT = "RPSMonitor/1.0"


# ---------- Target ----------

class Target:
    def __init__(self, url):
        u = urlsplit(url.strip())
        self.url = url.strip()
        self.tls = u.scheme == "https"
        self.host = u.hostname
        self.port = u.port or (443 if self.tls else 80)
        self.netloc = u.netloc
        self.path = (u.path or "/") + ("?" + u.query if u.query else "")

    def connect(self, timeout):
        cls = http.client.HTTPSConnection if self.tls else http.client.HTTPConnection
        return cls(self.host, self.port, timeout=timeout)

    def headers(self):
        return {"Host": self.netloc, "User-Agent": USER_AGENT}


# ---------- Statistik ----------

class Histogram:
    """Histogram logaritmik (galat ~5%): memori tetap walau tes berjam-jam."""

    def __init__(self):
        self.b = {}
        self.n = 0

    def add(self, ms):
        k = int(math.log(max(ms, 0.1), 1.05))
        self.b[k] = self.b.get(k, 0) + 1
        self.n += 1

    def pct(self, p):
        if not self.n:
            return None
        need, seen = math.ceil(self.n * p / 100), 0
        for k in sorted(self.b):
            seen += self.b[k]
            if seen >= need:
                return round(1.05 ** (k + 0.5), 1)
        return None


KINDS = ("ok", "3xx", "4xx", "429", "5xx", "timeout", "error")


class Stats:
    def __init__(self):
        self.count = dict.fromkeys(KINDS, 0)
        self.hist = Histogram()

    def add(self, kind, ms):
        self.count[kind] += 1
        if kind != "error":
            self.hist.add(ms)

    def summary(self):
        total = sum(self.count.values())
        return {**self.count, "total": total,
                "p50": self.hist.pct(50), "p95": self.hist.pct(95), "p99": self.hist.pct(99)}


# ---------- Mesin uji ----------

def planned_rps(cfg, t):
    mode, peak, dur, base = cfg["mode"], cfg["rps"], cfg["duration"], cfg["base_rps"]
    if mode == "stress":   # naik 10 tingkat sampai puncak
        return max(1, peak * min(10, int(t / dur * 10) + 1) / 10)
    if mode == "spike":    # dasar -> lonjakan -> pulih -> lonjakan -> pulih
        return peak if int(t / dur * 5) in (1, 3) else base
    return peak            # constant / endurance


class Run:
    def __init__(self, target, cfg):
        self.target, self.cfg = target, cfg
        self.total, self.bucket = Stats(), Stats()
        self.lock = threading.Lock()
        self.stop_event = threading.Event()
        self.jobs = queue.Queue(maxsize=cfg["workers"])
        self.series = []
        self.skipped = 0
        self.reason = None
        self.done = False
        self.started = time.time()

    def stop(self, reason):
        with self.lock:
            if not self.stop_event.is_set():
                self.reason = reason
                self.stop_event.set()

    def worker(self):
        conn = None
        while not self.stop_event.is_set():
            try:
                self.jobs.get(timeout=0.2)
            except queue.Empty:
                continue
            if self.stop_event.is_set():
                break
            t0 = time.perf_counter()
            try:
                if conn is None:
                    conn = self.target.connect(self.cfg["timeout"])
                conn.request(self.cfg["method"], self.target.path, headers=self.target.headers())
                r = conn.getresponse()
                while r.read(65536):
                    if time.perf_counter() - t0 > self.cfg["timeout"]:
                        raise socket.timeout()
                s = r.status
                kind = ("429" if s == 429 else "5xx" if s >= 500 else "4xx" if s >= 400
                        else "3xx" if s >= 300 else "ok")
                if r.will_close:
                    conn.close()
                    conn = None
            except socket.timeout:
                kind, conn = "timeout", self.close(conn)
            except (OSError, http.client.HTTPException, TypeError, AttributeError, ValueError):
                kind, conn = "error", self.close(conn)
            ms = (time.perf_counter() - t0) * 1000
            with self.lock:
                self.total.add(kind, ms)
                self.bucket.add(kind, ms)
        self.close(conn)

    @staticmethod
    def close(conn):
        if conn:
            conn.close()
        return None

    def run(self):
        threads = [threading.Thread(target=self.worker, daemon=True)
                   for _ in range(self.cfg["workers"])]
        for t in threads:
            t.start()
        start = last = time.monotonic()
        next_tick, credit, sec = start + 1, 0.0, 0
        while not self.stop_event.is_set():
            now = time.monotonic()
            elapsed = now - start
            if elapsed >= self.cfg["duration"]:
                self.stop("Selesai sesuai durasi")
                break
            rate = planned_rps(self.cfg, elapsed)
            credit = min(credit + (now - last) * rate, max(1.0, rate * 0.1))
            last = now
            while credit >= 1:
                credit -= 1
                try:
                    self.jobs.put_nowait(1)
                except queue.Full:
                    self.skipped += 1
            if now >= next_tick:
                sec += 1
                next_tick += 1
                with self.lock:
                    b, self.bucket = self.bucket.summary(), Stats()
                self.series.append({"t": sec, "target": round(rate), **b})
            self.stop_event.wait(0.005)
        for t in threads:
            t.join(self.cfg["timeout"] + 1)
        # Catat sisa respons detik terakhir agar tidak hilang dari grafik dan laporan.
        with self.lock:
            b, self.bucket = self.bucket.summary(), Stats()
        if b["total"]:
            self.series.append({"t": sec + 1, "target": round(planned_rps(self.cfg, min(sec, self.cfg["duration"] - 0.001))), **b})
        self.done = True

    def state(self, full=False):
        with self.lock:
            total = self.total.summary()
        elapsed = self.series[-1]["t"] if self.series else 0
        return {"running": not self.done, "reason": self.reason, "cfg": self.cfg,
                "url": self.target.url, "total": total, "skipped": self.skipped,
                "elapsed": elapsed, "series": self.series if full else self.series[-120:]}


def parse_config(d):
    return {
        "mode": d.get("mode", "constant"),
        "method": d.get("method", "GET"),
        "rps": float(d.get("rps") or 20),
        "duration": int(float(d.get("duration") or 3)),
        "workers": int(float(d.get("workers") or 50)),
        "timeout": float(d.get("timeout") or 10),
        "base_rps": float(d.get("base_rps") or 2),
    }


def report_html(s):
    t = s["total"]
    n = t["total"] or 1
    bad = (t["5xx"] + t["timeout"] + t["error"]) / n * 100
    rows = [("Target", s["url"]), ("Mode", s["cfg"]["mode"]), ("RPS puncak rencana", s["cfg"]["rps"]),
            ("Durasi berjalan (detik)", s["elapsed"]), ("Alasan berhenti", s["reason"]),
            ("Total request", t["total"]),
            ("Rata-rata RPS selesai", round(t["total"] / max(1, s["elapsed"]), 1)),
            ("RPS tertinggi", max((x["total"] for x in s["series"]), default=0)),
            ("P50 / P95 / P99 (ms)", f"{t['p50']} / {t['p95']} / {t['p99']}"),
            ("Error server + timeout + koneksi", f"{bad:.2f}%"),
            ("Request dilewati (semua worker sibuk)", s["skipped"])]
    rows += [(k.upper(), t[k]) for k in KINDS]
    e = lambda v: html.escape(str(v))
    head = "".join(f"<tr><th>{e(k)}</th><td>{e(v)}</td></tr>" for k, v in rows)
    cols = ["t", "target", "total", "p50", "p95", "p99", "4xx", "429", "5xx", "timeout", "error"]
    body = "".join("<tr>" + "".join(f"<td>{e(x[c])}</td>" for c in cols) + "</tr>" for x in s["series"])
    return ("<!doctype html><meta charset=utf-8><title>Laporan Uji Beban</title>"
            "<style>body{font:14px sans-serif;margin:24px}table{border-collapse:collapse;margin:0 0 24px}"
            "td,th{border:1px solid #ccc;padding:4px 8px;text-align:left}</style>"
            f"<h1>Laporan Uji Beban</h1><table>{head}</table><h2>Per detik</h2><table><tr>"
            + "".join(f"<th>{c}</th>" for c in cols) + f"</tr>{body}</table>")


# ---------- Dashboard ----------

PAGE = r"""<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>RPS Monitor</title><style>
body{font:14px system-ui;background:#0f141b;color:#e6edf3;margin:0 auto;max-width:900px;padding:16px}
.g{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:8px;margin:12px 0}
.c{background:#19212c;border-radius:8px;padding:10px}.c b{display:block;font-size:22px}
input,select{width:100%;box-sizing:border-box;padding:7px;background:#19212c;color:inherit;border:1px solid #334;border-radius:6px}
button{padding:10px 18px;border:0;border-radius:6px;margin:4px 4px 4px 0;font-weight:600;cursor:pointer}
#stop{background:#d33;color:#fff}canvas{width:100%;height:160px;background:#19212c;border-radius:8px}
a{color:#79c0ff}</style>
<h2>RPS Monitor</h2>
<div class=g>
<label style="grid-column:1/-1">URL target<input id=url value="http://127.0.0.1:8000/"></label>
<label>Mode<select id=mode><option value=constant>Konstan</option><option value=stress>Stress bertahap</option>
<option value=spike>Spike</option><option value=endurance>Endurance</option></select></label>
<label>Metode<select id=method><option>GET</option><option>HEAD</option></select></label>
<label>RPS puncak<input id=rps type=number value=20></label>
<label>RPS dasar (spike)<input id=base_rps type=number value=2></label>
<label>Durasi (detik)<input id=duration type=number value=3></label>
<label>Worker<input id=workers type=number value=50></label>
<label>Timeout (detik)<input id=timeout type=number value=10></label></div>
<button id=start>Mulai</button><button id=stop>EMERGENCY STOP</button> <a href=/report target=_blank>Laporan HTML</a> · <a href=/report.json target=_blank>JSON</a>
<p id=msg></p><div class=g id=cards></div>
<p>RPS (hijau) vs rencana (abu)</p><canvas id=c1 width=860 height=160></canvas>
<p>Latensi ms: P50 hijau, P95 kuning, P99 merah</p><canvas id=c2 width=860 height=160></canvas>
<script>
const $=id=>document.getElementById(id);
async function post(p,b){const r=await fetch(p,{method:'POST',body:JSON.stringify(b||{})});
const j=await r.json();if(!r.ok)$('msg').textContent=j.error;return r.ok}
$('start').onclick=async()=>{const b={};
for(const k of 'url mode method rps base_rps duration workers timeout'.split(' '))b[k]=$(k).value;
$('msg').textContent='Memulai...';if(await post('/start',b))$('msg').textContent=''};
$('stop').onclick=()=>post('/stop');
function draw(id,s,keys,colors){const c=$(id),x=c.getContext('2d');x.clearRect(0,0,c.width,c.height);
const max=Math.max(1,...s.flatMap(p=>keys.map(k=>p[k]||0)));x.fillStyle='#8b949e';x.fillText(Math.round(max),4,12);
keys.forEach((k,i)=>{x.strokeStyle=colors[i];x.beginPath();s.forEach((p,n)=>{const px=n*c.width/119,py=c.height-4-(p[k]||0)/max*(c.height-20);
n?x.lineTo(px,py):x.moveTo(px,py)});x.stroke()})}
setInterval(async()=>{const d=await(await fetch('/state')).json();if(!d.total)return;const t=d.total,l=d.series.at(-1)||{};
$('cards').innerHTML=[['RPS',l.total],['Total',t.total],['P50 ms',t.p50],['P95 ms',t.p95],['P99 ms',t.p99],['4xx',t['4xx']],
['429',t['429']],['5xx',t['5xx']],['Timeout',t.timeout],['Gagal koneksi',t.error],['Dilewati',d.skipped],['Detik',d.elapsed]]
.map(([k,v])=>`<div class=c>${k}<b>${v??'-'}</b></div>`).join('');
$('msg').textContent=d.reason||(d.running?'Pengujian berjalan...':'');
draw('c1',d.series,['target','total'],['#8b949e','#3fb950']);draw('c2',d.series,['p50','p95','p99'],['#3fb950','#d29922','#f85149'])},1000);
</script>"""

current = None
start_lock = threading.Lock()


class UI(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def send(self, code, body, ctype="application/json"):
        data = (body if isinstance(body, str) else json.dumps(body)).encode()
        self.send_response(code)
        self.send_header("Content-Type", ctype + "; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/":
            return self.send(200, PAGE, "text/html")
        if self.path == "/state":
            return self.send(200, current.state() if current else {})
        if self.path in ("/report", "/report.json") and current:
            s = current.state(full=True)
            if self.path == "/report":
                return self.send(200, report_html(s), "text/html")
            return self.send(200, s)
        self.send(404, {"error": "belum ada data"})

    def do_POST(self):
        global current
        if self.path == "/stop":
            if current:
                current.stop("EMERGENCY STOP: manual")
            return self.send(200, {})
        if self.path != "/start":
            return self.send(404, {"error": "tidak ada"})
        try:
            d = json.loads(self.rfile.read(min(int(self.headers.get("Content-Length", 0)), 10000)))
            cfg = parse_config(d)
            with start_lock:
                if current and not current.done:
                    current.stop("Digantikan pengujian baru")
                target = Target(d.get("url", ""))
                current = Run(target, cfg)
                threading.Thread(target=current.run, daemon=True).start()
            self.send(200, {})
        except (ValueError, TypeError, OSError) as ex:
            self.send(400, {"error": str(ex)})


if __name__ == "__main__":
    print(f"Dashboard: http://127.0.0.1:{UI_PORT}  (Ctrl+C untuk keluar)", flush=True)
    try:
        ThreadingHTTPServer(("127.0.0.1", UI_PORT), UI).serve_forever()
    except KeyboardInterrupt:
        if current:
            current.stop("Aplikasi ditutup")
