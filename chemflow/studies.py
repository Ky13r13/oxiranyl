"""Run the two fixed public pilots in separate Python processes. No file uploads."""
from datetime import datetime, timezone
import hashlib
from importlib import metadata
import json
import os
from pathlib import Path
import platform
import subprocess
import sys
import threading

PACKAGE = Path(__file__).resolve().parent
HOME = Path(os.environ.get("LOCALAPPDATA", Path.home()/".local/share"))/"Oxiranyl"
ENVIRONMENTS = {"docking":"dock-313", "bbb":"bbb-313"}
PROBES = ("C_H", "C_P", "N_A", "N_D", "O_A")
MANIFEST = json.loads((PACKAGE/"public-inputs.json").read_text(encoding="utf-8"))


def digest(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def inputs(study):
    return {name:source for name,source in MANIFEST.items() if source["study"]==study}


def validate(study):
    for name,source in inputs(study).items():
        path = HOME/"public-v1"/name
        if not path.is_file() or digest(path) != source["sha256"]:
            raise ValueError(f"Missing or changed public input {name}. Check the pinned setup.")


def python(study):
    return HOME/ENVIRONMENTS[study]/("Scripts/python.exe" if sys.platform == "win32" else "bin/python")


def execute(study, on_start=None):
    validate(study)
    if not python(study).is_file():
        raise ValueError("Missing isolated environment. See the benchmark setup.")
    label = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%S%fZ")
    out = HOME/"studies"/study/label
    out.mkdir(parents=True)
    if on_start:
        on_start(out)
    args = [python(study),"-X","utf8","-m","chemflow.studies",study,label]
    env = dict(os.environ, CUDA_VISIBLE_DEVICES="-1", OMP_NUM_THREADS="4",
               OMP_DYNAMIC="FALSE", OPENBLAS_NUM_THREADS="1")
    with (out/"worker.log").open("xb") as log:
        result = subprocess.run(args,env=env,stdout=log,stderr=subprocess.STDOUT)
    (out/"exit.txt").write_text(str(result.returncode),encoding="ascii")
    if result.returncode or not (out/"report.json").is_file():
        raise ValueError(f"Run failed. Inspect studies/{study}/{label}/worker.log.")
    return out


def worker(study, label):
    validate(study)
    out = HOME/"studies"/study/label
    if study=="docking":
        from .benchmark_docking import run
    else:
        from .benchmark_bbb import run
    started = datetime.now(timezone.utc).isoformat()
    results = run(HOME/"public-v1", out)
    sources = [PACKAGE/"studies.py", PACKAGE/f"benchmark_{study}.py",PACKAGE/"public-inputs.json"]
    report = dict(schema="oxiranyl-public/1", study=study, run=label, started=started,
                  finished=datetime.now(timezone.utc).isoformat(), python=platform.python_version(),
                  system=platform.platform(), packages={p.name:p.version for p in metadata.distributions()},
                  sources={f.name:digest(f) for f in sources}, inputs=inputs(study),
                  validation="Exploratory public pilot. Independent review pending.",
                  outputs={f.name:digest(f) for f in out.iterdir() if f.name!="worker.log"},
                  results=results)
    with (out/"report.json").open("x",encoding="utf-8") as stream:
        json.dump(report,stream,indent=2,sort_keys=True,allow_nan=False)


def latest(study):
    root = HOME/"studies"/study
    for path in sorted(root.glob("20*/report.json"), reverse=True):
        status = path.with_name("exit.txt")
        if status.is_file() and status.read_text().strip()=="0":
            return path
    return None


def grid(probe, label):
    if probe not in PROBES:
        raise ValueError("Unknown probe")
    path = latest("docking")
    if path is None or path.parent.name != label:
        raise ValueError("The displayed run changed. Reopen Docking.")
    report = json.loads(path.read_text(encoding="utf-8"))
    f = path.with_name(f"pocket.{probe}.map")
    if digest(f) != report["outputs"][f.name]:
        raise ValueError("Map checksum mismatch")
    data = f.read_text(encoding="ascii").splitlines()
    if (data[3].split()!=["SPACING","0.375"] or data[4].split()!=["NELEMENTS","54","54","54"] or
        list(map(float,data[5].split()[1:]))!=report["results"]["grid_center"] or len(data)!=6+55**3):
        raise ValueError("Map geometry mismatch")
    return json.dumps(list(map(float,data[6:])),allow_nan=False,separators=(",",":")).encode()


class Jobs:
    """Serialize expensive work in each GUI process. Keep the previous report on failure."""
    def __init__(self):
        self.lock = threading.Lock()
        self.running = None
        self.errors = {}
        self.active_dir = None

    def start(self, study):
        with self.lock:
            if self.running:
                raise ValueError("A public benchmark is already running.")
            if study not in ENVIRONMENTS:
                raise ValueError("Unknown study")
            self.errors.pop(study,None)
            self.running = study
        threading.Thread(target=self._run,args=(study,),daemon=True).start()

    def _track(self, path):
        with self.lock:
            self.active_dir = path

    def _run(self,study):
        try:
            execute(study, self._track)
        except (ValueError,OSError) as exc:
            self.errors[study] = str(exc)
        finally:
            with self.lock:
                self.running = None
                self.active_dir = None

    def status(self,study):
        with self.lock:
            path = latest(study)
            preview = None
            if study == self.running == "docking" and self.active_dir:
                try:
                    item = json.loads((self.active_dir/"trial-preview.json").read_text(encoding="utf-8"))
                    if item.get("run") == self.active_dir.name:
                        preview = item
                except (OSError, ValueError):
                    pass  # A preview is optional. Keep the last complete report available.
            return dict(running=self.running,error=self.errors.get(study),preview=preview,
                        available=python(study).is_file(), run=path.parent.name if path else None)


if __name__ == "__main__":
    worker(*sys.argv[1:])
