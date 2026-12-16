# Offline laboratory reference

The bundled index in `chemflow/lab-reference.zip` is a filtered and reorganized derivative of two public datasets accessed 15 December 2026. Both use [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Retain attribution, source links and this description of changes when sharing it.

* Krasnov, Malikov, Kiseleva, Tatarin, Sosnin and Bezzubov, [BigSolDB 2.2](https://zenodo.org/records/22648301), including method and solid-form tables. See the [dataset paper](https://doi.org/10.1038/s41597-025-05559-8). Each solubility measurement retains its publication DOI.
* NovaMechanics, [Enalos boiling point dataset v1](https://zenodo.org/records/14392754), BP.csv. Each retained record includes a source row identifier. Pressure is unspecified.

## Matching and coverage

RDKit 2026.09.3 generates canonical isomeric SMILES. SHA-256 of that string indexes the record. Names and formulae never trigger a match. Fragments, charges, radicals, isotope labels and unresolved potential stereochemistry prevent lookup. This can drop valid observations. Structures with the same key can still represent different solid forms or measurement conditions.

The index has 4,970 structure keys. Of 125,752 solubility rows, 87,944 met the identity rules and 37,808 were excluded. The index includes 983 thermal observations and excludes 360 without an eligible matching solute. Of 5,432 boiling records, 1,009 failed initial eligibility and 431 failed the supplied InChIKey comparison. The remaining 3,992 were retained. Source names are display labels only.

Solubility is available as mole fraction and, where reported, moles per litre of pure solvent. Multiplication by average molar mass gives mg per mL of pure solvent. This quantity cannot be substituted for stock solution molarity. Missing conversions stay blank. Always review the cited form, temperature and pressure before comparing values.

## Reproducibility

The four source file digests are pinned in [the index builder](../benchmarks/lab_library.py) and copied into the archive manifest. With the approved RDKit environment and matching source CSVs in `build/lab-sources-1`, the build command is `python -m benchmarks.lab_library build/lab-sources-1 build/new.zip`. The output path must be unused. No network access is needed. Two builds in this environment, `build/lab-index-1.zip` and the packaged index, matched SHA-256 `dc5a47f97150d11c84a7092d9465d9137c3893351b544fb5cee49cef4c811877`.

The [validation summary](validation-summary.md) describes the transfer audit and four NIST comparisons. These checks do not establish the identity of a physical sample or the accuracy of all source records.
