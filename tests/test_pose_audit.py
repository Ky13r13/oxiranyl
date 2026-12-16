"""Independent arithmetic cross-check of the saved public display, without a docking engine.

The compact graph cannot establish chemical identity. Use equality of element, edge
parameters and topology to enumerate candidate permutations on this fixture only.
"""
from itertools import permutations, product
import json
import math
from pathlib import Path
import unittest


def maps(atoms,bonds):
    adjacency=[{} for _ in atoms]
    for i,j,k,r in bonds:
        adjacency[i][j]=adjacency[j][i]=(k,r)
    colors=atoms
    while True:
        signatures=[(c,tuple(sorted((edge,colors[j]) for j,edge in adjacency[i].items())))
                    for i,c in enumerate(colors)]
        palette={s:n for n,s in enumerate(dict.fromkeys(signatures))}
        refined=[palette[s] for s in signatures]
        if len(palette)==len(set(colors)):
            break
        colors=refined
    groups=[[n for n,c in enumerate(refined) if c==color] for color in palette.values()]
    if math.prod(math.factorial(len(g)) for g in groups)>100000:
        raise ValueError("Unexpected ambiguity in the bundled model")
    for order in product(*(permutations(g) for g in groups)):
        p=dict(zip(sum(groups,[]),sum(order,()),strict=True))
        if all(adjacency[p[i]].get(p[j])==(k,r) for i,j,k,r in bonds):
            yield tuple(p[i] for i in range(len(atoms)))


def deviation(points,reference,orders):
    if len(points)!=len(reference):
        raise ValueError("Incomplete model")
    return min(math.sqrt(math.fsum(math.dist(v,reference[j])**2 for v,j in
                                  zip(points,order,strict=True))/len(points)) for order in orders)


def contacts(receptor,points):
    result=set()
    close=0
    for chain,residue,symbols,*coords in receptor:
        if chain!="A" or len(coords)!=3*len(symbols):
            raise ValueError("Unexpected receptor layout")
        for x,y,z in zip(*[iter(coords)]*3,strict=True):
            pos=(x/1000,y/1000,z/1000)
            for point in points:
                distance=math.dist(point,pos)
                if distance<=4:
                    result.add(residue)
                if distance<2:
                    close+=1
    return result,close


class PoseAudit(unittest.TestCase):
    def test_saved_pose_geometry(self):
        root=Path(__file__).resolve().parents[1]/"native"/"data"
        data=json.loads((root/"docking.json").read_text())["results"]
        receptor=json.loads((root/"abl.json").read_text())["rows"]
        reference=data["reference"]
        orders=list(maps(data["atoms"],data["bonds"]))
        self.assertGreater(len(orders),1)
        self.assertEqual(len(reference),37)
        self.assertEqual(deviation(reference,reference,orders),0)
        with self.assertRaises(ValueError):
            deviation(reference[:-1],reference,orders)
        shifted=[[x+6,y,z] for x,y,z in reference]
        self.assertAlmostEqual(deviation(shifted,reference,orders),6,places=9)
        expected,_=contacts(receptor,reference)
        numbers=lambda names:{int(name[3:]) for name in names}
        self.assertEqual(expected,numbers(data["reference_contacts"]))
        self.assertEqual(len(data["runs"]),6)
        self.assertEqual(sum(len(run["poses"]) for run in data["runs"]),26)
        for run in data["runs"]:
            for pose in run["poses"]:
                with self.subTest(seed=run["seed"],rank=pose["rank"]):
                    points=pose["xyz"]
                    rmsd=deviation(points,reference,orders)
                    seen,close=contacts(receptor,points)
                    recall=len(expected&seen)/len(expected)
                    self.assertAlmostEqual(rmsd,pose["rmsd"],delta=1e-8)
                    self.assertEqual(seen,numbers(pose["contacts"]))
                    self.assertEqual(close,pose["close_pairs"])
                    self.assertEqual(recall,pose["recall"])
                    self.assertEqual(rmsd<=2 and recall>=0.70,pose["recovered"])
