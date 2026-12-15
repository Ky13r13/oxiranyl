"""Run from the project root with python tests/verify_phase1.py."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest


def main():
    Path("build").mkdir(exist_ok=True)
    root = Path(tempfile.mkdtemp(prefix="verify-", dir="build")).resolve()
    print(root, flush=True)
    env = dict(os.environ, TMPDIR=str(root))
    check = unittest.TestCase()
    with (root / "checks.txt").open("x", encoding="utf-8") as log:
        def record(message):
            print(message, flush=True)
            print(message, file=log, flush=True)

        def run(*args):
            command = [sys.executable, "-m", *map(str, args)]
            result = subprocess.run(command, env=env, capture_output=True)
            record(subprocess.list2cmdline(command) + f" exited {result.returncode}")
            record((result.stdout + result.stderr).decode(errors="replace"))
            result.check_returncode()
            return result.stderr.splitlines()

        discovery = run("unittest", "discover", "-s", "tests", "-v")
        passed = sum(line.endswith(b" ... ok") for line in discovery)
        record(f"Passing tests: {passed} (minimum 7)")
        check.assertGreaterEqual(passed, 7)
        run("chemflow", "--help")
        for source in (Path("examples/synthetic.mol"), Path("examples/pair.sdf")):
            raw = source.read_bytes()
            digest = hashlib.sha256(raw).hexdigest()
            first = None
            for i in (1, 2):
                dest = root / f"{source.stem}{i}"
                run("chemflow", "inspect", source, "--output", dest)
                reports = [(dest / name).read_bytes() for name in ("report.json", "report.md")]
                data = json.loads(reports[0])
                check.assertEqual((dest / ("source" + source.suffix)).read_bytes(), raw)
                check.assertEqual(data["sha256"], digest)
                check.assertIn(b"~~~json\n" + reports[0] + b"~~~\n", reports[1])
                if first is not None:
                    check.assertEqual(reports, first)
                first = reports
            record(f"{source} archives, embedded JSON and repeated reports matched {digest}")


if __name__ == "__main__":
    main()
