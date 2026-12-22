#!/usr/bin/env python3
"""
Tiny static server for previewing `www/index.html` outside Capacitor.

    python3 scripts/serve.py [port]      # default 5173

Binds 0.0.0.0 and allows any Host header so it also works behind the Arena
preview proxy (https://{port}-{sandbox}.e2b.app) and on a phone over LAN.
"""
import http.server
import os
import socketserver
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "www"
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 5173


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        # never cache during development
        self.send_header("Cache-Control", "no-store, max-age=0")
        self.send_header("Access-Control-Allow-Origin", "*")
        super().end_headers()

    def log_message(self, fmt, *args):  # quieter logs
        sys.stderr.write("%s - %s\n" % (self.address_string(), fmt % args))


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    os.chdir(ROOT)
    with Server(("0.0.0.0", PORT), Handler) as httpd:
        print(f"nightreel dev server → http://0.0.0.0:{PORT}/  (root {ROOT})", flush=True)
        httpd.serve_forever()
