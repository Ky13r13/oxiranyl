# Public pilot 1 • analysis plan, frozen before docking and model inference

Researcher approval covers local setup, public benchmarks, and experimental integration only. The working baseline is aa6a6fe. No tuning, private inputs, general model deployment, covalent docking or efficacy estimates. Findings remain subject to Glass review.

## Noncovalent software checks

Run Vina 1.2.7 CPU on the tagged rigid 1IEP tutorial at exhaustiveness 8 and 32, seeds 17, 29, 43, four threads, up to nine modes and a 3 kcal/mol window. Use the distributed protonated ligand and pocket box, even voxels and default Vina scoring. These are paired search settings on one target. No independent transfer claim. Reserve 1FPU from tuning. Require a one-to-one match to deposited chain A heavy atoms within 0.01 Å, ligand identity against SDF, a bijective serial mapping and controls rejecting a retained ligand and wrong frame. Check the public 9SDR component inventory separately, including a peptide retained under polymer selection and a mismapped control. Do not promote any structure as a prepared receptor.

Compare symmetry-aware heavy-atom RMSD without fitting to the deposited STI pose. Report the first ranked and lowest RMSD among returned poses per seed. Define contacts as chain A residues with a heavy atom within 4 Å of any ligand heavy atom. Use top-pose recall relative to the reference. Flag recovery at ≤2 Å and ≥70% recall, require at least two of three top poses per setting for a pilot signal. Record close pairs below 2 Å. The pose window truncates the sample. A native starting conformation and known pocket make this a favorable self-docking control. No binding or reaction energy claims.

## BBB classification

Evaluate the packaged ADMET-AI 2.0.1 BBB_Martins output at 0.50 without refitting. Use B3DB binary data (7,807 rows, 4,956 positive, 2,851 negative) as a candidate external cohort. TDC Martins download has 2,039 rows (1,560 positive), while ADMET-AI lists 1,975. Treat all downloaded Martins structures as potential training data. Model-specific preprocessing, other multitask exposure and exact training identity remain unknown. Report insufficient evidence for independent validation regardless of pilot performance.

Use RDKit largest organic fragment and charge normalization for overlap keys only. Reject unresolved mixtures from evaluation. Remove duplicate non-stereo parents, conflicting label groups, shared Martins parents and shared non-isomeric Murcko scaffolds including the acyclic group. Omit invalid structures and count exclusions. Define an exploratory peptide proxy by at least two N–C(sp³)–C(=O) backbone units. No substitution for manual chemical class assignment.

Compare against a constant Martins positive-rate baseline and a fixed random forest (300 trees, seed 17, 2,048-bit radius-2 Morgan fingerprints, no tuning) trained on deduplicated Martins parents. Require ≥100 rows and ≥30 per class overall, ≥20 per class for subgroup interpretation. Report counts, prevalence, abstentions, AUROC, average precision, Brier loss, ten calibration bins, confusion matrix and 95% percentile intervals from 500 scaffold-cluster bootstrap draws (seed 43). Treat intervals as conditional on this sample. Record insufficient coverage where needed. No inference of unbound exposure, transporter activity, peptide-specific validity or CNS efficacy.
