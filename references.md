# Evidence register
The [current platform audit](docs/tool-audit.md) and [benchmark plan](benchmarks/README.md) update the earlier screening below. The isolated RDKit environment is approved for synthetic checks only.
## Scope

Retrieved 2026-12-15 by the assigned specialists. Targeted public screening of structural records, primary studies and project documentation. These are review notes, not a systematic review or evidence for any input file. Confirm version-specific license terms and numerical data before reuse.

## Structural metadata and access

Decision | Evidence | Use
---|---|---
Retain | [9SDR](https://www.rcsb.org/structure/9SDR), human 20S–Carmaphycin B, cryo-EM 2.78 Å | Candidate bound-product benchmark. EMD-54791. Assembly 1 has 34 chains including six bound peptide copies CA–HA (author U,d,e,f,g,h). PSMB5 BA/N correspond to author c/L, sequence length 200. Verify site pairing independently.
Correct | [5LE5](https://www.rcsb.org/structure/5LE5), native human 20S, X-ray 1.80 Å, 28-mer, PSMB5 K/Y length 204 | Native inhibitor-free receptor control with four ligand types, insufficient for ligand-pose validation.
Replace | [8P0T](https://www.rcsb.org/structure/8P0T), T. vaginalis G3 20S–CP-17, cryo-EM 2.65 Å, 28-mer | Species comparator only. EMD-17337. X5C label/author pairs CA/I, DA/L, EA/W and FA/Z do not establish site linkage. The [CP-17 study](https://www.nature.com/articles/s41467-024-53022-w) reports a Thr1 morpholino derivative. Independently verify ring and stereochemistry for B.

Historical access failure: [9SDR mmCIF](https://files.rcsb.org/download/9SDR.cif) returned “not accessible via this tool.” Review deposited coordinates, validation reports, EM maps, local density, occupancies, sequence alignment, mature termini, author versus label identifiers, assembly operators, CCD chemistry and struct_conn records. Global resolution cannot establish local linkage quality.

Human review must reconcile reported modified-residue loss, retained peptide ligands, clashes and uncertain connectivity against original coordinates. Audit missing atoms, alternate locations, waters, protonation, termini and every repaired or imposed coordinate. Map by stable chemical identifiers and graph correspondence. Atom order alone is unreliable.

Previous HTTP 403 responses were reported without a verified URL log. No bypass attempted. Use RCSB entry metadata only until coordinate access is authorized. Evidence used PMC3393770 because the direct PubMed 22383253 view showed a challenge. [PMID 36573474](https://pubmed.ncbi.nlm.nih.gov/36573474/) also presented a challenge on 2026-12-15. Treat the HCovDock count as abstract-level evidence.

## Methods screening

Preparation | [RDKit](https://www.rdkit.org/) handles molecular graphs and conformers (BSD). [PDBFixer](https://github.com/openmm/pdbfixer) repairs structures (MIT). [Meeko](https://apidocmeeko.readthedocs.io/en/latest/meeko.mk_prepare_ligand.html) supports PDBQT preparation and tethering (LGPL). Generally local CPU. Audit graph conversion and nonstandard residues. License versions require review.

Docking | [Vina](https://github.com/ccsb-scripps/AutoDock-Vina) (Apache 2.0, local CPU) supports conventional docking. [AutoDock-GPU](https://github.com/ccsb-scripps/AutoDock-GPU) (GPL, local GPU/OpenCL or CUDA) requires compatible drivers and grids. Neither speed nor tether support establishes cyclic adduct chemistry. Verify versions, atom types, scoring assumptions and conversion fidelity.

Covalent docking | [HCovDock](https://pubmed.ncbi.nlm.nih.gov/36573474/) reports 207 benchmark complexes. [Maestro/CovDock and MOE comparison](https://pmc.ncbi.nlm.nih.gov/articles/PMC6600387/) supports method-dependent performance. Both commercial suites require licenses. Verify HCovDock terms, upload location, hardware, deployment and reaction coverage for each tool.

Visualization | [PyMOL](https://github.com/schrodinger/pymol-open-source) provides local graphical inspection, with open-source and commercial distributions. Interaction analysis | [PLIP](https://github.com/pharmai/plip) (GPL) and [ODDT](https://github.com/oddt/oddt) (BSD) support local CPU analysis. Verify licenses and hosted data handling. Check rule-based interaction assignments manually.

Simulation | [OpenMM](https://openmm.org/) (MIT/LGPL components) and [GROMACS](https://www.gromacs.org/) (LGPL) support local CPU/GPU simulation. Integration burden is high for nonstandard linked residues. Require independent topology, charge, bonded-term and force-field validation. Fixed-topology dynamics cannot establish reaction mechanism.

Require chemically plausible donors, acceptors, charges and geometric support before naming interactions. Report failed preparations, ambiguous mappings and seed variability alongside successes. Reject circular validation using imposed reference geometry. Docking scores cannot establish affinity, reaction kinetics, selectivity or biological effects. No tool performance was measured.

A single attachment constraint cannot validate a cyclic epoxyketone–Thr1 product. Require explicit independent chemical review.

## Literature and software screening

Biochemical inhibition | [Pereira et al., 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3393770/), DOI 10.1002/cbic.201200007. Low-nanomolar yeast beta5 inhibition by A and B. [PDB 4HRD](https://www.rcsb.org/structure/4HRD) is yeast 20S with carmaphycin A. Verify species and assay tables before transferring numerical claims to human enzymes.

Biochemical comparison | [LaMonte et al., 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5554889/), DOI 10.1021/acs.jmedchem.7b00671. At 150 nM carmaphycin B, reported human constitutive and P. falciparum β5 inhibition was 98% and 45%, respectively. Single-concentration inhibition cannot establish parasite selectivity. Check substrate and kinetic comparability.

Cellular effects | [LaMonte et al., 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5554889/) reports blood-stage parasite IC50 4.1 ± 0.17 nM and HepG2 cytotoxicity IC50 12.6 nM for B. Different cell systems and readouts confound safety comparisons. Verify exposure duration, replicates and independent host-cell controls before interpreting selectivity.

CNS exposure | Neither [Pereira 2012](https://pmc.ncbi.nlm.nih.gov/articles/PMC3393770/) nor [LaMonte 2017](https://pmc.ncbi.nlm.nih.gov/articles/PMC5554889/) establishes human brain exposure in this review. Seek compound-specific measured unbound brain and plasma concentrations, sampling times and species. BBB predictions cannot establish exposure.

Therapeutic efficacy | [LaMonte 2017](https://pubmed.ncbi.nlm.nih.gov/28696697/) supports preclinical activity. No controlled human efficacy evidence identified in this targeted search. Verify trial registries and primary clinical reports by compound identity, indication, comparator, adverse events and patient outcomes. Absence from this search is inconclusive.

Framework matrix | [Biomni](https://github.com/snap-stanford/Biomni), Apache-2.0, broad biomedical tools and hosted interface. [MADDIE](https://github.com/ninglab/MADDIE), PolyForm Noncommercial 1.0.0, multi-agent orchestration with local vLLM support. Defer both due to integration cost and licensing or processing review. Verify pinned releases, component terms and offline behavior.

Framework matrix | [DrugAgent](https://github.com/FermiQ/drugagent), MIT file with placeholder attribution, LLM programming with provider configuration. [ChemCrow](https://github.com/ur-whitelab/chemcrow-public), MIT, chemistry tools with external API keys. Omit runtime integration. No demonstrated advantage for offline inspection. Verify maintenance, service data handling and independent benchmarks before reconsideration.

Covalent framework | [CovDock interface](https://github.com/Lexie1997/covdock) describes AutoDock integration. Omit from Phase I. The [wrapper license](https://raw.githubusercontent.com/Lexie1997/covdock/master/LICENSE) is MIT. Upstream rights, maintenance and independent performance remain unresolved. Check repository license, upstream terms and held-out benchmarks. Reproducing a known bound structure used during development would be circular validation.

ADMET | [ADMET-AI](https://github.com/swansonk14/admet_ai), MIT, local Python or hosted prediction using TDC datasets. [DeepChem](https://github.com/deepchem/deepchem), MIT, local modeling alternative. Defer predictions. Check model versions, dataset rights, peptide coverage, scaffold overlap, endpoint calibration and independent validation. The [version notes](https://github.com/swansonk14/admet_ai#versions) distinguish retrained Chemprop v2 models without RDKit fingerprints from the v1 paper and web service. Do not pool predictions. Require endpoint-specific held-out peptide measurements before use.

## First benchmark and backlog

1. Require chemistry approval of a validated parser before interpreting structures. Round-trip a public test panel with zero unexplained changes to connectivity, charges, stereochemistry or record identifiers. Retain rejected examples.
2. Select [9SDR](https://doi.org/10.2210/pdb9SDR/pdb) assembly 1 for a bound-product representation audit. Freeze dated source hashes, validation report and map identifiers. Two reviewers must reconcile every site, chain namespace, bond and missing atom against local evidence. Require zero unexplained graph differences and rejection of a deliberately mismapped test record. Use 5LE5 as a native inhibitor-free control. Count symmetry copies as correlated. Hold out an independent complex before any predictive evaluation. Defer execution until access and sign-off.
3. Require evidence review of every imported endpoint with source ID, system, units, uncertainty and assay conditions. Reject cross-endpoint substitutions and missing provenance in tests.
4. Require separate approval for dependencies, licenses, transfers and compute. Predeclare controls and performance thresholds with scientists before any modeling. Require independent reproduction and measured CPU baseline before considering GPU work.
