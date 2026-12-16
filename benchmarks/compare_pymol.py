"""Offline display cross-check using PyMOL's own readers and spatial selections."""
import json
import math
import os
from pathlib import Path
import sys
from importlib.metadata import version

from pymol import cmd
from chemflow.studies import HOME, MANIFEST, digest, latest

ROOT = Path(__file__).resolve().parents[1]
PUBLIC = HOME/"public-v1"


def check(condition, detail):
    if not condition:
        raise ValueError(detail)


def matches(observed, expected):
    check(len(observed)==len(expected), "Count differs")
    pending = list(expected)
    worst = 0.
    for a in observed:
        hits = [(i,math.dist(a.coord,xyz)) for i,(el,xyz) in enumerate(pending)
                if a.symbol==el and math.dist(a.coord,xyz)<.0001]
        check(len(hits)==1,"Ambiguous or missing atom")
        index,error = hits[0]
        pending.pop(index)
        worst = max(worst,error)
    return worst


def run(folder):
    report = latest("docking")
    raw = json.loads(report.read_text())
    d = raw["results"]
    tv = json.loads((ROOT/"chemflow/web/tv20s.json").read_text())
    for name in ["8p0t.cif.gz","1iep.cif.gz","1iep_receptor.pdbqt"]:
        check(digest(PUBLIC/name)==MANIFEST[name]["sha256"],"Input changed")
    check(tv["sha256"]==MANIFEST["8p0t.cif.gz"]["sha256"],"Wrong Tv20S source")
    result = dict(pymol=version("pymol-open-source"), report=digest(report),
                  run=raw["run"], tv20s=[], imatinib=[])
    os.chdir(PUBLIC)
    cmd.do("@"+(ROOT/"benchmarks/Tv20S.pml").as_posix())
    cmd.sync()
    for site in tv["sites"]:
        ligand = "Tv20S and chain "+site["component"]+" and resn X5C and present"
        atoms = cmd.get_model(ligand).atom
        error = matches(atoms,list(zip(tv["atoms"],site["xyz"],strict=True)))
        nearby = cmd.get_model("(Tv20S and polymer.protein and present and not hydro) within 4 of ("+ligand+")").atom
        contacts = {(a.chain, a.resn, int(a.resi)) for a in nearby}
        check(contacts=={(r["chain"],r["code"],r["number"]) for r in site["residues"]},"Tv20S contacts")
        result["tv20s"].append(dict(chain=site["chain"], atoms=len(atoms),
                                    residues=len(contacts), max_difference_A=error))
    cmd.set("cif_use_auth",1)
    cmd.load("1iep.cif.gz","crystal")
    cmd.load("1iep_receptor.pdbqt","receptor")
    source = "crystal and chain A and polymer.protein and not hydro"
    result["raw_selection"] = cmd.count_atoms(source)
    observed = cmd.get_model(source+" and present").atom
    prepared = cmd.get_model("receptor and not hydro and present").atom
    by_name = {(a.resn,a.resi,a.name):a.coord for a in observed}
    check(len(by_name)==len(prepared)==d["receptor_heavy_atoms"],"Receptor mismatch")
    result["present"] = len(observed)
    result["receptor_max_difference_A"] = max(math.dist(a.coord,by_name[a.resn,a.resi,a.name]) for a in prepared)
    check(result["receptor_max_difference_A"]<=.01,"Receptor frame")
    for trial in d["runs"]:
        name = 'e{effort}-s{seed}.pdbqt'.format(**trial)
        path = report.with_name(name)
        check(digest(path)==raw["outputs"][name],"Pose file changed")
        cmd.load(str(path),"modes")
        check(cmd.count_states("modes")==len(trial["poses"]),"Pose count")
        for p in trial["poses"]:
            cmd.create("candidate","modes and not hydro",p["rank"],1)
            model = cmd.get_model("candidate",1)
            error = matches(model.atom,list(zip(d["atoms"],p["xyz"],strict=True)))
            rows = cmd.get_model("(receptor and not hydro and present) within 4 of candidate").atom
            seen = sorted({a.resn+a.resi for a in rows})
            check(seen==p["contacts"],"Contact discrepancy "+name+" "+str(p["rank"]))
            result["imatinib"].append(dict(trial=name,rank=p["rank"],residues=len(seen),
                                             atoms=len(model.atom),max_difference_A=error))
            if trial==d["runs"][0] and p["rank"]<=2:
                cmd.create("rank"+str(p["rank"]),"candidate",1,1)
            cmd.delete("candidate")
        cmd.delete("modes")
    cmd.hide("everything")
    cmd.create("reference_pose","crystal and chain A and resn STI and present")
    cmd.hide("everything")
    cmd.color("lightblue","receptor")
    cmd.color("hotpink","reference_pose")
    cmd.color("orange","rank1 or rank2")
    cmd.color("blue","(rank1 or rank2 or receptor) and elem N")
    cmd.color("red","(rank1 or rank2 or receptor) and elem O")
    cmd.set("stick_radius",.09,"reference_pose")
    cmd.set("stick_radius",.19,"rank1 or rank2")
    cmd.orient("reference_pose")
    cmd.zoom("reference_pose",6)
    for index in [1,2]:
        name = "rank"+str(index)
        cmd.hide("everything")
        cmd.show("sticks",name+" or reference_pose")
        cmd.show("cartoon","byres (receptor within 8 of reference_pose)")
        cmd.scene("Imatinib_Rank_"+str(index),"store")
    cmd.scene("Beta5","recall",animate=0)
    cmd.deselect()
    cmd.save(str(folder/"Oxiranyl.pse"))
    result["scenes"] = cmd.get_scene_list()
    (folder/"comparison.json").write_text(json.dumps(result,indent=2),encoding="utf-8")
    print(result["tv20s"],len(result["imatinib"]),result["scenes"])


if __name__=="__main__":
    destination=Path(sys.argv[1]).resolve()
    destination.mkdir(exist_ok=False,parents=True)
    run(destination)
