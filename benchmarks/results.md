# Oxiranyl public pilots · 15 December 2026

These are local worker results under the [frozen plan](protocol-v1.md). Independent review is pending. The researcher authorized the public runs and experimental integration only. Neither study reads a workspace molecule.

## 1IEP self-redocking

All six top-ranked poses passed the prespecified thresholds of ≤2 Å heavy-atom RMSD and ≥70% recovery of reference contacts. Both search settings exceeded the required two successes in three seeds. Each recovered all 21 reference residue contacts within 4 Å, with zero heavy-atom pairs below 2 Å. Recall does not penalize extra contacts.

| Exhaustiveness | Seed | Modes | Vina score (kcal/mol) | Top RMSD (Å) | Best sampled RMSD (Å) |
|---:|---:|---:|---:|---:|---:|
| 8 | 17 | 4 | −13.297 | 0.297 | 0.297 |
| 8 | 29 | 4 | −13.256 | 0.356 | 0.356 |
| 8 | 43 | 4 | −13.210 | 0.361 | 0.361 |
| 32 | 17 | 5 | −13.269 | 0.349 | 0.349 |
| 32 | 29 | 4 | −13.256 | 0.356 | 0.356 |
| 32 | 43 | 5 | −13.216 | 0.371 | 0.371 |

The [Vina tutorial](https://autodock-vina.readthedocs.io/en/latest/docking_basic.html) uses a known pocket and bound starting conformation. This is a favorable control for one rigid receptor. The 3 kcal/mol return window limits sampled poses. No tuning, prospective testing, selectivity or potency inference was performed. 1FPU was left untouched.

The 2,229 chain A receptor heavy atoms matched [1IEP](https://www.rcsb.org/structure/1IEP) at 0.01 Å tolerance. The ligand SDF and PDBQT matched the deposited 37 heavy atoms by element and position. RMSD used four symmetry mappings without fitting. A retained ligand and shifted coordinates failed as expected. An initial analysis check reversed the direction of the SDF atom mapping. Correcting the index lookup resolved the mismatch without editing the structures or thresholds.

For [9SDR](https://www.rcsb.org/structure/9SDR), the audit found six inhibitor chains classified as polymers. The two β5 label-chain pairs were BA–HA and N–EA. Retaining the inhibitors or swapping these pairs failed the controls. The worker checked assembly counts for 9SDR, 8P0T and 5LE5 and the 9SDR validation report identifier. Local density, complete chemical identity and product connectivity still require review. No proteasome receptor was prepared or docked.

### Reading the energy plots

- **Affinity field.** Five [Vina maps](https://autodock-vina.readthedocs.io/en/latest/docking_python.html) from the first trial share one rigid receptor. Each contains 55³ samples at 0.375 Å spacing. Energy is bilinearly interpolated in the YZ plane. The first 32% of the legend spans −1.2 to 0 and the remainder spans 0 to 30 kcal/mol. The color lookup rounds to 0.001 kcal/mol. The cursor reports the nearest sample before clipping. Optional contours highlight −0.5, 0, 3, 9, 18 and 24 kcal/mol. The score of a whole pose includes other terms.
- **Bond stretch.** The [RDKit MMFF94 term](https://github.com/rdkit/rdkit/blob/master/Code/ForceField/MMFF/BondStretch.cpp) is ½ × 143.9325 × k × Δ² × (1 − 2Δ + 7Δ²/3) kcal/mol. Δ is the difference between pose and equilibrium lengths in Å. The full reference sum with added H agreed with RDKit stretch-only energy within 10⁻⁶ kcal/mol. The view shows only heavy-atom bonds. The slider explores a single term while all pose coordinates stay fixed. Vina preserves most internal geometry, so the colored penalties largely reflect the supplied geometry. Neither model gives a bond dissociation energy or measured binding free energy.

## BBB classification

Of 7,807 [B3DB](https://github.com/theochem/B3DB) rows, the analysis removed two invalid entries, ten multi-fragment entries, 426 conflicting rows, 3,472 duplicate parents, 1,756 shared parents and 717 further rows sharing scaffolds with Martins. The remaining 1,424 observations covered 1,135 scaffolds and included 677 positives and 747 negatives. The peptide-like proxy had ten positives and 58 negatives. It fell below the minimum of 20 per class.

| Model | AUROC | Average precision | Brier loss | TP / FP / TN / FN at 0.50 |
|---|---|---|---|---|
| ADMET-AI 2.0.1 | 0.724 (0.689–0.756) | 0.661 (0.618–0.707) | 0.252 (0.234–0.272) | 601 / 418 / 329 / 76 |
| Random forest | 0.730 (0.698–0.761) | 0.675 (0.635–0.719) | 0.266 (0.252–0.280) | 654 / 573 / 174 / 23 |
| Martins positive rate | 0.500 (0.500–0.500) | 0.475 (0.447–0.507) | 0.333 (0.316–0.348) | 677 / 747 / 0 / 0 |

Intervals are conditional 95% scaffold-cluster bootstrap percentiles from 500 draws. No abstentions occurred. ADMET-AI misclassified 56.0% of negatives and missed 76 positives. The random forest had a slightly higher point estimate for AUROC. No superiority claim is warranted. The GUI shows nonempty calibration bins and their counts.

The fixed baselines used 1,928 deduplicated parents from [TDC BBB_Martins](https://tdcommons.ai/single_pred_tasks/adme/). All 2,039 downloaded source rows informed overlap filtering. [ADMET-AI](https://github.com/swansonk14/admet_ai) lists 1,975 examples. Exact training identity and other multitask exposure remain unresolved. B3DB pools heterogeneous labels. These results cannot establish independent validation, peptide performance, unbound brain exposure, efflux or efficacy. See the [B3DB dataset paper](https://doi.org/10.1038/s41597-021-01069-5) and [B3clf preprint](https://doi.org/10.26434/chemrxiv-2025-xschc).

## Reproduction and records

The worker used Windows 11 x64 and CPython 3.13.17. The [input manifest](../chemflow/public-inputs.json) names all 12 public downloads accessed on 15 December 2026, including [Vina 1.2.7](https://github.com/forlilab/AutoDock-Vina/releases/tag/v1.2.7). It pins the tutorial and B3DB by Git revision and each file by SHA-256. Raw files, executable and weights remain outside the repository. Review source licenses and attribution before reuse or redistribution. No redistribution or separate rights review is implied.

From the repository root, use 64-bit CPython 3.13 on Windows. The first command checks installed inputs, package versions, installer-reported hashes and dependencies offline. Only use the second for an authorized new installation with internet access. It downloads missing inputs, checks their hashes and creates missing environments using the [docking](../environments/dock-win-amd64-py313.txt) and [BBB](../environments/bbb-win-amd64-py313.txt) wheel locks. Changed public bytes or partial environments require review. The installer does not replace existing files.

    python benchmarks/setup.py
    python benchmarks/setup.py --install

After setup, these fixed public workflows run locally from the repository root. The GUI can display completed results without starting another run.

    python -m oxiranyl benchmark docking
    python -m oxiranyl benchmark bbb

Storage is under `%LOCALAPPDATA%\Oxiranyl`. The isolated interpreters are in `dock-313` and `bbb-313`. Pinned inputs are in `public-v1`. Each new run writes a fresh directory containing a worker log, exit code and, on success, a JSON report with version, input, source and output digests. BBB reports also hash the packaged weights. Runtime was about four minutes for docking and 25 seconds for BBB on this worker, excluding startup.

| Completed run under studies | SHA-256 of report.json |
|---|---|
| `docking/20261215T211157631400Z` | `4a440a2ff35a25b7acd986cea05686b05f628e165e827b9e17551a5fc93da85b` |
| `bbb/20261215T211200621528Z` | `e8d41146acd5d539696ef56bda5a4d0ae61312470b713c8d10c2d8edbab2c9ef` |

Each integrated command exited 0 and reproduced its first `pilot-v1/metrics.json` exactly in the report's results object. Six PDBQT outputs, five maps and the prediction CSV matched byte for byte. Vina logs differed only in path separators. Both initial protocol copies matched SHA-256 `6e966049411865319bb6d7bd22652b7dae3986d57e7c43fcf3285fd54d5fd3bc`. See [worker checks](../docs/review.md) and [release gates](../docs/validation.md).
