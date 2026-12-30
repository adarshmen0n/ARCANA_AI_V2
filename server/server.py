"""Arcana server: serves the game and the /api.
Local:   python server/server.py [port]          -> http://127.0.0.1:port (private to your computer)
Hosted:  set PORT (and ARCANA_HOSTED=1)          -> listens on all interfaces, login required to create games"""
import functools
import gzip
import hashlib
import mimetypes
import threading
import time
import urllib.request
import http.server
import json
import os
import pathlib
import socketserver
import sys
from urllib.parse import parse_qs, urlsplit

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import api  # noqa: E402
import config  # noqa: E402
import llm  # noqa: E402

WEB = config.ROOT / "arcana"
MAX_BODY = 40 * 1024 * 1024


_static = {}                         # path -> (mtime, etag, raw bytes, gzipped bytes or None, content type)
_static_lock = threading.Lock()
ZIP_TYPES = ("text/", "application/javascript", "application/json", "image/svg+xml", "application/manifest+json")
mimetypes.add_type("application/manifest+json", ".webmanifest")
mimetypes.add_type("application/javascript", ".js")


BIG = 700_000                        # films, 3D people and music stay on the disk: a small host has little memory
_tags = {}                           # path -> (mtime, etag) of the big files


def _big_tag(path):
    """The fingerprint of a big file, worked out once, without keeping the file."""
    st = os.stat(path)
    hit = _tags.get(path)
    if not hit or hit[0] != st.st_mtime:
        h = hashlib.md5()
        with open(path, "rb") as f:
            while b := f.read(262144):
                h.update(b)
        hit = _tags[path] = (st.st_mtime, '"' + h.hexdigest()[:16] + '"')
    return hit[1]


_media = {"ok": False}


def _watch_media():
    """Films and models are only sent to the file host while it answers; otherwise this server sends them itself."""
    while True:
        try:
            good = True
            for f in ("/v2/app-512.png", "/world/models/hero.pak", "/world/models/woman_tech.pak", "/world/tex/grass_n.webp", "/world/tex/roof_c.webp", "/world/models/voices/v7.mp3"):      # the same files as here? right after an update the file host is a few minutes behind
                with urllib.request.urlopen(urllib.request.Request(config.MEDIA + f, method="HEAD", headers={"User-Agent": "arcana"}), timeout=10) as r:
                    good = good and r.headers.get("Access-Control-Allow-Origin") == "*" and r.headers.get("Content-Length") == str(os.path.getsize(str(WEB) + f))
            _media["ok"] = good
        except Exception:
            _media["ok"] = False
        time.sleep(300 if _media["ok"] else 60)


def _load_static(path):
    """Read a file once and keep it (plus a gzipped copy) in memory until it changes on disk."""
    st = os.stat(path)
    hit = _static.get(path)
    if hit and hit[0] == st.st_mtime:
        return hit
    raw = open(path, "rb").read()
    ctype = mimetypes.guess_type(path)[0] or "application/octet-stream"
    if ctype.startswith("text/") or ctype.endswith(("javascript", "json")):
        ctype += "; charset=utf-8"
    zipped = gzip.compress(raw, 6) if ctype.startswith(ZIP_TYPES) and len(raw) > 1024 else None
    entry = (st.st_mtime, '"' + hashlib.md5(raw).hexdigest()[:16] + '"', raw, zipped, ctype)
    with _static_lock:
        _static[path] = entry
    return entry


import re as _re


def _build_id():
    """Fingerprint of every script and style file: changes with any update, so pages always load matching, fresh files."""
    h = hashlib.md5()
    for sub in ("", "world", "v2"):
        folder = os.path.join(WEB, sub)
        for f in sorted(os.listdir(folder)) if os.path.isdir(folder) else []:
            if f.endswith((".js", ".css")):
                st = os.stat(os.path.join(folder, f))
                h.update(f"{sub}/{f}:{st.st_mtime_ns}:{st.st_size}".encode())
    return h.hexdigest()[:10]


def _stamp_html(raw):
    """Add ?v=<build> to the page's own scripts and styles, and tell the page its build for scripts it loads later."""
    v = _build_id()
    html = raw.decode("utf-8")
    html = _re.sub(r'((?:src|href)=")([a-z0-9][a-z0-9\-]*\.(?:js|css))(")', lambda m: f"{m.group(1)}{m.group(2)}?v={v}{m.group(3)}", html)
    html = html.replace("<head>", f'<head><script>window.ARCANA_BUILD="{v}"</script>', 1)
    return html.encode("utf-8")


class Handler(http.server.SimpleHTTPRequestHandler):
    cache_rule = "no-store"

    def end_headers(self):
        self.send_header("Cache-Control", self.cache_rule)
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Frame-Options", "DENY")
        super().end_headers()

    def log_message(self, fmt, *args):
        if "/api/jobs/" not in str(args[0] if args else ""):      # keep the console quiet during progress polling
            super().log_message(fmt, *args)

    def ip(self):
        if config.HOSTED and self.headers.get("X-Forwarded-For"):
            return self.headers["X-Forwarded-For"].split(",")[0].strip()
        return self.client_address[0]

    def _send(self, code, obj, cookie=None):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        if cookie:
            self.send_header("Set-Cookie", cookie)
        self.end_headers()
        self.wfile.write(body)

    def _api(self, method):
        u = urlsplit(self.path)
        body = None
        if method in ("POST", "PUT"):
            n = int(self.headers.get("Content-Length") or 0)
            if n > MAX_BODY:
                return self._send(413, {"error": "File too large (limit 25 MB)."})
            if "application/json" not in (self.headers.get("Content-Type") or ""):
                return self._send(415, {"error": "JSON only."})
            try:
                body = json.loads(self.rfile.read(n) or b"{}")
            except ValueError:
                return self._send(400, {"error": "Bad request."})
        req = api.Req(method, u.path.rstrip("/") or "/", parse_qs(u.query), body, self.headers, self.ip())
        code, obj = api.dispatch(req)
        self._send(code, obj, req.set_cookie)

    def do_GET(self):
        if self.path.startswith("/api/"):
            return self._api("GET")
        return self._static()

    def _static(self):
        """Game files: compressed, with ETags (unchanged files cost a tiny 304), cached briefly by the browser."""
        if config.HOME and urlsplit(self.path).path == "/":
            self.send_response(302)
            self.send_header("Location", config.HOME)
            self.send_header("Content-Length", "0")
            return self.end_headers()
        path = self.translate_path(urlsplit(self.path).path)
        if os.path.isdir(path):
            path = os.path.join(path, "index.html")
        if not os.path.isfile(path):
            return super().do_GET()
        try:
            size = os.path.getsize(path)
            if _media["ok"] and size > 30_000 and urlsplit(self.path).path.startswith(("/v2/", "/world/")) and path.endswith((".pak", ".bin", ".mp4", ".mp3", ".webp", ".png", ".jpg")):
                self.cache_rule = "public, max-age=3600"
                self.send_response(302)
                self.send_header("Location", config.MEDIA + urlsplit(self.path).path)
                self.send_header("Content-Length", "0")
                return self.end_headers()
            big = size > BIG and not path.endswith((".js", ".css", ".html", ".json"))
            if big:
                etag, raw, zipped, ctype = _big_tag(path), None, None, mimetypes.guess_type(path)[0] or "application/octet-stream"
            else:
                _, etag, raw, zipped, ctype = _load_static(path)
                size = len(raw)
        except OSError:
            return super().do_GET()
        name = os.path.basename(path)
        if name.endswith(".html"):                             # pages: stamp fresh file versions in (computed per request, never cached)
            raw = _stamp_html(raw)
            zipped = gzip.compress(raw, 6)
            etag = '"' + hashlib.md5(raw).hexdigest()[:16] + '"'
        stamped = "v=" in (urlsplit(self.path).query or "") and name.endswith((".js", ".css"))
        self.cache_rule = "public, max-age=31536000, immutable" if stamped else "public, max-age=86400" if name.endswith((".png", ".webp", ".jpg", ".ico", ".woff2", ".mp4", ".webm")) else "no-cache"   # code is always checked (a cheap 304 when unchanged), so a deploy never mixes old and new files
        if self.headers.get("If-None-Match") == etag:
            self.send_response(304)
            self.send_header("ETag", etag)
            self.end_headers()
            return
        piece = _re.fullmatch(r"bytes=(\d*)-(\d*)", self.headers.get("Range") or "") if name.endswith((".mp4", ".webm", ".mp3", ".m4a", ".ogg", ".wav")) else None      # iPhones only play video and sound that can be fetched in pieces
        if piece and any(piece.groups()):
            a, b = piece.groups()
            lo, hi = (int(a), min(int(b), size - 1) if b else size - 1) if a else (max(0, size - int(b)), size - 1)
            if lo > hi:
                self.send_response(416)
                self.send_header("Content-Range", f"bytes */{size}")
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            self.send_response(206)
            self.send_header("Content-Type", ctype)
            self.send_header("Content-Range", f"bytes {lo}-{hi}/{size}")
            self.send_header("Content-Length", str(hi - lo + 1))
            self.send_header("Accept-Ranges", "bytes")
            self.send_header("ETag", etag)
            self.end_headers()
            if self.command != "HEAD":
                self._pour(path, raw, lo, hi + 1)
            return
        body = zipped if zipped is not None and "gzip" in (self.headers.get("Accept-Encoding") or "") else raw
        self.send_response(200)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(size if body is None else len(body)))
        self.send_header("ETag", etag)
        self.send_header("Vary", "Accept-Encoding")
        self.send_header("Accept-Ranges", "bytes")
        if body is not None and body is zipped:
            self.send_header("Content-Encoding", "gzip")
        self.end_headers()
        if self.command != "HEAD":
            self._pour(path, body, 0, size if body is None else len(body))

    def _pour(self, path, raw, a, b):
        """Sends bytes a to b, from memory or, for a big file, piece by piece from the disk."""
        if raw is not None:
            return self.wfile.write(raw[a:b])
        with open(path, "rb") as f:
            f.seek(a)
            while a < b and (piece := f.read(min(65536, b - a))):
                self.wfile.write(piece)
                a += len(piece)

    def list_directory(self, path):
        """Nobody gets a list of the files in a folder."""
        self.send_error(404)

    def do_HEAD(self):
        return self._static() if not self.path.startswith("/api/") else self._send(405, {"error": "Use GET."})

    def do_POST(self):
        return self._api("POST") if self.path.startswith("/api/") else self._send(404, {"error": "Not found."})

    def do_DELETE(self):
        return self._api("DELETE") if self.path.startswith("/api/") else self._send(404, {"error": "Not found."})


class Server(socketserver.ThreadingMixIn, http.server.HTTPServer):
    daemon_threads = True
    allow_reuse_address = os.name != "nt"             # Windows would let two servers share one address, and the old one would go on answering
    request_queue_size = 256                          # many players connecting at once queue up instead of being refused


if __name__ == "__main__":
    port = int(os.environ.get("PORT") or (sys.argv[1] if len(sys.argv) > 1 else 5181))
    host = os.environ.get("HOST") or ("0.0.0.0" if os.environ.get("PORT") else "127.0.0.1")
    handler = functools.partial(Handler, directory=str(WEB))
    try:
        server = Server((host, port), handler)
    except OSError:
        sys.exit(f"ARCANA is already running on port {port}, in another terminal. Go to that terminal, press Ctrl + C, then start again here.")
    print(f"Arcana on http://{host}:{port}  |  AI: {'ON (' + llm.label() + ')' if llm.available() else 'OFF (offline mode; add keys to .env)'}  |  hosted={config.HOSTED}", flush=True)
    import pipeline  # noqa: E402
    n = pipeline.resume_unfinished()
    if n:
        print(f"Resumed {n} game build(s) interrupted by the restart", flush=True)
    if config.MEDIA:
        threading.Thread(target=_watch_media, daemon=True).start()
    server.serve_forever()
