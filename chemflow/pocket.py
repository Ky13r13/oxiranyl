"""Read-only display of the pinned 1IEP docking receptor in the Vina frame."""
from collections import defaultdict
from hashlib import sha256
import json
import math

from . import studies

RECEPTOR = "1iep_receptor.pdbqt"


def protein(label):
    path = studies.latest("docking")
    if not path or path.parent.name != label:
        raise ValueError("Stale pose")
    report = json.loads(path.read_text(encoding="utf-8"))
    raw = (studies.HOME / "public-v1" / RECEPTOR).read_bytes()
    digest = sha256(raw).hexdigest()
    if (digest != studies.MANIFEST[RECEPTOR]["sha256"]
            or digest != report["inputs"][RECEPTOR]["sha256"]
            or report["run"] != label):
        raise ValueError("Receptor differs from the input to this run")
    residues = defaultdict(dict)
    for line in raw.decode("ascii").splitlines():
        if not line.startswith("ATOM  ") or line[21] != "A" or line[26] != " ":
            raise ValueError("Unexpected chain or component")
        if line.split()[-1] in ("H", "HD", "HS"):
            continue
        key = int(line[22:26]), line[17:20].strip()
        name = line[12:16].strip()
        xyz = [float(line[i:i+8]) for i in (30, 38, 46)]
        if name in residues[key] or not all(map(math.isfinite, xyz)):
            raise ValueError("Invalid atom record")
        residues[key][name] = xyz
    if (sum(map(len, residues.values())) != report["results"]["receptor_heavy_atoms"]
            or not residues or any("CA" not in atoms for atoms in residues.values())):
        raise ValueError("Incomplete receptor")
    rows = [dict(number=num, code=code, atoms=atoms) for (num, code), atoms in sorted(residues.items())]
    return json.dumps(dict(chain="A", residues=rows, sha256=digest), separators=(",", ":")).encode()
