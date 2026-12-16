"""1IEP noncovalent positive control and public structural inventory. No receptor preparation."""
from collections import defaultdict
import gzip
import json
import math
from pathlib import Path
import subprocess
import xml.etree.ElementTree as ET

import gemmi
import numpy as np
from rdkit import Chem
from rdkit.Chem import AllChem

SETTINGS = (8, 32)
SEEDS = (17, 29, 43)


def require(condition, message):
    if not condition:
        raise ValueError(message)


def negative(check, *args):
    try:
        check(*args)
    except ValueError:
        return "rejected"
    raise ValueError("Negative control unexpectedly passed")


def structural_audit(public):
    entries = {}
    for code, size in (("9sdr",34), ("5le5",28), ("8p0t",28)):
        block = gemmi.cif.read(str(public / (code+".cif.gz"))).sole_block()
        require(block.find_value("_entry.id") == code.upper(), "Wrong entry")
        require(int(block.find_values("_pdbx_struct_assembly.oligomeric_count")[0]) == size,
                "Assembly count changed")
        entities = {r[0]: (r[1], gemmi.cif.as_string(r[2])) for r in
                    block.find("_entity.", ["id","type","pdbx_description"])}
        chains = {r[0]:r[1] for r in block.find("_struct_asym.", ["id","entity_id"])}
        links = defaultdict(list)
        for row in block.find("_struct_conn.", ["conn_type_id","ptnr1_label_asym_id",
                "ptnr1_label_comp_id","ptnr1_label_atom_id","ptnr2_label_asym_id",
                "ptnr2_label_comp_id","ptnr2_label_atom_id"]):
            kind, a, first, x, b, second, y = row
            if kind == "covale" and first == "THR" and a != b:
                links[a+"–"+b].append(x+"–"+y)
        entry = dict(assembly_count=size, threonine_links=dict(links),
                     nonpolymer_entities=[desc for kind,desc in entities.values() if kind=="non-polymer"])
        if code == "9sdr":
            bound = {c for c,e in chains.items() if "Carmaphycin" in entities[e][1]}
            polymer = {c for c,e in chains.items() if entities[e][0]=="polymer"}
            beta5 = {c for c,e in chains.items() if entities[e][1]=="Proteasome subunit beta type-5"}
            require(len(bound)==6 and bound <= polymer and len(polymer-bound)==28, "Bound polymer count")
            require(beta5 == {"BA","N"}, "PSMB5 annotation mismatch")
            expected = {"N–EA", "BA–HA"}
            actual = {pair for pair in links if pair.split("–")[0] in beta5}
            require(actual == expected and all(set(links[p])=={"N–C23","OG1–C"} for p in actual),
                    "Inspect deposited linkage mismatch")
            def validate(selection, pairs):
                require(selection == polymer-bound and pairs == actual, "Component mismatch")
            validate(polymer-bound, expected)
            with gzip.open(public/"9sdr_validation.xml.gz") as stream:
                validation = ET.parse(stream).getroot()
            require(validation.find("Entry").get("pdbid").lower() == code, "Wrong validation entry")
            entry.update(bound_asym_ids=sorted(bound), beta5_label_pairs=sorted(actual),
                         retained_polymer_control=negative(validate,polymer,expected),
                         mismatch_control=negative(validate,polymer-bound,{"N–HA","BA–EA"}),
                         validation_file="Entry ID matched. Map and local density review pending.")
        entries[code.upper()] = entry
    return entries


def coords(line):
    return [float(line[i:i+8]) for i in (30,38,46)]


def reference(public):
    structure = gemmi.read_structure(str(public/"1iep.cif.gz"))[0]
    expected = {(r.seqid.num, r.name, atom.name):list(atom.pos)
                for chain in structure if chain.name=="A"
                for r in chain if r.het_flag=="A" for atom in r if not atom.is_hydrogen()}
    deposited = [(atom.element.name,list(atom.pos)) for chain in structure if chain.name=="A"
                 for r in chain if r.name=="STI" and r.seqid.num==201 for atom in r]
    lines = (public/"1iep_receptor.pdbqt").read_text().splitlines()
    rec = {}
    for line in lines:
        if not line.startswith(("ATOM  ","HETATM")):
            continue
        require(line.startswith("ATOM  ") and line[21]=="A", "Unexpected chain or component")
        if line.split()[-1] in ("H","HD","HS"):
            continue
        key = (int(line[22:26]),line[17:20],line[12:16].strip())
        require(key not in rec,"Duplicate receptor atom")
        rec[key] = coords(line)

    def validate(candidate):
        require(len(expected)==2229 and candidate.keys()==expected.keys(),"Receptor composition")
        error = max(math.dist(candidate[k], v) for k,v in expected.items())
        require(error <= .01,"Receptor coordinate shift")
    validate(rec)
    controls = dict(retained=negative(validate,{**rec,(201,"STI","C"):[0,0,0]}),
                    shifted=negative(validate,{k:np.add(v,[1,0,0]) for k,v in rec.items()}))

    text = (public/"1iep_ligand.pdbqt").read_text()
    smi = text.splitlines()[0].removeprefix("REMARK SMILES ")
    mol = Chem.MolFromSmiles(smi)
    sdf = Chem.MolFromMolFile(str(public/"1iep_ligand.sdf"))
    require(sdf and Chem.MolToSmiles(sdf)==Chem.MolToSmiles(mol),"Ligand identity mismatch")
    mapping = {}
    for line in text.splitlines():
        if line.startswith("REMARK SMILES IDX"):
            nums = [int(n) for n in line.split()[3:]]
            mapping.update(zip(nums[::2], nums[1::2], strict=True))
    serials = [mapping[i+1] for i in range(mol.GetNumAtoms())]
    require(len(set(serials))==len(deposited)==37,"Non-bijective heavy-atom map")
    xyz = positions(text,serials)
    pairs = [(a.GetSymbol(),v) for a,v in zip(mol.GetAtoms(),xyz)]
    for el,pt in pairs:
        matches = [(e,x) for e,x in deposited if e==el and math.dist(pt,x)<=.01]
        require(len(matches)==1, "STI coordinates or elements differ")
        deposited.remove(matches[0])
    sym = np.asarray(mol.GetSubstructMatches(mol,uniquify=False,useChirality=True))
    require(any(np.max(np.linalg.norm(xyz-sdf.GetConformer().GetPositions()[list(match)],axis=1))<.01
                for match in sdf.GetSubstructMatches(mol,uniquify=False,useChirality=True)),
            "SDF atom mapping differs from PDBQT")
    return rec, mol, xyz, serials, sym, controls


def positions(text, serials):
    rows = [line for line in text.splitlines() if line.startswith("ATOM")]
    data = {int(line[6:11]):coords(line) for line in rows if line.split()[-1] not in ("H","HD","HS")}
    require(set(data)==set(serials), "Missing pose atom")
    return np.array([data[i] for i in serials])


def stretch(k, delta):
    # RDKit ForceField/MMFF/BondStretch.cpp, kcal/mol, distances in angstroms.
    return 0.5*143.9325*k*delta**2*(1-2*delta+7/3*delta**2)


def bond_parameters(mol, xyz):
    conf = Chem.Conformer(mol.GetNumAtoms())
    for i,point in enumerate(xyz):
        conf.SetAtomPosition(i,point)
    mol.AddConformer(conf)
    full = Chem.AddHs(mol,addCoords=True)
    props = AllChem.MMFFGetMoleculeProperties(full,mmffVariant="MMFF94")
    require(props is not None,"Missing MMFF94 parameters")
    for term in ("Angle","StretchBend","Oop","Torsion","VdW","Ele"):
        getattr(props,"SetMMFF"+term+"Term")(False)
    bonds, total = [], 0.
    points = full.GetConformer().GetPositions()
    for bond in full.GetBonds():
        a,b = bond.GetBeginAtomIdx(),bond.GetEndAtomIdx()
        _,k,r0 = props.GetMMFFBondStretchParams(full,a,b)
        total += stretch(k,math.dist(points[a],points[b])-r0)
        if max(a,b) < mol.GetNumAtoms():
            bonds.append([a,b,k,r0])
    ff = AllChem.MMFFGetMoleculeForceField(full,props)
    require(abs(total-ff.CalcEnergy())<1e-6, "Stretch sum disagrees with RDKit")
    return bonds


def contacts(rec, points):
    d = np.linalg.norm(np.array(list(rec.values()))[:,None]-points,axis=2)
    residues = {name+str(num) for (num,name,_),row in zip(rec,d) if row.min()<=4}
    return residues, int((d<2).sum())


def parse_trial(out, reference_data, effort, seed):
    rec,_,xyz,serials,sym,_ = reference_data
    native,_ = contacts(rec, xyz)
    file = out/f"e{effort}-s{seed}.pdbqt"
    poses = []
    for model in file.read_text().split("ENDMDL"):
        if not model.strip():
            continue
        points = positions(model,serials)
        rmsd = float(np.sqrt(np.square(points[None]-xyz[sym]).sum(axis=2).mean(axis=1).min()))
        seen, close = contacts(rec, points)
        recall = len(seen & native)/len(native)
        def value(prefix):
            return float(model.split("REMARK "+prefix+":")[1].split()[0])
        poses.append(dict(rank=len(poses)+1, score=value("VINA RESULT"), rmsd=rmsd,
                          inter=value("INTER"), intra=value("INTRA"), unbound=value("UNBOUND"),
                          recall=recall, close_pairs=close, contacts=sorted(seen),
                          recovered=rmsd<=2 and recall>=.70, xyz=points.tolist()))
    require(poses,"No docking modes")
    return dict(effort=effort,seed=seed,poses=poses,
                     best_rmsd=min(p["rmsd"] for p in poses))


def assemble(reference_data, runs):
    rec,mol,xyz,_,sym,controls = reference_data
    # Reference contacts are independent of the ranked poses.
    native,_ = contacts(rec, xyz)
    return dict(runs=runs, reference=xyz.tolist(), atoms=[a.GetSymbol() for a in mol.GetAtoms()],
                bonds=bond_parameters(mol, xyz), reference_contacts=sorted(native),
                symmetries=len(sym), receptor_heavy_atoms=len(rec), controls=controls,
                probes=["C_H","C_P","N_A","N_D","O_A"], grid_center=[15.19,53.903,16.917],
                spacing=.375, grid_size=55, limitation="One public redocking control. "
                "Scores are model estimates. Covalent chemistry, affinity and selectivity unassessed.")


def run(public, out):
    audit = structural_audit(public)
    ref = reference(public)
    runs = []
    for effort in SETTINGS:
        for seed in SEEDS:
            name = f"e{effort}-s{seed}"
            args = [public/"vina.exe", "--receptor", public/"1iep_receptor.pdbqt",
                    "--ligand",public/"1iep_ligand.pdbqt","--config",public/"1iep_receptor.box.txt",
                    "--cpu","4","--exhaustiveness",str(effort),"--seed",str(seed),
                    "--num_modes","9","--energy_range","3","--force_even_voxels","--out",name+".pdbqt"]
            if effort==8 and seed==17:
                args += ["--write_maps","pocket"]
            print(subprocess.list2cmdline(args), flush=True)
            with (out/(name+".log")).open("xb") as log:
                result = subprocess.run(args,cwd=out,stdout=log,stderr=subprocess.STDOUT,timeout=1200)
            print(name,"exit",result.returncode,flush=True)
            result.check_returncode()
            runs.append(parse_trial(out, ref, effort, seed))
            # Publish only actual completed trials. Readers never see half a pose.
            snapshot = dict(run=out.name, total=len(SETTINGS)*len(SEEDS),
                            reference=ref[2].tolist(), runs=runs)
            temp = out/"trial-preview.tmp"
            temp.write_text(json.dumps(snapshot, allow_nan=False), encoding="utf-8")
            temp.replace(out/"trial-preview.json")
    return dict(audit=audit,**assemble(ref,runs))
