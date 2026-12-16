"""Synthetic import checks. No input structures leave the machine."""
import base64
import json
import re
from importlib.util import find_spec
from pathlib import Path
import unittest

from chemflow.scheme import ratios, scheme_json


class BalanceTests(unittest.TestCase):
    def test_nonunit_ambiguous_and_incomplete(self):
        self.assertEqual(ratios([{1: 2}, {8: 2}, {1: -2, 8: -1}]), [1, .5, 1])
        self.assertIsNone(ratios([{6: 1}, {6: 1}, {6: -2}]))
        self.assertIsNone(ratios([{6: 1}, {8: -1}]))
        self.assertIsNone(ratios([{6: 1}, {6: 2}]))


@unittest.skipUnless(find_spec("rdkit"), "requires separate RDKit environment")
class ImportTests(unittest.TestCase):
    drawing = """<CDXML BondLength="14.4"><page id="1">
      <fragment id="2"><n id="3" p="0 0"/><n id="4" p="12 0" Element="8"/>
        <b id="5" B="3" E="4"/></fragment>
      <fragment id="6"><n id="7" p="30 0" Element="8"/><n id="8" p="42 0"/>
        <b id="9" B="7" E="8"/></fragment>
      <scheme id="10"><step id="11" ReactionStepReactants="2" ReactionStepProducts="6"/>
      <step id="12" ReactionStepReactants="6" ReactionStepProducts="2"/></scheme>
      </page></CDXML>"""

    def test_step_roles_and_unassigned_drawing(self):
        data = json.loads(scheme_json(self.drawing.encode(), ".cdxml"))
        self.assertEqual(len(data["steps"]), 2)
        for step in data["steps"]:
            self.assertEqual([r["role"] for r in step["rows"]], ["reactant", "product"])
            self.assertTrue(step["balanced"])
            self.assertTrue(all(r["formula"] == "CH4O" for r in step["rows"]))
        plain = self.drawing.split("<scheme")[0]+"</page></CDXML>"
        rows = json.loads(scheme_json(plain.encode(), ".cdxml"))["steps"][0]["rows"]
        self.assertEqual(len(rows), 2)
        self.assertTrue(all(r["role"] == "unassigned" and r["equiv"] is None for r in rows))

    def test_reaction_smiles_and_agents(self):
        data = json.loads(scheme_json(b"CC(=O)O.CCO>CC>CC(=O)OCC.O", ".rsmi"))
        step, = data["steps"]
        self.assertEqual([r["equiv"] for r in step["rows"]], [1, 1, None, 1, 1])
        self.assertEqual(step["rows"][2]["role"], "agent")
        self.assertAlmostEqual(step["rows"][3]["mw"], 88.106)
        svg = base64.b64decode(step["rows"][0]["svg"]).decode()
        self.assertIn("Arial,Helvetica", svg)
        self.assertNotIn("#FF0000", svg)
        self.assertIn("pt' height=", svg)
        incomplete = json.loads(scheme_json(b"CCO>>CC=O", ".smi"))["steps"][0]
        self.assertFalse(incomplete["balanced"])
        self.assertTrue(all(r["equiv"] is None for r in incomplete["rows"]))

    def test_vector_mean_length_and_line_width(self):
        for smiles in (b"CC", b"CCCCCC", b"c1ccccc1"):
            row = json.loads(scheme_json(smiles, ".smi"))["steps"][0]["rows"][0]
            svg = base64.b64decode(row["svg"]).decode()
            units = float(re.search(r"viewBox='0 0 ([0-9.]+)", svg)[1])
            scale = row["width"]/units
            stroke = float(re.search(r"stroke-width:([0-9.]+)px", svg)[1])
            self.assertAlmostEqual(stroke*scale, .6, places=3)
            x, y, u, v = map(float, re.search(r"M ([0-9.]+),([0-9.]+) L ([0-9.]+),([0-9.]+)", svg).groups())
            self.assertAlmostEqual(((x-u)**2+(y-v)**2)**.5*scale, 14.4, delta=.15)

    def test_rxn_sdf_and_mol(self):
        from rdkit.Chem import rdChemReactions as rx
        reaction = rx.ReactionFromSmarts("CCO>O>CCO", useSmiles=True)
        raw = rx.ReactionToRxnBlock(reaction, True).encode()
        rows = json.loads(scheme_json(raw, ".rxn"))["steps"][0]["rows"]
        self.assertEqual([r["role"] for r in rows], ["reactant", "product", "agent"])
        with self.assertRaises(ValueError):
            scheme_json(raw+raw, ".rxn")
        for filename, size in [("pair.sdf", 2), ("synthetic.mol", 1)]:
            path = Path("examples", filename)
            group = json.loads(scheme_json(path.read_bytes(), path.suffix))["steps"][0]
            self.assertEqual(len(group["rows"]), size)
            self.assertFalse(group["balanced"])

    def test_reject_ambiguous_or_broken_inputs(self):
        bad = self.drawing.replace('Reactants="2"', 'Reactants="77"').encode()
        for raw, suffix in [(bad, ".cdxml"), (b"<!DOCTYPE CDXML [<!ENTITY x 'a'>]><CDXML/>", ".cdxml"),
                            (b"C>>", ".smi"), (b"CC.*", ".smi"), (b"[Na+].[Cl-]", ".smi"),
                            (b"CC extra", ".smi"), (b"CC", ".cdx"), (b"CC..C", ".smi")]:
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                scheme_json(raw, suffix)
