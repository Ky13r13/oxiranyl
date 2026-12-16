"""Copy deposited display geometry only from the two pinned local mmCIFs."""
import json
from pathlib import Path
import sys

import gemmi

from chemflow.studies import HOME, MANIFEST, digest


def extract(entry):
    source = HOME/"public-v1"/(entry+".cif.gz")
    sha = digest(source)
    if sha != MANIFEST[source.name]["sha256"]:
        raise ValueError("Unexpected structure revision")
    block = gemmi.cif.read(str(source)).sole_block()
    ids = "label" if entry == "8p0t" else "auth"
    ranges = []
    for table, kind in [("_struct_conf.", "H"), ("_struct_sheet_range.", "E")]:
        columns = [f"{side}_{ids}_{key}" for side in ("beg","end") for key in ("asym_id","seq_id")]
        for chain, start, other, end in block.find(table, columns):
            if chain != other or int(start) > int(end):
                raise ValueError("Unexpected secondary structure range")
            if entry == "8p0t" or chain == "A":
                ranges.append([chain,int(start),int(end),kind])
    result = dict(sha256=sha,ranges=ranges)
    if entry == "8p0t":
        rows = []
        for chain in gemmi.make_structure_from_block(block)[0]:
            for res in chain:
                if res.het_flag != "A":
                    continue
                names = [a.name for a in res]
                if len(names) != len(set(names)) or any(a.altloc != "\0" for a in res):
                    raise ValueError("Ambiguous atom")
                # Integer milliangstroms. Keep N, CA, C and O first for cartoon frames.
                ordered = sorted(res,key=lambda a:{"N":0,"CA":1,"C":2,"O":3}.get(a.name,4))
                if [a.name for a in ordered[:4]] != ["N","CA","C","O"]:
                    raise ValueError("Incomplete backbone")
                rows.append([res.subchain,res.label_seq,"".join(a.element.name for a in ordered),
                             *[round(x*1000) for a in ordered for x in a.pos.tolist()]])
        result["rows"] = rows
    return result


if __name__ == "__main__":
    with Path(sys.argv[1]).open("x",encoding="utf8") as out:
        json.dump({k:extract(k) for k in ("8p0t","1iep")}, out, separators=(",",":"))
