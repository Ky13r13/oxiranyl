"""Evaluate Tv20S leaders without fitting the ligand or modeling the reacted group."""
from scipy.spatial import cKDTree
from .tv_redock import (CIF, VINA, EDITS, CENTER, SEEDS, SIZE, Chem, Path, digest, gemmi,
                        json, meeko, np, platform, rdkit, rdMolDescriptors, sys)

WEB = Path(__file__).resolve().parents[1]/"chemflow"/"web"
MAP = """C61 CD CG2 CB2 CA2 C9 O2 N CA CB CG CD1 NE1 CE2 CZ2 CH2 CZ3 CE3 CD2
         C O N1 CA1 CB1 CG1 C2 N2 C4 C6 C8 C7 C5 C3 C1 O1 N36 C37 C38 C39 C40 C41 C42 C43 C44""".split()


def rmsd(coords, ref):
    if coords.shape != ref.shape or len(ref) not in (43,44):
        raise ValueError("Incomplete scaffold")
    flipped = ref.copy()
    flipped[-5:] = ref[-5:][::-1]
    return min(float(np.sqrt(np.mean(np.sum((coords-x)**2, axis=1)))) for x in (ref, flipped))


def leader(path, m):
    block = path.read_text().split("ENDMDL")[0].splitlines()
    assert block[0].split() == ["MODEL","1"]
    score = float(block[1].split()[3])
    pairs = [int(s) for line in block if line.startswith("REMARK INDEX MAP") for s in line.split()[3:]]
    indices = dict(zip(pairs[1::2], pairs[0::2]))
    assert len(indices) == len(pairs)//2
    xyz = {}
    for line in block:
        if not line.startswith("ATOM"):
            continue
        i = indices[int(line[6:11])]-1
        if line.split()[-1] == "HD":
            assert i >= m.GetNumAtoms()
            continue
        assert i not in xyz
        assert line[12:16].strip()[0] == m.GetAtomWithIdx(i).GetSymbol()
        xyz[i] = [float(line[j:j+8]) for j in (30,38,46)]
    assert set(xyz) == set(range(m.GetNumAtoms()))
    return score, np.array([xyz[i] for i in range(len(xyz))])


def export_parent(folder, out):
    report = evaluate(folder, ["parent"])
    out.mkdir(exist_ok=False)
    (out/"parent.json").write_text(json.dumps(report))
    for run in report["variants"]["parent"]["runs"]:
        mol = Chem.MolFromSmiles(EDITS["parent"])
        conf = Chem.Conformer(mol.GetNumAtoms())
        for i, point in enumerate(run["xyz"]):
            conf.SetAtomPosition(i, point)
        mol.AddConformer(conf)
        Chem.MolToMolFile(mol,str(out/f"seed{run['seed']}.mol"))


def evaluate(folder, variants):
    data = json.loads((WEB/"tv20s.json").read_text(encoding="utf8"))
    assert data["sha256"] == digest(CIF)
    site = next(s for s in data["sites"] if s["chain"]=="L" and s["component"]=="DA")
    ref = np.array([site["xyz"][data["names"].index(name)] for name in MAP])
    stereo_ref = np.vstack([ref,site["xyz"][data["names"].index("C45")]])
    assert len(set(MAP)) == 44
    assert abs(rmsd(ref+[3,0,0],ref)-3)<1e-8
    try:
        rmsd(ref[:-1],ref)
    except ValueError:
        pass
    else:
        raise AssertionError("accepted missing atom")
    edges = {frozenset([data["names"][a],data["names"][b]]) for a,b in data["bonds"]}
    model = gemmi.read_structure(str(CIF))
    lookup = {(ch.name,r.seqid.num):r for ch in model[0] for r in ch if r.het_flag=="A"}
    coords, keys = [], []
    for line in (folder/"protein.pdb").read_text().splitlines():
        key = (line[21], int(line[22:26]))
        keys.append(key)
        coords.append([float(line[j:j+8]) for j in (30,38,46)])
    tree = cKDTree(coords)
    neighbors = set()
    result = {}
    for name in variants:
        m = Chem.MolFromSmiles(EDITS[name])
        elements = [a.GetSymbol() for a in m.GetAtoms()]
        bonds = [[b.GetBeginAtomIdx(),b.GetEndAtomIdx()] for b in m.GetBonds()]
        delta = len(elements)-50
        start = max(0,delta)
        target = ref[max(0,-delta):]
        mapping = dict(enumerate(MAP[max(0,-delta):],start))
        assert all(elements[i] == n[0] for i,n in mapping.items())
        assert {frozenset([mapping[a],mapping[b]]) for a,b in bonds if a in mapping and b in mapping} == {
            e for e in edges if e.issubset(mapping.values())}
        runs = []
        for seed in SEEDS:
            tag = f"{name}-{seed}"
            assert json.loads((folder/(tag+".json")).read_text())["exit"] == 0
            score, xyz = leader(folder/(tag+".pdbqt"), m)
            subset = xyz[start:44+delta]
            # Matched chirality of the three unchanged alpha centers.
            for i in (8,22,36):
                a,b,c = [n.GetIdx() for n in m.GetAtomWithIdx(i+delta).GetNeighbors()]
                def hand(p,j,u,v,w):
                    return np.sign(np.linalg.det(p[[u,v,w]]-p[j]))
                assert hand(xyz,i+delta,a,b,c) == hand(stereo_ref,i,a-delta,b-delta,c-delta) != 0
            for group in tree.query_ball_point(xyz,4.01):
                neighbors.update(keys[j] for j in group)
            clashes = sum(len(g) for g in tree.query_ball_point(xyz,np.nextafter(2.,0.)))
            runs.append(dict(seed=seed,score=score,xyz=xyz.tolist(),clashes=clashes,
                             rmsd=round(rmsd(subset,target),4)))
        runs.sort(key=lambda r:(r["score"],r["seed"]))
        print(name,[(r["seed"],r["score"],r["rmsd"],r["clashes"]) for r in runs])
        result[name] = dict(atoms=elements,bonds=bonds,runs=runs,mapped=len(mapping),
                            smiles=EDITS[name],formula=rdMolDescriptors.CalcMolFormula(m))
    residues = []
    for key in sorted(neighbors):
        r = lookup[key]
        residues.append(dict(chain=r.subchain,author=key[1],number=r.label_seq,code=r.name,
                             atoms={a.name:a.pos.tolist() for a in r}))
    backbone = []
    for chain in model[0]:
        for r in chain:
            if r.het_flag=="A" and r.find_atom("CA","*"):
                backbone.append([r.subchain,r.label_seq,r.find_atom("CA","*").pos.tolist()])
    return dict(backbone=backbone,entry="8P0T",chain="L",reference="DA",sha256=data["sha256"],residues=residues,
                variants=result,scaffold=MAP,box=dict(center=CENTER,size=SIZE),
                protocol="Rigid noncovalent Vina 1.2.7, catalytic Thr omitted, known site. Scores in kcal/mol, distances in angstroms.",
                versions=dict(python=platform.python_version(),rdkit=rdkit.__version__,meeko=meeko.__version__,
                              gemmi=gemmi.__version__,numpy=np.__version__))


if __name__=="__main__":
    if not __debug__:
        raise RuntimeError("Checks must be enabled")
    folder = Path(sys.argv[1])
    report = evaluate(folder, EDITS)
    report["hashes"] = {f.name:digest(f) for f in [VINA,Path(__file__),Path(__file__).with_name("tv_redock.py"),
                       Path(__file__).with_name("tv-protocol.md"),*sorted(folder.iterdir())] if f.is_file()}
    with Path(sys.argv[2]).open("x",encoding="utf8") as stream:
        json.dump(report,stream,sort_keys=True,separators=(",",":"))
