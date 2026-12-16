"""Audit saved public results and reference conversions without rerunning any model."""
import csv
import itertools
import json
import math
from pathlib import Path
from statistics import mean

from chemflow import lab, studies

NIST_K = {"CO":337.8, "CCO":351.5, "Cc1ccccc1":383.8, "CC#N":354.8}


def rank_metrics(rows, name):
    pairs = sorted(((float(r[name]),int(r["label"])) for r in rows), reverse=True)
    pos = sum(y for _,y in pairs)
    neg = len(rows)-pos
    tp = fp = correct = precision = 0
    for _, group in itertools.groupby(pairs, key=lambda p:p[0]):
        ys = [y for _,y in group]
        p = sum(ys)
        n = len(ys)-p
        correct += n*(tp+p/2)
        tp += p
        fp += n
        precision += p*tp/(tp+fp)
    return correct/(pos*neg), precision/pos, mean((p-y)**2 for p,y in pairs)


def audit():
    if not __debug__:
        raise RuntimeError("Run with assertions enabled")
    from rdkit import Chem
    from .lab_library import HASHES, identity
    folder=Path("build/lab-sources-1")
    source=folder/"BigSolDBv2.2.csv"
    assert studies.digest(source)==HASHES[source.name]
    library=lab.library()
    manifest=json.loads(library.read("manifest.json"))
    count=0
    records={}
    with source.open(encoding="utf-8-sig",newline="") as f:
        for row in csv.DictReader(f):
            key,_=identity(row["SMILES_Solute"])
            if not key:
                continue
            if key not in records:
                records[key]=iter(lab.lookup(key)["solubility"])
            saved=next(records[key])
            assert saved["solvent"]==row["Solvent"] and saved["doi"]==row["Source"]
            assert saved["temperature_K"]==float(row["Temperature_K"])
            assert saved["mole_fraction"]==float(row["Solubility(mole_fraction)"])
            assert saved["mol_per_L_solvent"]==(float(row["Solubility(mol/L)"]) if row["Solubility(mol/L)"] else None)
            count+=1
    assert count==manifest["counts"]["solubility"] and all(next(it,None) is None for it in records.values())
    print("Solubility rows checked",count)
    diffs=[]
    for smi,k in NIST_K.items():
        item=lab.lookup(lab.key_for(Chem.MolFromSmiles(smi)))
        value,=item["boiling"]
        diffs.append(abs(value["temperature_C"]-(k-273.15)))
        print(item["name"],value["temperature_C"],k,round(diffs[-1],3))
    print("Mean absolute difference",round(mean(diffs),3))

    dock=studies.latest("docking")
    assert studies.digest(dock)=="b79e28f7c9a9218db0fc2737dd1edbbc07246b7215eb6abcc1a3ad9307a80069"
    d=json.loads(dock.read_bytes())["results"]
    print("Vina box",d["grid_center"],d["spacing"])
    assert len(d["runs"])==6
    for r in d["runs"]:
        first=r["poses"][0]
        assert first["rmsd"]<=2 and first["close_pairs"]==0
        assert len(set(first["contacts"]) & set(d["reference_contacts"]))==21
        if r["effort"]==32:
            print("Vina tutorial score difference",r["seed"],round(first["score"]+13.23,4))

    bbb=studies.latest("bbb")
    assert studies.digest(bbb)=="e8d41146acd5d539696ef56bda5a4d0ae61312470b713c8d10c2d8edbab2c9ef"
    b=json.loads(bbb.read_bytes())["results"]
    with (bbb.parent/"predictions.csv").open(newline="") as f:
        rows=list(csv.DictReader(f))
    assert len(rows)==1424
    for name,report in b["models"].items():
        metrics=rank_metrics(rows,name)
        print(name,*[round(x,5) for x in metrics])
        for k,x in zip(["roc_auc","average_precision","brier"],metrics):
            assert math.isclose(report[k]["value"],x,abs_tol=1e-8)


if __name__=="__main__":
    audit()
