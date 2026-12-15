"""Loopback-only, in-memory adapter for the offline inspector."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from pathlib import Path
from urllib.parse import unquote
import webbrowser
from zipfile import ZipFile

from .intake import records_from_bytes
from .report import report_files

WEB = Path(__file__).with_name("web")
ASSETS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/style.css": ("style.css", "text/css"),
    "/app.js": ("app.js", "text/javascript"),
    "/viewer.js": ("viewer.js", "text/javascript"),
    "/mark.svg": ("mark.svg", "image/svg+xml"),
    "/Aster-01.mol": ("Aster-01.mol", "text/plain"),
    "/pair.sdf": ("pair.sdf", "text/plain"),
}
MAX_BYTES = 8 * 1024 * 1024


def export(files, target):
    if target == "/bundle":
        result = BytesIO()
        with ZipFile(result, "w") as archive:
            for name, data in files.items():
                archive.writestr(name, data)
        return result.getvalue(), "application/zip"
    if target == "/report.md":
        return files["report.md"], "text/plain"
    return files["report.json"], "application/json"


class Workspace(BaseHTTPRequestHandler):
    def log_message(self, *args):
        # No filenames or request data in the console.
        pass

    def reply(self, data, mime="text/plain; charset=utf-8", status=200):
        self.send_response(status)
        self.send_header("Content-Type", mime)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Content-Security-Policy",
                         "default-src 'self'; style-src 'self' 'unsafe-inline'; "
                         "object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.headers.get("Host") != self.server.authority:
            return self.reply(b"Local requests only", status=403)
        if self.path not in ASSETS:
            return self.reply(b"Unknown asset", status=404)
        asset, mime = ASSETS[self.path]
        self.reply((WEB / asset).read_bytes(), mime)

    def do_POST(self):
        host = self.server.authority
        if (self.headers.get("Host") != host or self.headers.get("Origin") != "http://" + host
                or "X-Filename" not in self.headers):
            return self.reply(b"Local requests only", status=403)
        if self.path not in ("/report.json", "/report.md", "/bundle", "/properties.json"):
            return self.reply(b"Unknown action", status=404)
        try:
            size = int(self.headers.get("Content-Length", "-1"))
            if not 0 <= size <= MAX_BYTES:
                return self.reply(b"Choose a file up to 8 MiB.", status=413)
            name = unquote(self.headers["X-Filename"], errors="strict")
            if not name or any(c in name for c in "/\\:\r\n\0"):
                raise ValueError("Expected a filename without folders")
            path = Path(name)
            raw = self.rfile.read(size)
            if len(raw) != size:
                raise ValueError("Incomplete file")
            records = records_from_bytes(raw, path.suffix.lower())
            if self.path == "/properties.json":
                from .properties import properties_json
                return self.reply(properties_json(path, raw, records), "application/json")
            files = report_files(path, raw, records)
            self.reply(*export(files, self.path))
        except UnicodeError:
            self.reply(b"Export a UTF-8 copy of the file.", status=400)
        except ValueError as exc:
            self.reply(str(exc).encode(), status=400)


def create_server(port=0):
    server = ThreadingHTTPServer(("127.0.0.1", port), Workspace)
    server.authority = f"127.0.0.1:{server.server_port}"
    return server


def launch(port, open_browser):
    with create_server(port) as server:
        url = f"http://{server.authority}/"
        print(f"Oxiranyl is running at {url}\nPress Ctrl+C to stop.", flush=True)
        if open_browser:
            webbrowser.open(url)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
