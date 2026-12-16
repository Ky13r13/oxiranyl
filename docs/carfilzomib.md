# Carfilzomib in Tv20S β5

**Exploratory study cfz-1 · 15 December 2026 Pacific time · Independent review pending**

## Observations

The [8P0T cryo-EM model](https://www.rcsb.org/structure/8P0T) from [Silhan et al.](https://doi.org/10.1038/s41467-024-53022-w) contains reacted CP-17. The saved L / DA site has a six-membered ring within [X5C](https://www.rcsb.org/ligand/X5C). Its O47–C45 and N53–C54 distances are 1.38 and 1.48 Å. The separately recorded C51–N link leads to author Thr2. Bond assignments follow the deposited graph. The displayed lengths measure model coordinates and carry no claim of hundredth-Å experimental accuracy.

[Figure 7b of the Tv20S assay](https://pmc.ncbi.nlm.nih.gov/articles/PMC11590128/) reports carfilzomib β5 IC₅₀ of 78.4 ± 17.3 nM. This is a separate biochemical endpoint. There is no experimental carfilzomib pose in this model for a recovery test. The [previous CP-17 control](tv-redocking.md) failed.

## Assumptions and limits

The reference positions represent the reacted Thr oxygen and nitrogen. Excluding X5C also removed catalytic Thr1. The docking receptor has an incomplete active site. The display uses the full deposited protein as visual context. Measurements use the unchanged 8P0T frame with no ligand fit or imposed anchor.

A seven-membered product has been reported for [other proteasome epoxyketones](https://doi.org/10.1126/science.aaf8993). We therefore show the epoxide β carbon as a geometric probe and retain the α distance in the export. The six-membered CP-17 graph cannot resolve carfilzomib product identity. No covalent docking, reaction modeling, human docking, affinity or selectivity inference was performed. Local density, stereochemistry and independent topology and parameter review would be needed before modeling a product.

## Predictions

One noncovalent search returned five modes in the following order. All distances were calculated after scoring in Å. Columns use the carfilzomib ketone carbon and epoxide carbons. O47 and N53 belong to X5C.

| Rank | Vina kcal/mol | C to O47 | Cα to N53 | Cβ to N53 |
| ---: | ---: | ---: | ---: | ---: |
| 1 | −9.182 | 11.96 | 13.02 | 14.43 |
| 2 | −9.134 | 2.45 | 1.58 | 0.26 |
| 3 | −9.056 | 15.96 | 16.56 | 17.24 |
| 4 | −8.966 | 13.19 | 14.93 | 15.34 |
| 5 | −8.938 | 16.35 | 17.16 | 18.47 |

Rank 1 places the ketone far from O47. Rank 2 overlaps the reference nitrogen. Its proximity does not support a productive pose. A single seed cannot assess convergence.

## Completed run and checks

- Public sources consulted 15 December 2026. [PubChem CID 11556711](https://pubchem.ncbi.nlm.nih.gov/compound/11556711) supplied the neutral isomeric SMILES. Verified C40H57N5O7, BLMPQMFVWMYDKT-NZTKNTHTSA-N and four S centers and one R center. No protonation ensemble. The saved input is a public chemical identifier. PDB data are [CC0](https://www.rcsb.org/pages/policies). The assay is cited separately.
- Reused the [existing public preparation](tv-redocking.md), SHA-256 `60dc2d8cab2f977da1776f6800705789d557c3b84971ac32923f9a7ca1ef8f9f`. Restored the deposited O and OXT names at K191, M224, X206 and Y191. Only the eight atom name fields changed in the text. All 12,953 retained heavy atoms passed the 0.02 Å identity and position check.
- Ran `chemflow.custom.run` with the stored SMILES, 8P0T, the reviewed receptor, center (134.782, 167.762, 171.667) Å and 24 Å cube. Windows 11, Python 3.13.17, Gemmi 0.7.5, RDKit 2026.9.3, ETKDGv3 seed 1700, MMFF, Meeko 0.8.0, [AutoDock Vina](https://doi.org/10.1021/acs.jcim.1c00203) 1.2.7, two CPUs, seed 1701, exhaustiveness 4, five modes. Vina exited 0. Captured command, inputs, stdout, stderr, poses and result under `build/cfz-1`. Raw poses SHA-256 `a811d43552750dbf751fce238cfb2a8c91d4aa0ba204433ae3ca17a9efa7891d`. **Export results** includes version, atom map, command, input and output hashes. The raw file hashes include Windows line endings. The study's text hashes use normalized line endings.
- Verified one epoxyketone match and the PDBQT index map for all 52 heavy atoms in each pose. Zero-based ketone, α and β indices are 46, 48 and 49. Recalculated distances from the stored coordinates in JavaScript and Python. Chrome checks showed the pose 2 warning and both CP-17 bond lengths.
- `python tests/verify_phase1.py` repeated both synthetic formats in fresh directories with matching archives and reports. Base passed 26 with 16 optional skips in `build/verify-i8ine6ua`. RDKit passed 39 with three skips in `build/verify-uma4z8eq`. The full environment passed 42 with `python -m unittest discover -s tests -v`. All 28 JavaScript tests passed with `node --test tests/*.test.mjs`. Controls reject a different reference, missing ring edge and exchanged epoxide indices. Software checks do not confer scientific validation.
