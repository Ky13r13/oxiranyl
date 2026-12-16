# SAR assessment v1 · 15 December 2026

Locked before fitting. Retrospective, public, single-protocol endpoints only. Keep installations, science jobs and reviews within project approvals. No prospective use, substance generation, dose recommendations or optimization for cytotoxicity.

## Data

Use [Miyamoto et al. 2025](https://doi.org/10.1128/aac.00893-25) Table 1 and [Van Truong et al. 2026](https://doi.org/10.1128/aac.00382-26) Table 1. Both articles are CC BY 4.0. Selected columns were transcribed and normalized for this analysis. The SHA-256 digest covers our curated input file. An identifier or name does not establish a verified structure. No chemical identity is inferred from compound numbers across studies. Treat absent numeric inhibition as missing. Preserve source-only selectivity bounds. Compare the ratio of displayed means to the published SI at a tolerance of 0.01 ratio units for rounding. Flag disagreements. No ratio of ratios, uncertainty propagation or cross-assay pooling.

Model one endpoint at a time. Use −log10 of molar IC50 or CC50 for uncensored observations, or log10(countertarget IC50 / target IC50) from paired observations under the same study and protocol. Keep host-cell CC50 specific to cell line and time. Exclude bounds from point fitting. Never substitute GI50, Ki, time-dependent kinetics, scores or cell-line responses for enzyme activity. Confirm structure, stereo, protocol, source, replicates and assay variation before inclusion.

## Feasibility and evaluation

Require at least 60 independent development structures across 6 series and 20 held-out structures across 3 additional series from independent publications. These are conservative software floors for grouped evaluation, not a power calculation. Three replicates of the same compound count once. Require documented variability and a median propagated SD no higher than 0.30 log units, approximately twofold variation. Values near the assay noise floor cannot resolve small differences.

Use neutral single-component structures with assigned stereochemistry. Block duplicate nonstereo parents. Group by series and shared nonempty Murcko scaffolds, keep sources separate across the holdout, and reject near-copy leakage across splits (Morgan radius 2, 2048 bits, Tanimoto ≥0.95). Use one fixed five-neighbor similarity-weighted regressor and the training median. Evaluate by held-out development group, then freeze the 90th percentile absolute residual interval. Require nearest similarity ≥0.40, at least 80% coverage of compounds and a half-width ≤1 log unit. Seed 1701. Compare to 99 repeated label permutations. No hyperparameter search. Evaluate the untouched test set only after these controls pass.

Require mean absolute error ≤0.50 log units, at least 10% better than the median, positive Spearman association, permutation p ≤0.05 on development, and final interval coverage ≥80%. Report RMSE, per-series errors, abstentions and 95% group bootstrap intervals using 500 draws. A small number of groups limits precision. These heuristic criteria govern exploratory reporting only. Failures, inadequacy or missing independent review preclude scientific promotion. Never fabricate missing metrics.
