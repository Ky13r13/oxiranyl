"""Reproduce or check the pinned Windows public pilot environments. No science runs."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
from tempfile import TemporaryDirectory
from urllib.request import urlopen

ROOT = Path(__file__).resolve().parents[1]


def install_file(path, entry, install):
    if install and not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        with TemporaryDirectory(dir=path.parent) as folder:
            tmp = Path(folder) / path.name
            with urlopen(entry["url"], timeout=120) as response, tmp.open("xb") as dest:
                shutil.copyfileobj(response, dest)
            if sha256(tmp.read_bytes()).hexdigest() != entry["sha256"]:
                raise ValueError(f"Source bytes changed for {path.name}. Stop for review.")
            tmp.rename(path)
    if not path.is_file() or sha256(path.read_bytes()).hexdigest() != entry["sha256"]:
        raise ValueError(f"Missing or changed file {path.name}. Existing files are never replaced.")


def canonical(name):
    return re.sub(r"[-_.]+", "-", name).lower()


def check_packages(env, lock):
    python = env / "Scripts/python.exe"
    report = json.loads((env/"install.json").read_text(encoding="utf-8"))
    hashes = {canonical(i["metadata"]["name"]): i["download_info"]["archive_info"]["hashes"]["sha256"]
              for i in report["install"]}
    rows = json.loads(subprocess.check_output(
        [python, "-m", "pip", "--disable-pip-version-check", "list", "--format=json"]))
    versions = {canonical(i["name"]): i["version"] for i in rows}
    pins = lock.read_text().splitlines()
    for line in pins:
        package, digest = line.split(" --hash=sha256:")
        name, version = package.split("==")
        if versions.get(canonical(name)) != version or hashes.get(canonical(name)) != digest:
            raise ValueError(f"Package or installer report mismatch for {name}")
    subprocess.run([python, "-m", "pip", "check"], check=True)
    print(f"{env.name} verified {len(pins)} versions and wheel digests from the install report.")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--install", action="store_true", help="Download public inputs and create missing environments")
    args = parser.parse_args()
    if sys.platform != "win32" or sys.version_info[:2] != (3, 13) or platform.machine() != "AMD64" or sys.maxsize < 2**32:
        parser.error("Use 64-bit Windows x86-64 CPython 3.13.")
    home = Path(os.environ["LOCALAPPDATA"]) / "Oxiranyl"
    manifest = json.loads((ROOT/"chemflow/public-inputs.json").read_text())
    for name, entry in manifest.items():
        install_file(home/"public-v1"/name, entry, args.install)
    print(f"{len(manifest)} public input digests matched.")
    for study in ("dock", "bbb"):
        lock = ROOT / "environments" / f"{study}-win-amd64-py313.txt"
        env = home / f"{study}-313"
        if args.install and not env.exists():
            subprocess.run([sys.executable, "-m", "venv", env], check=True)
            subprocess.run([env/"Scripts/python.exe", "-m", "pip", "install", "--only-binary=:all:",
                            "--require-hashes", "--report", env/"install.json", "-r", lock], check=True)
        check_packages(env, lock)


if __name__ == "__main__":
    main()
