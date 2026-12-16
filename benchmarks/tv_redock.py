"""Offline public Tv20S beta5 exploratory redocking. No external molecule input."""
from pathlib import Path
import json
import subprocess
import sys
import platform

import gemmi
import meeko
import numpy as np
import rdkit
from rdkit import Chem
from rdkit.Chem import AllChem, rdMolDescriptors
from chemflow.studies import HOME, MANIFEST, digest

RAW = HOME / "public-v1"
CIF = RAW / "8p0t.cif.gz"
VINA = RAW / "vina.exe"
# PubChem CID 135382622, isomeric SMILES, accessed 2026-12-15.
PARENT = "CCCCCC(=O)N[C@@H](CC1=CNC2=CC=CC=C21)C(=O)N[C@@H](CC3=CNC4=CC=CC=C43)C(=O)N[C@@H](CC5=CC=CC=C5)C(=O)[C@]6(CO6)C"
CENTER = [134.782, 167.762, 171.667]
SIZE = [20, 20, 24]
SEEDS = [17001, 17002, 17003]
CHAINS = set("EKLMNWXY")
EDITS = {"parent": PARENT, "minusC": PARENT[1:], "plusC": "C"+PARENT, "plusF": "F"+PARENT,
         "plusO": "O"+PARENT}


def receptor(out):
    model = gemmi.read_structure(str(CIF))
    keep = set()
    coords = {}
    for chain in model[0]:
        for res in chain:
            if res.het_flag != "A":
                assert res.name == "X5C"
                continue
            if chain.name == "N" and res.seqid.num == 103:
                assert res.name == "LYS" and len(res) == 5
                assert all(np.linalg.norm(np.maximum(abs(np.array(a.pos.tolist())-CENTER)-np.array(SIZE)/2, 0)) > 13 for a in res)
                continue
            for atom in res:
                xyz = atom.pos.tolist()
                if np.linalg.norm(np.maximum(abs(np.array(xyz)-CENTER)-np.array(SIZE)/2, 0)) <= 8:
                    keep.add(chain.name)
                if chain.name in CHAINS:
                    assert atom.altloc == "\0" and atom.occ > 0
                    key = (chain.name, res.seqid.num, res.name, atom.name)
                    assert key not in coords
                    coords[key] = xyz
    assert keep == CHAINS, keep
    assert ("L", 2, "THR", "N") in coords and not any(k[:2] == ("L", 1) for k in coords)
    pdb = "\n".join(line for line in model.make_pdb_string().splitlines()
                    if line.startswith("ATOM  ") and line[21] in keep and line[21:26] != 'N 103') + "\n"
    (out / "protein.pdb").write_text(pdb)
    prep = meeko.MoleculePreparation()
    templates = meeko.ResidueChemTemplates.create_from_defaults()
    blunt = [('N:102', 2), ('N:104', 0)]
    for chain in model[0]:
        if chain.name not in keep:
            continue
        residues = [r for r in chain if r.het_flag == "A"]
        for i, res in enumerate(residues):
            num = res.seqid.num
            if (i == 0 or residues[i-1].seqid.num != num-1) and num > 1 and chain.name not in ("L", "W"):
                assert res[0].name == "N"
                blunt.append((f"{chain.name}:{num}", 0))
            if (i+1 == len(residues) or residues[i+1].seqid.num != num+1) and "OXT" not in [a.name for a in res]:
                assert res[2].name == "C"
                blunt.append((f"{chain.name}:{num}", 2))
    print("blunt", blunt, flush=True)
    polymer = meeko.Polymer.from_pdb_string(pdb, templates, prep, blunt_ends=blunt, set_template={"L:2":"NTHR", "W:2":"NTHR"})
    rigid, flex = meeko.PDBQTWriterLegacy.write_from_polymer(polymer)
    assert not flex
    (out / "protein.pdbqt").write_text(rigid)
    for line in rigid.splitlines():
        if not line.startswith(("ATOM", "HETATM")) or line.split()[-1] in ("HD", "H"):
            continue
        k = (line[21], int(line[22:26]), line[17:20].strip(), line[12:16].strip())
        xyz = [float(line[j:j+8]) for j in (30,38,46)]
        if k[:2] in {("K",191), ("X",206), ("M",224), ("Y",191)} and k[-1] in ("O","OXT"):
            k = (*k[:3], "O" if k[-1]=="OXT" else "OXT")
        assert np.allclose(coords.pop(k), xyz, atol=.0001, rtol=0), k
    assert not coords, list(coords)[:5]


def ligand(out, name):
    m = Chem.MolFromSmiles(EDITS[name])
    if name == "parent":
        assert Chem.MolToInchiKey(m) == "ULJSFOJNRMFBRM-BHRDRLSISA-N"
    assert [t for _, t in Chem.FindMolChiralCenters(m, includeUnassigned=True)] == list("SSSR")
    m = Chem.AddHs(m)
    params = AllChem.ETKDGv3()
    params.randomSeed = 1700
    assert AllChem.EmbedMolecule(m, params) == 0
    assert AllChem.MMFFOptimizeMolecule(m, maxIters=3000) == 0
    Chem.MolToMolFile(m, str(out / f"{name}.mol"))
    assert Chem.MolToInchiKey(Chem.MolFromMolFile(str(out / f"{name}.mol"))) == Chem.MolToInchiKey(m)
    setup, = meeko.MoleculePreparation().prepare(m)
    text, ok, msg = meeko.PDBQTWriterLegacy.write_string(setup, add_index_map=True)
    assert ok, msg
    (out / f"{name}.pdbqt").write_text(text)


def search(out, job):
    name, seed = job
    tag = f"{name}-{seed}"
    args = [str(VINA), "--receptor", "protein.pdbqt", "--ligand", name+".pdbqt",
            "--cpu", "4", "--seed", str(seed), "--exhaustiveness", "8", "--num_modes", "10",
            "--out", tag+".pdbqt"]
    for i, axis in enumerate("xyz"):
        args.extend(["--center_"+axis, str(CENTER[i]), "--size_"+axis, str(SIZE[i])])
    result = subprocess.run(args, cwd=out, capture_output=True, timeout=1800)
    (out / (tag+".log")).write_bytes(result.stdout)
    (out / (tag+".err")).write_bytes(result.stderr)
    (out / (tag+".json")).write_text(json.dumps({"args": ["vina.exe", *args[1:]], "exit":result.returncode}))
    print(tag, result.returncode, flush=True)
    result.check_returncode()


def main(out):
    if not __debug__:
        raise RuntimeError("Checks must be enabled")
    for file in (CIF, VINA):
        assert digest(file) == MANIFEST[file.name]["sha256"]
    out.mkdir(exist_ok=False)
    receptor(out)
    for name in EDITS:
        ligand(out, name)
    print("Ready", flush=True)
    from concurrent.futures import ThreadPoolExecutor
    with ThreadPoolExecutor(max_workers=2) as pool:
        list(pool.map(lambda job: search(out, job), [(n,s) for n in EDITS for s in SEEDS]))


if __name__ == "__main__":
    main(Path(sys.argv[1]).resolve())
