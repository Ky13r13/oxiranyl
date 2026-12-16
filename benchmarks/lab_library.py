"""Build the read-only structure index using only pinned public CSVs."""
from collections import Counter, defaultdict
import csv
from functools import lru_cache
from hashlib import sha256
import json
import math
from pathlib import Path
import sys
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

from rdkit import Chem, rdBase
from chemflow.lab import key_for, SOURCES

HASHES = {
    "BigSolDBv2.2.csv": "6b63f86601369f92530bedf6b93c3fb92a2731390b28a0aabf55ad005acba401",
    "BigSolDBv2.2_methods.csv": "1ed6e3aadfd6095c4ff3e5f9307087ba7ec4a688201b94e8b5efc4827a635eae",
    "BigSolDBv2.2_solid_forms.csv": "e2f62971eb32a6806daac6da4e2d39a029235b496452c4d2e03cfdf4d9df2584",
    "BP.csv": "4d9f54164b4395907f859ed860ed4c8a085c963c21812bce02b146c288915bd5"
}


@lru_cache(maxsize=None)
def identity(smi):
    mol = Chem.MolFromSmiles(smi)
    if not mol:
        return None, None
    return key_for(mol), mol


def number(value):
    if not value:
        return None
    v = float(value)
    if not math.isfinite(v):
        raise ValueError("Non-finite reference value")
    return v


def build(folder, target):
    def read(file):
        path = folder/file
        if sha256(path.read_bytes()).hexdigest() != HASHES[file]:
            raise ValueError("Unexpected data revision for "+file)
        with path.open(encoding="utf-8-sig", newline="") as f:
            yield from csv.DictReader(f)

    counts = Counter()
    records = defaultdict(lambda:dict(solubility=[],thermal=[],boiling=[]))
    methods = {r["doi"]:r for r in read("BigSolDBv2.2_methods.csv")}
    for r in read("BigSolDBv2.2.csv"):
        key, _ = identity(r["SMILES_Solute"])
        if not key:
            counts["excluded_solubility"] += 1
            continue
        m = methods.get(r["Source"], {})
        record = records[key]
        record.setdefault("name",r["Compound_Name"])
        record["solubility"].append(dict(
            temperature_K=number(r["Temperature_K"]), solvent=r["Solvent"],
            solvent_smiles=r["SMILES_Solvent"], mole_fraction=number(r["Solubility(mole_fraction)"]),
            mol_per_L_solvent=number(r["Solubility(mol/L)"]), doi=r["Source"],
            form=r["solid_form_label"], method=m.get("method"), type=m.get("solubility_type"),
            pressure_kPa=number(m.get("pressure_kPa"))))
        counts["solubility"] += 1

    for r in read("BigSolDBv2.2_solid_forms.csv"):
        key, _ = identity(r["SMILES_Solute"])
        if not (r["melting_point_K"] or r["decomposition_temperature_K"]):
            continue
        if key not in records:
            counts["excluded_thermal"] += 1
            continue
        records[key]["thermal"].append(dict(
            melting_K=number(r["melting_point_K"]), decomposition_K=number(r["decomposition_temperature_K"]),
            method=r["melting_point_method"], form=r["solid_form_label"] or r["solid_form"], doi=r["doi"]))
        counts["thermal"] += 1

    for r in read("BP.csv"):
        key, mol = identity(r["SMILES"])
        if not key or not r["BP"]:
            counts["excluded_boiling"] += 1
            continue
        if r["InChIKey"] != Chem.MolToInchiKey(mol):
            counts["unconfirmed_boiling"] += 1
            continue
        records[key].setdefault("name", r["Preferred_name"] or r["NAME"])
        records[key]["boiling"].append(dict(temperature_C=number(r["BP"]),pressure_kPa=None,
                                             row=r["row ID"],cas=r["CAS RN"]))
        counts["boiling"] += 1

    meta = dict(rdkit=rdBase.rdkitVersion, hashes=HASHES, datasets=SOURCES, counts=counts,
                structures=len(records), license="CC BY 4.0", credit="Krasnov et al. / NovaMechanics")
    with ZipFile(target,"x") as out:
        for key, row in sorted(records.items())+[("manifest.json",meta)]:
            data = json.dumps(row,separators=(",",":"),allow_nan=False,sort_keys=True)
            out.writestr(ZipInfo(key), data, compress_type=ZIP_DEFLATED)
    print(rdBase.rdkitVersion, len(records), counts)
    print(sha256(target.read_bytes()).hexdigest())


if __name__ == "__main__":
    build(Path(sys.argv[1]), Path(sys.argv[2]))
