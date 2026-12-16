"""Run explicitly on an approved Apple Silicon bundle, with synthetic files only."""
import base64
import hashlib
import io
import json
from pathlib import Path
import subprocess
import sys
import unittest
from zipfile import ZipFile


class MacWorker(unittest.TestCase):
    def run_job(self, action, data, name="Untitled.MOL"):
        result = subprocess.run(
            [resources/"library/python/bin/python3.12", "-I", "-B", "-X", "utf8",
             resources/"properties/worker.py"],
            input=json.dumps(dict(action=action, name=name,
                                  bytes=base64.b64encode(data).decode())).encode(),
            capture_output=True, timeout=40, check=True)
        return json.loads(result.stdout)

    def test_untitled(self):
        source = Path("examples/synthetic.mol").read_text().replace(
            "Synthetic\n  ChemFlow", "\n  ChemDraw          2D")
        for ending in ("\n", "\r\n", "\r"):
            data = source.replace("\n", ending).encode()
            report = self.run_job("properties", data)
            self.assertNotIn("error", report)
            self.assertEqual(report["sha256"], hashlib.sha256(data).hexdigest())
            self.assertEqual(report["records"][0]["values"]["formula"], "CH4O")
            self.assertAlmostEqual(report["records"][0]["values"]["molar_mass_g_mol"], 32.042)
            self.assertEqual(report["endpoints"]["BBB"], "unassessed")
        bundle = self.run_job("bundle", data)
        with ZipFile(io.BytesIO(base64.b64decode(bundle["zip"]))) as archive:
            self.assertEqual(archive.read("source.mol"), data)

    def test_pair_and_errors(self):
        raw = Path("examples/pair.sdf").read_bytes()
        for action in ("report", "properties"):
            result = self.run_job(action, raw, "pair.sdf")
            self.assertEqual(len(result["records"]), 2)
        self.assertIn("error", self.run_job("properties", b"invalid"))
        self.assertIn("error", self.run_job("unknown", raw))


if __name__ == "__main__":
    resources = Path(sys.argv.pop(1)).resolve()/"Contents/Resources"
    unittest.main()
