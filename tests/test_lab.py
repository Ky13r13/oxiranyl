import json
from importlib.util import find_spec
from pathlib import Path
import unittest
from unittest.mock import patch

from chemflow import lab
from chemflow.properties import properties_json
from chemflow.intake import inspect


class LibraryTests(unittest.TestCase):
    def test_library_manifest_and_failure_state(self):
        meta = json.loads(lab.library().read("manifest.json"))
        self.assertEqual(meta["structures"], 4970)
        self.assertEqual(meta["counts"]["solubility"], 87944)
        self.assertEqual(meta["counts"]["boiling"], 3992)
        with patch("chemflow.lab.library", side_effect=FileNotFoundError):
            self.assertEqual(lab.lookup("unavailable")["status"],"unavailable")


@unittest.skipUnless(find_spec("rdkit"),"requires separate RDKit environment")
class IdentityTests(unittest.TestCase):
    def test_reference_match_and_units(self):
        path = Path("chemflow/web/Benzoic-acid.mol")
        report = json.loads(properties_json(path,*inspect(path)))
        row, = report["records"]
        self.assertAlmostEqual(row["exact_mass_Da"],122.03678,places=5)
        ref = report["lab_references"][row["lab_key"]]
        self.assertEqual(len(ref["solubility"]),311)
        self.assertEqual(len(set(r["solvent"] for r in ref["solubility"])),33)
        self.assertEqual(ref["boiling"][0]["temperature_C"],249.2)
        self.assertIsNone(ref["boiling"][0]["pressure_kPa"])
        self.assertEqual(len(ref["thermal"]),3)
        self.assertEqual(ref["solubility"][0]["doi"],"10.1021/je100675r")

    def test_no_title_match_and_no_stereo_collapse(self):
        from rdkit import Chem
        path=Path("chemflow/web/Aster-01.mol")
        raw,records=inspect(path)
        records[0]["title"]="Benzoic acid"
        row,=json.loads(properties_json(path,raw,records))["records"]
        self.assertEqual(row["lab_status"],"no_match")
        self.assertIsNone(row["lab_key"])
        def key(s):
            return lab.key_for(Chem.MolFromSmiles(s))
        self.assertNotEqual(key("CCO"),key("COC"))
        self.assertNotEqual(key("C[C@H](F)Cl"),key("C[C@@H](F)Cl"))
        for structure in ("CC(F)Cl","[13CH3]O","C[NH3+]","CO.O","C[CH2]"):
            self.assertIsNone(key(structure))

    def test_duplicates_share_only_one_entry(self):
        path=Path("examples/pair.sdf")
        data=json.loads(properties_json(path,*inspect(path)))
        self.assertEqual(len(data["lab_references"]),1)
        self.assertEqual([r["lab_status"] for r in data["records"]],["matched","matched"])
        self.assertEqual(next(iter(data["lab_references"].values()))["name"],"Methanol")
