"""Public benchmark transport and data checks. No science software or real inputs needed."""
from http.client import HTTPConnection
import json
from pathlib import Path
import tempfile
import threading
import unittest
from unittest.mock import patch

from chemflow import studies
from chemflow.gui import create_server
from chemflow.pocket import RECEPTOR, protein


class StudyTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.home = Path(tmp.name)
        self.enterContext(patch.object(studies, "HOME", self.home))

    def result(self, label, status="0"):
        path = self.home / "studies/docking" / label / "report.json"
        path.parent.mkdir(parents=True)
        path.write_text(json.dumps({"run": label}))
        if status is not None:
            path.with_name("exit.txt").write_text(status)
        return path

    def test_platform_interpreter_paths(self):
        for platform, relative in (("darwin", "bin/python"), ("linux", "bin/python"),
                                   ("win32", "Scripts/python.exe")):
            with self.subTest(platform=platform), patch.object(studies.sys, "platform", platform):
                for study, folder in studies.ENVIRONMENTS.items():
                    expected = self.home / folder / relative
                    self.assertEqual(studies.python(study), expected)
                    self.assertFalse(studies.Jobs().status(study)["available"])
                    expected.parent.mkdir(parents=True, exist_ok=True)
                    expected.touch()
                    self.assertTrue(studies.Jobs().status(study)["available"])
                    expected.unlink()

    def test_only_completed_runs(self):
        self.assertIsNone(studies.latest("docking"))
        good = self.result("20260101")
        self.result("20260102", "1")
        self.result("20260103", None)
        self.assertEqual(studies.latest("docking"), good)
        self.assertIsNone(studies.latest("bbb"))
        self.assertEqual(studies.Jobs().status("docking")["run"], good.parent.name)

    def test_display_receptor_must_match_run_and_manifest(self):
        path = self.result("20260101")
        data = self.home / "public-v1" / RECEPTOR
        data.parent.mkdir()
        data.write_bytes(b"ATOM      1  CA  GLY A   1       1.000   2.000   3.000  1.00  0.00     0.000 C\n"
                         b"ATOM      2  H   GLY A   1       2.000   2.000   3.000  1.00  0.00     0.000 HD\n")
        source = {"sha256": studies.digest(data)}
        report = {"run": "20260101", "inputs": {RECEPTOR: source},
                  "results": {"receptor_heavy_atoms": 1}}
        path.write_text(json.dumps(report))
        with patch.dict(studies.MANIFEST, {RECEPTOR: source}):
            view = json.loads(protein("20260101"))
            self.assertEqual(view["residues"], [{"number": 1, "code": "GLY",
                                                  "atoms": {"CA": [1., 2., 3.]}}])
            with self.assertRaisesRegex(ValueError, "Stale"):
                protein("20260102")
            data.write_bytes(data.read_bytes()+b" ")
            with self.assertRaisesRegex(ValueError, "differs"):
                protein("20260101")
            with patch.dict(studies.MANIFEST, {RECEPTOR: {"sha256": studies.digest(data)}}):
                with self.assertRaisesRegex(ValueError, "differs"):
                    protein("20260101")

    def test_missing_or_modified_input_stops_before_execution(self):
        path = self.home / "public-v1" / "test.dat"
        path.parent.mkdir()
        path.write_bytes(b"approved")
        entry = {"study": "bbb", "sha256": studies.digest(path)}
        with patch.object(studies, "MANIFEST", {path.name: entry}), patch("subprocess.run") as run:
            studies.validate("bbb")
            path.write_bytes(b"changed")
            with self.assertRaisesRegex(ValueError, "changed public input"):
                studies.execute("bbb")
            path.unlink()
            with self.assertRaisesRegex(ValueError, "Missing"):
                studies.execute("bbb")
            run.assert_not_called()

    def test_grid_geometry_order_and_checksum(self):
        path = self.result("20260101")
        file = path.with_name("pocket.C_H.map")
        header = "a\nb\nc\nSPACING 0.375\nNELEMENTS 54 54 54\nCENTER 0 0 0\n"
        file.write_text(header + "1\n2\n" + "0\n" * (55**3-3) + "-1\n")
        def seal(center):
            path.write_text(json.dumps({"outputs": {file.name: studies.digest(file)},
                                        "results": {"grid_center": center}}))
        label = path.parent.name
        seal([0, 0, 0])
        grid = json.loads(studies.grid("C_H", label))
        self.assertEqual((len(grid), grid[:2], grid[-1]), (55**3, [1, 2], -1))
        with self.assertRaisesRegex(ValueError, "changed"):
            studies.grid("C_H", "20260102")
        with self.assertRaisesRegex(ValueError, "Unknown"):
            studies.grid("other", label)
        seal([1, 0, 0])
        with self.assertRaisesRegex(ValueError, "geometry"):
            studies.grid("C_H", label)
        file.write_text(header)
        with self.assertRaisesRegex(ValueError, "checksum"):
            studies.grid("C_H", label)
        seal([0, 0, 0])
        with self.assertRaisesRegex(ValueError, "geometry"):
            studies.grid("C_H", label)

    def test_job_lock_and_error_visibility(self):
        job = studies.Jobs()
        with self.assertRaisesRegex(ValueError, "Unknown"):
            job.start("unknown")
        job.running = "bbb"
        with self.assertRaisesRegex(ValueError, "already running"):
            job.start("docking")
        with patch.object(studies, "execute", side_effect=ValueError("test error")):
            job._run("bbb")
        self.assertIsNone(job.running)
        self.assertEqual(job.status("bbb")["error"], "test error")

    def test_live_trials_are_scoped_to_running_job(self):
        saved = self.result("20260101")
        active = saved.parent.parent / "20260102"
        active.mkdir()
        preview = active / "trial-preview.json"
        job = studies.Jobs()
        job.running = "docking"
        job._track(active)
        self.assertIsNone(job.status("docking")["preview"])
        for bad in ("{", '{"run":"20260101"}'):
            preview.write_text(bad)
            self.assertIsNone(job.status("docking")["preview"])
        trial = {"run": active.name, "total": 6, "runs": [{"poses": [{"score": -1}]}]}
        preview.write_text(json.dumps(trial))
        self.assertEqual(job.status("docking")["preview"], trial)
        self.assertIsNone(job.status("bbb")["preview"])
        self.assertEqual(job.status("docking")["run"], saved.parent.name)
        with patch.object(studies, "execute", side_effect=ValueError("failed trial")):
            job._run("docking")
        self.assertIsNone(job.status("docking")["preview"])
        self.assertEqual(studies.latest("docking"), saved)

    def test_public_routes(self):
        server = create_server()
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        self.addCleanup(server.server_close)
        self.addCleanup(thread.join)
        self.addCleanup(server.shutdown)

        def request(url, status, headers=None, body=None):
            conn = HTTPConnection(server.authority, timeout=5)
            try:
                conn.request("GET" if headers is None else "POST", "/studies/" + url, body, headers or {})
                resp = conn.getresponse()
                self.assertEqual(resp.status, status)
                return resp.read()
            finally:
                conn.close()

        request("docking/report", 404)
        snapshot = json.loads(request("docking/snapshot", 200))
        self.assertEqual(len(snapshot["results"]["runs"]), 6)
        pocket = json.loads(request("docking/snapshot-pocket", 200))
        inputs = json.loads(Path("chemflow/public-inputs.json").read_text())
        self.assertEqual(pocket["sha256"], inputs[RECEPTOR]["sha256"])
        self.assertEqual({row[0] for row in pocket["rows"]}, {"A"})
        with patch("chemflow.gui.sha256") as checksum:
            checksum.return_value.hexdigest.return_value = "changed"
            request("docking/snapshot-pocket", 409)
        request("docking/report", 404)
        self.result("20260101")
        for endpoint in ("report", "status"):
            response = request("docking/" + endpoint, 200)
            self.assertEqual(json.loads(response)["run"], "20260101")
        request("docking/grid/bad/20260101", 409)
        request("docking/protein/20260102", 409)
        with patch("chemflow.gui.protein", return_value=b'{"chain":"A"}') as mock:
            self.assertEqual(json.loads(request("docking/protein/20260101", 200)), {"chain": "A"})
            mock.assert_called_once_with("20260101")
        headers = {"Origin": "http://" + server.authority, "X-Public-Benchmark": "bbb"}
        with patch.object(server.jobs, "start") as start:
            request("bbb/run", 403, {})
            request("bbb/run", 400, headers, b"test")
            request("bbb/run", 400, dict(headers, **{"X-Filename": "x.sdf"}))
            request("docking/run", 400, headers)
            start.assert_not_called()
            request("bbb/run", 202, headers)
            start.assert_called_once_with("bbb")
