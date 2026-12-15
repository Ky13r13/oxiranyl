"""Check the GUI transport with synthetic bytes and a loopback server."""
from http.client import HTTPConnection
from io import BytesIO
import json
from pathlib import Path
import tempfile
from threading import Thread
import unittest
from urllib.parse import quote
from zipfile import ZipFile

from chemflow.gui import ASSETS, WEB, create_server
from chemflow.report import generate


class WorkspaceTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.server = create_server()
        thread = Thread(target=cls.server.serve_forever, daemon=True)
        thread.start()
        cls.addClassCleanup(cls.server.server_close)
        cls.addClassCleanup(thread.join)
        cls.addClassCleanup(cls.server.shutdown)

    def request(self, url, filename=None, body=None, origin=None, status=200):
        conn = HTTPConnection(self.server.authority, timeout=5)
        try:
            headers = {}
            if filename:
                headers["X-Filename"] = quote(filename)
                headers["Origin"] = origin or "http://" + self.server.authority
            conn.request("GET" if filename is None else "POST", url, body, headers)
            response = conn.getresponse()
            data = response.read()
            self.assertEqual(response.status, status, data[:100])
            self.assertEqual(response.getheader("Cache-Control"), "no-store")
            return data
        finally:
            conn.close()

    def test_assets_and_samples(self):
        for url, (asset, _) in ASSETS.items():
            self.assertEqual(self.request(url), (WEB / asset).read_bytes())
        self.assertEqual(self.request("/pair.sdf"), Path("examples/pair.sdf").read_bytes())
        raw = self.request("/Aster-01.mol")
        report = json.loads(self.request("/report.json", "Aster-01.mol", raw))
        record, = report["records"]
        self.assertEqual((record["atoms"], record["bonds"]), (42, 43))

    def test_exports_match_cli_writer(self):
        for path in (Path("examples/synthetic.mol"), Path("examples/pair.sdf")):
            with self.subTest(path=path), tempfile.TemporaryDirectory() as tmp:
                target = Path(tmp) / "inspection"
                generate(path, target)
                raw = path.read_bytes()
                with ZipFile(BytesIO(self.request("/bundle", path.name, raw))) as bundle:
                    self.assertCountEqual(bundle.namelist(), [p.name for p in target.iterdir()])
                    for p in target.iterdir():
                        self.assertEqual(bundle.read(p.name), p.read_bytes())
                        if p.name.startswith("report."):
                            self.assertEqual(self.request("/" + p.name, path.name, raw), p.read_bytes())

    def test_errors(self):
        for name, raw in [("invalid.mol", b"x"), ("pair.sdf", b"\xff"),
                          ("bad.xyz", b""), ("pair.sdf", b"missing delimiter")]:
            with self.subTest(name=name):
                self.assertTrue(self.request("/report.json", name, raw, status=400))

    def test_local_only(self):
        self.request("/report.json", "x.mol", b"", origin="null", status=403)
        self.request("/README.md", status=404)

    def test_original_bytes_and_unicode_name(self):
        raw = b"\xef\xbb\xbf" + Path("examples/synthetic.mol").read_text().replace("\n", "\r\n").encode()
        with ZipFile(BytesIO(self.request("/bundle", "α.mol", raw))) as bundle:
            self.assertEqual(bundle.read("source.mol"), raw)
            self.assertEqual(json.loads(bundle.read("report.json"))["input"], "α.mol")
