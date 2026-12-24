"""RIZXENN Load Testing x Locust.

Contoh (headless):
  TARGET_URL=https://server-anda.example/health locust \
    -f integrations/locust/locustfile.py --headless \
    -u 50 -r 10 -t 30s

-u = jumlah user/concurrency, -r = user baru per detik, -t = durasi.
Gunakan hanya untuk server milik Anda atau yang berizin.
"""
import os
from urllib.parse import urlparse

from locust import HttpUser, between, task

TARGET_URL = os.environ.get("TARGET_URL", "")
METHOD = os.environ.get("METHOD", "GET").upper()
if not TARGET_URL:
    raise RuntimeError("TARGET_URL wajib diisi. Gunakan hanya server milik Anda atau yang berizin.")

parsed = urlparse(TARGET_URL)
HOST = f"{parsed.scheme}://{parsed.netloc}"
PATH = parsed.path or "/"
if parsed.query:
    PATH = f"{PATH}?{parsed.query}"


class RizxennUser(HttpUser):
    host = HOST
    wait_time = between(0.1, 0.5)

    @task
    def load_target(self):
        self.client.request(METHOD, PATH, name="rizxenn-target")
