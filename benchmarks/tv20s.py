"""Read-only 8P0T archive consistency study. No receptor preparation or docking."""
from collections import defaultdict
from hashlib import sha256
import json
import math
from pathlib import Path
import sys

import gemmi
import numpy as np

from chemflow.studies import HOME, MANIFEST

SOURCE = "8p0t.cif.gz"
EXPECTED = {"L": ("DA", "A2DD57", "β5"), "Z": ("FA", "A2DD57", "β5"),
            "I": ("CA", "A2F2T6", "β2"), "W": ("EA", "A2F2T6", "β2")}


def check(ok, message):
    if not ok:
        raise ValueError(message)


def compare(a, b, ligand_a, ligand_b):
    """Proper rotation using matched subunit alpha carbons only."""
    keys = sorted(a.keys() & b.keys())
    check(len(keys) >= 3 and ligand_a.keys() == ligand_b.keys(), "Incomplete correspondence")
    x, y = (np.array([atoms[k] for k in keys]) for atoms in (a, b))
    p, q = x.mean(axis=0), y.mean(axis=0)
    u, s, vt = np.linalg.svd((x-p).T @ (y-q))
    check(s[1] > 1e-6, "Degenerate frame")
    rotation = u @ np.diag([1., 1., np.sign(np.linalg.det(u @ vt))]) @ vt

    def rmsd(left, right):
        error = (left-p) @ rotation + q - right
        return float(np.sqrt(np.mean(np.sum(error**2, axis=1))))

    lig = [np.array([atoms[k] for k in sorted(ligand_a)]) for atoms in (ligand_a, ligand_b)]
    return dict(matched_ca=len(keys), ca_rmsd=rmsd(x,y), component_rmsd=rmsd(*lig))


def study():
    path = HOME/"public-v1"/SOURCE
    digest = sha256(path.read_bytes()).hexdigest()
    check(digest == MANIFEST[SOURCE]["sha256"], "8P0T input changed")
    b = gemmi.cif.read(str(path)).sole_block()
    check(b.find_value("_entry.id") == "8P0T" and
          list(b.find_values("_pdbx_struct_assembly.oligomeric_count")) == ["28"], "Wrong assembly")
    species = set(map(gemmi.cif.as_string, b.find_values("_entity_src_gen.pdbx_gene_src_scientific_name")))
    check(species == {"Trichomonas vaginalis G3"}, "Unexpected organism")
    ids = dict(map(tuple, b.find("_struct_ref_seq.", ["pdbx_strand_id","pdbx_db_accession"])))
    links = {}
    for kind, a, res, num, x, c, comp, y, distance in b.find("_struct_conn.",
            "conn_type_id ptnr1_label_asym_id ptnr1_label_comp_id ptnr1_label_seq_id ptnr1_label_atom_id ptnr2_label_asym_id ptnr2_label_comp_id ptnr2_label_atom_id pdbx_dist_value".split()):
        if kind != "covale":
            continue
        check(a in EXPECTED and c == EXPECTED[a][0] and ids[a] == EXPECTED[a][1] and
              (res, num, comp) == ("THR","1","X5C") and a not in links, "Unexpected link")
        links[a] = dict(atom=x, ligand=y, length=float(distance))
    check(links.keys() == EXPECTED.keys(), "Missing link")
    residues, ligands, symbols = {}, defaultdict(dict), {}
    for chain, auth, seq, num, code, atom, el, alt, model, x, y, z in b.find("_atom_site.",
            "label_asym_id auth_asym_id label_seq_id auth_seq_id label_comp_id label_atom_id type_symbol label_alt_id pdbx_PDB_model_num Cartn_x Cartn_y Cartn_z".split()):
        if el in ("H","D"):
            continue
        check(alt == "." and model == "1", "Ambiguous coordinates")
        xyz = [float(x),float(y),float(z)]
        if code == "X5C":
            check(auth in EXPECTED and EXPECTED[auth][0] == chain, "Chain namespace mismatch")
            target = ligands[auth]
            check(symbols.setdefault(atom,el) == el, "Element mismatch")
        else:
            check({"AA":"a","BA":"b"}.get(chain,chain) == auth and seq.isdigit(), "Unexpected component")
            r = residues.setdefault((chain,int(seq)),dict(chain=chain, author_chain=auth, code=code, number=int(seq),
                                                          author=int(num), atoms={}))
            target = r["atoms"]
        check(atom not in target and all(map(math.isfinite,xyz)), "Invalid coordinates")
        target[atom] = xyz
    check(len(symbols)==57 and all(ligands[k].keys()==symbols.keys() for k in EXPECTED),
          "Incomplete X5C heavy atoms")
    names = sorted(symbols)
    bonds = [[names.index(x),names.index(y)] for comp,x,y in
             b.find("_chem_comp_bond.",["comp_id","atom_id_1","atom_id_2"])
             if comp=="X5C" and x in symbols and y in symbols]
    check({k for bond in bonds for k in bond}==set(range(len(names))), "Missing X5C connectivity")
    sites, frames = [], {}
    for chain,(component, accession, subunit) in EXPECTED.items():
        ligand = ligands[chain]
        link = links[chain]
        length = math.dist(residues[chain,1]["atoms"][link["atom"]], ligand[link["ligand"]])
        check(abs(length-link["length"])<.003, "Link geometry differs from archive")
        coords = [ligand[k] for k in names]
        frames[chain] = {(i,r["code"]): r["atoms"]["CA"] for (c,i),r in residues.items() if c==chain}
        site = []
        for key,r in sorted(residues.items()):
            atoms = np.array(list(r["atoms"].values()))
            if np.min(np.sum((atoms[:,None]-coords)**2,axis=2))<=16:
                site.append(r)
        sites.append(dict(chain=chain, component=component, accession=accession, subunit=subunit,
                          link=link, xyz=coords, residues=site))
    pairs = [dict(chains=[a,b], **compare(frames[a],frames[b],ligands[a],ligands[b]))
             for a,b in (("L","Z"),("I","W"))]
    return dict(entry="8P0T", species=next(iter(species)), sha256=digest, sites=sites, pairs=pairs,
                names=names, atoms=[symbols[k] for k in names], bonds=bonds,
                resolution=float(b.find_value("_em_3d_reconstruction.resolution")),
                revision=list(b.find_values("_pdbx_audit_revision_history.revision_date"))[-1],
                source=MANIFEST[SOURCE]["url"], gemmi=gemmi.__version__, numpy=np.__version__,
                python=sys.version.split()[0], method="Deposited-copy agreement only. No docking.")


if __name__ == "__main__":
    report = study()
    with Path(sys.argv[1]).open("x",encoding="utf-8") as f:
        json.dump(report,f,allow_nan=False,sort_keys=True,separators=(",",":"))
    print(report["pairs"], [len(s["residues"]) for s in report["sites"]])
