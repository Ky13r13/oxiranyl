"""Loopback-only, in-memory adapter for the offline inspector."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from hashlib import sha256
import json
from pathlib import Path
from urllib.parse import unquote
import webbrowser
from zipfile import ZipFile

from .intake import records_from_bytes
from .report import report_files
from . import studies
from .pocket import protein

WEB = Path(__file__).with_name("web")
ASSETS = {
    "/": ("index.html", "text/html; charset=utf-8"),
    "/style.css": ("style.css", "text/css"),
    "/app.js": ("app.js", "text/javascript"),
    "/viewer.js": ("viewer.js", "text/javascript"),
    "/studies.js": ("studies.js", "text/javascript"),
    "/tv-results.json": ("tv-results.json", "application/json"),
    "/tv20s.json": ("tv20s.json", "application/json"),
    "/protein.js": ("protein.js", "text/javascript"),
    "/protein-display.json": ("protein-display.json", "application/json"),
    "/pocket.js": ("pocket.js", "text/javascript"),
    "/studies.css": ("studies.css", "text/css"),
    "/mark.svg": ("mark.svg", "image/svg+xml"),
    "/research.js": ("research.js", "text/javascript"),
    "/sar-data.js": ("sar-data.js", "text/javascript"),
    "/scheme.js": ("scheme.js", "text/javascript"),
    "/stoichiometry.js": ("stoichiometry.js", "text/javascript"),
    "/lab.js": ("lab.js", "text/javascript"),
    "/Benzoic-acid.mol": ("Benzoic-acid.mol", "text/plain"),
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
                         "img-src 'self' data:; object-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path.startswith("/library/"):
            from .library.http import serve
            return serve(self)
        if self.headers.get("Host") != self.server.authority:
            return self.reply(b"Local requests only", status=403)
        if self.path == "/studies/docking/snapshot":
            snapshot = WEB.parents[1] / "native" / "data" / "docking.json"
            if not snapshot.is_file():
                return self.reply(b"No bundled poses available.", status=404)
            return self.reply(snapshot.read_bytes(), "application/json")
        if self.path == "/studies/docking/snapshot-pocket":
            source = WEB.parents[1] / "native" / "data" / "abl.json"
            if not source.is_file():
                return self.reply(b"Bundled pocket unavailable.", status=404)
            data = source.read_bytes()
            if sha256(data).hexdigest() != "ca37e1f14903529c0e44e62dd162fffc099b6a492772a817700f8cb30cd0a57d":
                return self.reply(b"Bundled pocket checksum mismatch.", status=409)
            return self.reply(data, "application/json")
        for study in studies.ENVIRONMENTS:
            if self.path == f"/studies/{study}/status":
                return self.reply(json.dumps(self.server.jobs.status(study)).encode(), "application/json")
            if self.path == f"/studies/{study}/report":
                path = studies.latest(study)
                if not path:
                    return self.reply(b"No completed public run.", status=404)
                return self.reply(path.read_bytes(), "application/json")
        if self.path.startswith("/studies/docking/protein/"):
            try:
                data = protein(self.path.removeprefix("/studies/docking/protein/"))
            except (OSError, ValueError, KeyError, IndexError):
                return self.reply(b"Protein unavailable. Verify the public 1IEP input and reopen Docking.", status=409)
            return self.reply(data, "application/json")
        if self.path.startswith("/studies/docking/grid/"):
            try:
                probe, label = self.path.split("/")[4:]
                return self.reply(studies.grid(probe, label), "application/json")
            except (OSError, ValueError, KeyError, IndexError):
                return self.reply(b"Grid unavailable or changed. Reopen Docking.", status=409)
        if self.path not in ASSETS:
            return self.reply(b"Unknown asset", status=404)
        asset, mime = ASSETS[self.path]
        self.reply((WEB / asset).read_bytes(), mime)

    def do_POST(self):
        if self.path.startswith("/library/"):
            from .library.http import serve
            return serve(self)
        host = self.server.authority
        if self.headers.get("Host") != host or self.headers.get("Origin") != "http://" + host:
            return self.reply(b"Local requests only", status=403)
        for study in studies.ENVIRONMENTS:
            if self.path == f"/studies/{study}/run":
                if (self.headers.get("X-Public-Benchmark") != study or "X-Filename" in self.headers
                        or self.headers.get("Content-Length", "0") != "0" or "Transfer-Encoding" in self.headers):
                    return self.reply(b"Fixed public inputs only", status=400)
                try:
                    self.server.jobs.start(study)
                    return self.reply(b"Started", status=202)
                except ValueError as exc:
                    return self.reply(str(exc).encode(), status=409)
        if self.path == "/custom-study":
            from .custom import execute
            if self.headers.get("X-Oxiranyl-Study") != "public" or "Transfer-Encoding" in self.headers:
                return self.reply(b"Confirm public study inputs", status=403)
            try:
                size = int(self.headers.get("Content-Length", "-1"))
                if not 0 < size <= 40 * 1024 * 1024:
                    return self.reply(b"Study request must fit within 40 MiB.", status=413)
                return self.reply(execute(self.rfile.read(size)), "application/json")
            except (ValueError, OSError) as exc:
                return self.reply(str(exc).encode(), status=400)
        if "X-Filename" not in self.headers:
            return self.reply(b"Local requests only", status=403)
        if self.path not in ("/report.json", "/report.md", "/bundle", "/properties.json", "/scheme.json"):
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
            if self.path == "/scheme.json":
                from .scheme import scheme_json
                try:
                    return self.reply(scheme_json(raw, path.suffix.lower()), "application/json")
                except (ImportError, OSError):
                    raise ValueError("Open Oxiranyl with the separate RDKit environment.")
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
    server.jobs = studies.Jobs()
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
