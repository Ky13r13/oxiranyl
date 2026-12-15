import hashlib
import json
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest

from chemflow.intake import inspect


class Inspection(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.source = Path("examples/synthetic.mol")

    def cli(self, source, target="result", code=0, diagnostic=b"Inspection failed"):
        dest = self.root / target
        result = subprocess.run([sys.executable, "-m", "chemflow", "inspect",
                                 source, "--output", dest], capture_output=True)
        self.assertEqual(result.returncode, code, result.stderr)
        if code:
            self.assertIn(diagnostic, result.stderr)
        return dest

    def test_bad_files(self):
        for name in ["invalid.mol", "absent.sdf"]:
            self.assertFalse(self.cli(Path("examples") / name, code=1).exists())
        unsupported = self.root / "unsupported.xyz"
        unsupported.write_bytes(self.source.read_bytes())
        output = self.cli(unsupported, code=1, diagnostic=b"Inspection failed: choose a .mol or .sdf file")
        self.assertFalse(output.exists())

    def test_invalid_layout(self):
        mol = self.source.read_text()
        for value in [mol.replace("V2000", "V3000"), mol.replace("  1  2", "  1  3"),
                      mol.replace("0.0000", "   nan"), mol.replace("M  END", "")]:
            path = self.root / "bad.mol"
            path.write_text(value)
            with self.assertRaises(ValueError):
                inspect(path)
        path = self.root / "bad.sdf"
        path.write_text(mol)
        with self.assertRaisesRegex(ValueError, "terminate"):
            inspect(path)

    def test_protect_existing(self):
        dest = self.root / "result"
        dest.mkdir()
        sentinel = dest / "report.md"
        sentinel.write_text("keep")
        self.cli(self.source, code=1)
        self.assertEqual(sentinel.read_text(), "keep")
        self.cli(self.source, "result/report.md", code=1)
        self.assertEqual(sentinel.read_text(), "keep")

    def test_fixed_columns(self):
        mol = self.source.read_text()
        path = self.root / "bad.mol"
        for old, new in [("  2  1", " +2  1"), ("0.0000", "0_0000"),
                         ("0.0000", "1e0000"), ("  1  2", " +1  2"),
                         ("  1  2  1  0  0  0  0", "  1  2 1"),
                         (" C  ", "XC  ")]:
            with self.subTest(new=new):
                path.write_text(mol.replace(old, new, 1))
                with self.assertRaises(ValueError):
                    inspect(path)
        for n in range(8):
            path.write_text("\n".join(mol.splitlines()[:n]))
            with self.assertRaises(ValueError):
                inspect(path)

    def test_encoding_and_usage(self):
        path = self.root / "bad.mol"
        path.write_bytes(b"\xff" + self.source.read_bytes())
        self.assertFalse(self.cli(path, code=1).exists())
        result = subprocess.run([sys.executable, "-m", "chemflow", "inspect"],
                                capture_output=True)
        self.assertEqual(result.returncode, 2)

    def test_sdf_boundaries(self):
        path = self.root / "data.sdf"
        mol = self.source.read_text()
        for tail in ["$$$$\n$$$$\n", "$$$$\nextra", ">  < >\nx\n\n$$$$",
                     ">  <A>\nx\n>  <B>\ny\n\n$$$$"]:
            path.write_text(mol + tail)
            with self.assertRaises(ValueError):
                inspect(path)
        path.write_bytes(("\ufeff" + mol + ">  <A> (1)\nx\u2028y\nz\n\n>  <A>\n\n$$$$").encode())
        _, records = inspect(path)
        self.assertEqual(records[0]["fields"], [
            dict(header=">  <A> (1)", name="A", value="x\u2028y\nz"),
            dict(header=">  <A>", name="A", value="")])

    def test_repeat_both_formats(self):
        mol = [dict(id=1, title="Synthetic", atoms=2, bonds=1,
                    first_line=1, last_line=8, fields=[])]
        pair = [
            dict(id=1, title="Synthetic", atoms=2, bonds=1, first_line=1, last_line=11,
                 fields=[dict(header=">  <ID>", name="ID", value="Demo 1")]),
            dict(id=2, title="Synthetic", atoms=2, bonds=1, first_line=13, last_line=23,
                 fields=[dict(header=">  <ID>", name="ID", value="Demo 2")]),
        ]
        for source, expected in [(self.source, mol), (Path("examples/pair.sdf"), pair)]:
            a = self.cli(source, source.stem)
            b = self.cli(source, source.stem + "-repeat")
            for name in ["report.md", "report.json"]:
                self.assertEqual((a / name).read_bytes(), (b / name).read_bytes())
            data = json.loads((a / "report.json").read_bytes())
            self.assertIn("~~~json\n" + (a / "report.json").read_text() + "~~~\n",
                          (a / "report.md").read_text())
            raw = source.read_bytes()
            self.assertEqual(data["archive"], "source" + source.suffix)
            for dest in (a, b):
                self.assertEqual((dest / data["archive"]).read_bytes(), raw)
            self.assertEqual(data["records"], expected)
            self.assertEqual(data["sha256"], hashlib.sha256(raw).hexdigest())
            self.assertEqual(data["endpoints"], {
                "biochemical inhibition": "unassessed",
                "cellular effects": "unassessed",
                "ADMET": "unassessed",
                "CNS exposure": "unassessed",
                "therapeutic efficacy": "unassessed",
            })
