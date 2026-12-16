# CP-17 at Tv20S β5 • 15 December 2026

**Exploratory result.** Zero of three CP-17 search leaders met the [prespecified recovery criterion](../benchmarks/tv-protocol.md). The lowest-scoring pose had a 4.22 Å scaffold RMSD. The terminal alkyl carbon was 12.19 Å from X5C C61. That distance was examined after ranking. No covalent mechanism, affinity, selectivity or analogue improvement was established. Glass review remains pending.

## Inputs and assumptions

- [8P0T](https://www.rcsb.org/structure/8P0T), *Trichomonas vaginalis*, deposited global resolution 2.65 Å. The [earlier coordinate audit](tv20s-review.md) records the revision and digest. Only the L / DA β5 site was searched. The second β5 and both β2 copies remain available as experimental views. No human structure was used.
- [PubChem CID 135382622](https://pubchem.ncbi.nlm.nih.gov/compound/135382622) supplied the isomeric SMILES for free CP-17. The neutral graph gave C40H45N5O5, key ULJSFOJNRMFBRM-BHRDRLSISA-N and S,S,S,R centers. Conformers were generated independently of bound coordinates. Input identity was checked after the MOL round trip. The parent and all terminal variants shared the handedness of the three unchanged alpha centers in X5C.
- The [experimental study](https://doi.org/10.1038/s41467-024-53022-w) describes a reacted inhibitor. The 57-heavy-atom X5C includes the catalytic residue in the adduct. Excluding X5C leaves author Thr2 (label Thr1) at the N terminus. The protein is no longer the complete active site. This approximation follows the deletion rationale in [Miyamoto et al.](https://doi.org/10.1128/aac.00893-25). That study selected visually from AutoDock-GPU poses. This run selected by Vina score. No numeric published comparison target was assumed. Public sources were consulted on 15 December 2026.
- The search is independent of ligand geometry but uses the bound receptor and a known box. Scoring omits reaction chemistry, explicit solvent and receptor motion. The 20 × 20 × 24 Å box and three seeds limit sampling. No outside complex, density or negative docking ligand was evaluated.
- The comparison uses 44 mapped heavy atoms before the reactive ketone, or 43 for the deletion. It minimizes over the two phenyl assignments with no ligand fit. The three 8P0T alpha centers and the mapped graph were checked. A uniform 3 Å test shift returned 3 Å and an incomplete map failed. Clashes count heavy-atom pairs below 2 Å. The model scores are in kcal/mol. Decimal precision records software output.

## Execution and controls

Use the separate environment in [the dependency record](../environments/tv-prep-win-amd64-py313.txt). Commands below identify the completed run, which used new output paths. A future workload requires explicit approval and fresh destinations.

```text
python -m benchmarks.tv_redock build/tv-run-3
python -m benchmarks.tv_report build/tv-run-3 chemflow/web/tv-results.json
```

Preparation attempt 1 stopped at incomplete Lys103 on chain N. The revised box left the nearest deposited atom of that residue 13.85 Å beyond the boundary. The residue was excluded explicitly and the ends treated as blunt. Attempt 2 stopped on terminal oxygen names. Meeko swapped O and OXT at K191, M224, X206 and Y191. Only those exchanges were allowed. The final conversion checked every retained heavy atom (12,953) by residue, name and position. No missing side chain was reconstructed. The initial report check indexed past the comparison subset while assessing chirality. It now uses adjacent C45 only to determine handedness, outside the RMSD calculation. No reranking was performed.

The raw searches, prepared inputs, per-seed stdout, stderr and exit records are in `build/tv-run-3`. The web report retains their hashes. For the overlay, `benchmarks.tv_report.export_parent` wrote the three parent MOL files to `build/CP17-1`. The isolated PyMOL interpreter ran `python -m benchmarks.tv_pymol build/CP17-1 build/tv-run-3`. PyMOL read the rank-one PDBQT coordinates and MOL files independently. Maximum coordinate discrepancy was below 0.000013 Å. The reopened session contained seven scenes with the selected prediction and X5C visible. The [user guide](guide.md) explains the overlay and edits.

## Search leaders

| Molecule | Best seed | Best Vina score (kcal/mol) | RMSD at best score (Å) | Range of leader RMSDs (Å) |
|---|---:|---:|---:|---:|
| CP-17 | 17003 | −10.157 | 4.22 | 4.22–5.66 |
| Remove terminal C | 17001 | −10.610 | 2.25 | 2.25–4.99 |
| Add C | 17001 | −10.309 | 4.16 | 4.16–5.70 |
| Add F | 17001 | −10.409 | 4.43 | 4.43–5.57 |
| Add O | 17003 | −10.471 | 4.12 | 4.12–7.70 |

All 15 searches returned exit 0. No leader had a protein–ligand heavy-atom pair below 2 Å. The analogue RMSDs describe resemblance to bound CP-17. No experimental analogue pose was supplied. The window of scores across search seeds overlaps across all five molecules. The browser displays paired differences and overlays the corresponding parent from the same seed. The lowest-scoring pose for each molecule can come from a different seed.

## Worker verification

The study worker exited 0. Two exports from the saved searches had identical SHA-256 `9424c7a27eeb041a48b3ce92f6fff3ec17187c18484d9ff957e0b1257fc653c1` in `chemflow/web/tv-results.json` and `build/tv-check-final.json`. These check reporting reproducibility only. The engine itself was not repeated with identical seeds. The first GUI asset check ran before the final result asset existed and failed. After generation, both final runs of `python tests/verify_phase1.py` passed, including two fresh inspections of each fixture, archives and reports. Base passed 20 with four optional skips in `build/verify-sevxeg9r`. RDKit passed 24 in `build/verify-r6y4e787`. All 17 JS tests passed, including recomputation of scaffold deviations. Browser checks covered all four edits, score and overlay pairing, a second experimental site, full backbone, magnification and reset. Controls and software checks do not supply independent scientific sign-off.
