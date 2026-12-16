# Oxiranyl scientific integrity review • 15 December 2026

**Developer verdict.** The evidence supports inspecting the deposited Tv20S model and reproducing one favorable noncovalent redocking control. CP-17 pose prediction, covalent chemistry, drug affinity and clinical exposure remain unvalidated. Independent Glass review remains pending.

This record covers the initial coordinate inspection. The [subsequent Tv20S β5 pilot](tv-redocking.md) added a noncovalent prediction and failed its pose recovery criterion.

## CP-17 scope and literature

The selected system is *Trichomonas vaginalis* 20S only. [PDB 8P0T](https://www.rcsb.org/structure/8P0T) reports 2.65 Å global resolution. [Silhan et al.](https://doi.org/10.1038/s41467-024-53022-w) describe the cryo-EM complex and occupancy of β2 and β5. The paper's rounded overview of the structures is distinct from the archive's entry-specific resolution. The [subunit assignment study](https://pmc.ncbi.nlm.nih.gov/articles/PMC11590128/) supports β2 as A2F2T6 and β5 as A2DD57. Resolution describes the map globally. The precision printed for coordinate comparisons does not imply equivalent experimental accuracy.

[Miyamoto et al.](https://journals.asm.org/doi/full/10.1128/aac.00893-25) describe qualitative CP-17 redocking in the molecular modeling methods. Their noncovalent AutoDock-GPU study used a modified receptor and visually chose among ten poses using knowledge of the experimental site. The cited passage gives no numerical CP-17 RMSD target. Figure 7 depicts another inhibitor. Agreement with a visually selected example would not independently test blind ranking. The journal version was accessible when the PMC page presented a browser check.

Oxiranyl reads the deposited X5C coordinates. This component represents a bound state. Its atom correspondence to the unreacted inhibitor has not been signed off. No standalone predicted CP-17 pose, pre-reaction to product atom map or equivalent chemical model was available for validation. No CP-17 docking, receptor editing or potency prediction was performed. A separate human archive had been downloaded and checked for metadata before the scope changed. It was excluded from all CP-17 study calculations, views and PyMOL sessions.

## Observations and independent software checks

The software checked the organism, assembly count, file digest, subunit accessions, component IDs, deposited covalent links and heavy-atom completeness. X5C copies were compared by matching atom names after a proper rigid rotation and translation fitted to common protein Cα atoms. No ligand coordinates contributed to that fit. The study uses deposited label IDs and a 4 Å cutoff inclusive of the linked residue.

| Subunit | Protein / component pairs | Matched Cα | Cα RMSD (Å) | X5C copy RMSD (Å) | Neighbors per copy |
|---|---|---:|---:|---:|---:|
| β5 | L / DA and Z / FA | 202 | 0.00066 | 0.00055 | 29 |
| β2 | I / CA and W / EA | 229 | 0.00066 | 0.00088 | 31 |

These are near-identical related copies in one coordinate model. They provide a stringent bookkeeping check and no additional independent binding evidence. The comparison covers the 57 deposited heavy atoms of X5C in each copy. PyMOL read the original mmCIF independently of Gemmi. Its spatial selections matched each complete residue set. The largest coordinate difference was below 0.000013 Å, compatible with numeric representation.

The 1IEP rerun used the [predefined protocol](../benchmarks/protocol-v1.md). All six top poses recovered the same 21 reference residues, had zero heavy-atom pairs below 2 Å and ranged from 0.297 to 0.371 Å RMSD. The results object was identical to run `20261215T211157631400Z`. PyMOL independently read all 26 Vina PDBQT poses and matched every residue set and all 37 heavy-atom positions per pose by element and position. Maximum coordinate disagreement was below 0.000003 Å. A broad PyMOL selection counted 2,248 protein heavy atoms in deposited chain A. Requiring present coordinates returned 2,229. Their atom names, residue keys and coordinates agreed with the prepared receptor. This checks position sets, not atom stereochemistry or bond orders.

## Claim limits and priorities

| Claim | Assessment | Remaining evidence or action |
|---|---|---|
| The two viewers reproduce the same local geometry | Supported for the tested systems and tolerance | Check local map support and uncertain atoms before assigning interactions. Display sticks can be inferred. |
| CP-17 docking is validated | Unassessed, release blocker | Requires independent chemical identity, product and map review and a held-out prediction with prespecified comparison criteria. The reported qualitative match is not a numeric benchmark. |
| Six searches demonstrate convergence to a global optimum | Unsupported | The first top pose already had the lowest score. A known site, bound starting geometry, fixed protein, paired seeds and truncated return window limit the inference. Report reproducibility and variability only. |
| Energy coloring measures binding affinity | Unsupported | Vina probe values and MMFF94 stretch penalties answer different questions. The overlay opacity and cutoff are display choices. No kinetic or experimental affinity test was performed. |
| BBB scores generalize to CP-17 | Unassessed, release blocker | The [saved pilot](../benchmarks/results.md) has 10 positive peptide-like examples, below the frozen minimum, and uncertain training overlap. No CP-17 BBB result was generated. |

The most useful next additions are local density overlays with model-quality warnings, a clipped pocket surface with explicit water and missing-atom status, and typed interactions with inspectable geometric criteria. [PyMOL](https://www.pymol.org/view.html) supports richer map and structure display and persistent sessions. Its [measurement tools](https://www.pymol.org/pymol.html) extend beyond Oxiranyl’s nearest-pair distance. The installed viewer did not perform a second docking search. [GOLD](https://www.ccdc.cam.ac.uk/media/gold-1.pdf) provides a genetic-algorithm docking engine with alternative scoring, constraints and flexibility options. These are absent from this fixed Vina control. A fair engine comparison would require comparable chemical states and evaluation metrics. Raw scores across engines do not share a calibration.

## Reproduction record

- Source accessed 2026-12-15 from the [8P0T archive](https://files.rcsb.org/download/8p0t.cif.gz), revision 2024-11-20. SHA-256 `1c5b22afdff4d377d8c1f734cd66e517ea7be48fbd9c9f1f43cde60ba13e1346`. The local viewer contains a derived subset attributed to the depositors above.
- In the approved dock-313 environment, Python 3.13.17, Gemmi 0.7.5 and NumPy 2.5.5, run `python -m benchmarks.tv20s build/new-tv20s.json` in a fresh destination. Two outputs matched SHA-256 `48a7abe5a2a6266972683ddce1f6637f8f7b74a13ec2c13ac2658bb04b270fe2` in `build/tv20s-check.json` and `chemflow/web/tv20s.json`. The first attempt rejected differing label and author IDs. Inspection confirmed AA/a and BA/b, now explicitly checked. Synthetic rigid-transform, 3 Å ligand shift and missing-atom controls passed.
- The GUI public endpoint launched the unchanged six Vina 1.2.7 searches. Worker exit 0 for `20261215T223350066469Z`. Report SHA-256 `b79e28f7c9a9218db0fc2737dd1edbbc07246b7215eb6abcc1a3ad9307a80069`. The isolated study directory contains per-trial logs, output hashes and the report. The progress log `build/live-1iep-check.txt` recorded zero through five completed trials before the final report replaced the preview. The browser showed the fifth provisional result and replayed all six saved trial leaders. The [Vina search](https://autodock-vina.readthedocs.io/en/latest/faq.html) is stochastic. These discrete frames are neither optimizer iterations nor physical time.
- New isolated pymol-313 environment with [open-source PyMOL 3.2.0a0.post5859](https://pypi.org/project/pymol-open-source/3.2.0a0.post5859/), PyQt5 5.15.11 and NumPy 2.5.5. This is a prerelease wheel. The pip install report contains download hashes. Dependency check passed. Run `python -m benchmarks.compare_pymol build/new-comparison` from this repository with that interpreter. The first checks used a missing Atom.resv attribute. Switching to the observed resi field resolved it. Successful records are `build/pymol-3/comparison.json` and `build/pymol-3/Oxiranyl.pse`. All five scenes were reopened and checked. The launcher points to this local snapshot.
- `python tests/verify_phase1.py` ran unittest discovery and duplicate fresh inspections for both fixtures. Base passed 20 with four optional skips in `build/verify-d33z7xxt`. RDKit passed 24 in `build/verify-zozirwlk`. Both archived sources, embedded JSON and repeated reports matched. `node --test tests/energy.test.mjs tests/pocket.test.mjs` passed 14 tests. No independent reviewer was dispatched.
