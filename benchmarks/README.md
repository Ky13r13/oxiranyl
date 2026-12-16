# Prioritized work and benchmark plans

**15 December 2026 update.** With specific researcher approval, the lead ran the [public pilot](protocol-v1.md) and integrated its results and fixed reruns in Oxiranyl. See [results and setup](results.md). Completed work covers 1IEP self-redocking, a limited structural inventory and exploratory BBB evaluation. The remaining gates below still apply to further studies and scientific release.

### 0 · Close Phase I

- Lead retains repeatability evidence and the controller job for automatic Glass review. Independent acceptance is pending.
- Chemistry must audit a public reference panel for structure round trips and absolute stereochemistry. Include explicit and implicit hydrogen, charge, isotopes, aromaticity, stereo, multi-record IDs, invalid valence, disconnected graphs and unsupported formats. Require zero unexplained changes. The current synthetic tests cover only a subset.
- Evidence documents provenance, rights and endpoint definitions before dataset use. Apply the [release gates](../docs/validation.md).

### 1 · Public structural audit and docking baseline

| Public entry | Confirmed metadata | Intended use |
|---|---|---|
| [9SDR](https://www.rcsb.org/structure/9SDR) | Human 20S with carmaphycin B, cryo-EM 2.78 Å, assembly 1 has 34 chains | First bound-product representation audit. Six related copies cannot establish independent predictive accuracy. |
| [5LE5](https://www.rcsb.org/structure/5LE5) | Native human 20S, diffraction 1.80 Å, assembly 1 has 28 chains | Native receptor control. Inventory all components before referring to it as ligand-free. No bound inhibitor pose to recover. |
| [8P0T](https://www.rcsb.org/structure/8P0T) | T. vaginalis 20S with CP-17, cryo-EM 2.65 Å, assembly 1 has 28 chains | Distinct species and ligand. Use as a separate comparator. No quantitative selectivity inference from docking scores. |

Metadata does not certify local density or bonding. Freeze source identifiers, checksums and validation reports, reconcile author and label chains, establish N-terminal identity and linkage, and inspect local experimental evidence. Require two reviewers, no unexplained graph differences and rejection of the mismapped and retained-peptide controls. [Schrader and colleagues](https://pubmed.ncbi.nlm.nih.gov/27493187/) and [structural commentary](https://www.nature.com/articles/nchembio.2198) describe seven-membered products for other human epoxyketones. Do not transfer that assignment or the [CP-17 study](https://www.nature.com/articles/s41467-024-53022-w) assignment to carmaphycin B without compound-specific review.

Separately, use the [public Vina 1IEP tutorial](https://autodock-vina.readthedocs.io/en/latest/docking_basic.html) as a noncovalent software check. Freeze receptor composition, ligand identity, software builds, scoring convention, parameters and seeds before running. Compare poses to the public reference by symmetry-aware heavy-atom RMSD in the receptor frame and independently defined contacts. Report distributions for top-ranked and best-sampled poses separately. Prespecify tolerances and a held-out complex before tuning. Passing this tutorial would establish only the tested software workflow.

### 2 · Covalent method gate

Only after the bound-product audit, compare established engines for documented support of the exact product. Reject incompatible transformations. Record any imposed coordinates and evaluate the unconstrained portion separately. Compare independent complexes, sensitivity to receptor choice and seeds, strain, steric failures and interaction recovery. Defer any simulation until topology and force-field validation. Preserve the existing constrained approach only as a hypothesis about compatibility.

### 3 · BBB feasibility and evaluation

First ask whether a versioned model generalizes to the intended chemical class. Use only authorized public data. Audit the [ADMET-AI version notes](https://github.com/swansonk14/admet_ai#versions), training set, weights and licenses. Separate permeability classification from transporter assays and measured unbound brain exposure. [Kp,uu,brain review](https://pmc.ncbi.nlm.nih.gov/articles/PMC9246790/) explains why those endpoints differ.

Deduplicate compounds across sources and hold out related scaffolds and peptide-like examples as groups. Record species, assay, units, time and uncertainty. Exclude overlap with training and development sets. If overlap or suitable peptide coverage cannot be assessed, return insufficient evidence. Predeclare class balance, minimum sample sizes, thresholds, simple baseline and uncertainty method before inspecting held-out outcomes. For a binary prediction report precision–recall area, ROC area, calibration and confusion matrix with uncertainty, including the peptide subset and abstentions. No extrapolation to human brain exposure or therapeutic efficacy.

### 4 · Integration

The experimental GUI and CLI expose only the fixed public pilots with versioned reports. Require independent acceptance, cross-platform checks and a separately reviewed deployment for future production use. Keep descriptor output separate from predictions.
