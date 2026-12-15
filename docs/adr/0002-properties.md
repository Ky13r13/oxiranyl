# 0002 Optional properties • 15 December 2026

The researcher approved a separate RDKit environment and synthetic descriptor checks. Docking and BBB installations and runs remain deferred. The GUI and CLI call the same local code. The original report schema, file archives and inspection commands are unchanged. A separate JSON artifact prevents descriptor results from being mistaken for a change to layout validation.

## Method

Apply the existing strict V2000 layout subset, then parse each structure block with RDKit. Preserve explicit H during import. Check atom symbols and order, bond counts, endpoints and types before sanitization. Reject ambiguous or unsupported cases including disconnected components and radicals. Compare formula before and after ordinary H removal. Do not select a largest fragment, infer the intended protonation state, minimize coordinates or calculate exposure.

Report RDKit average molecular weight as molar mass in g/mol, [Wildman–Crippen cLogP](https://www.rdkit.org/docs/source/rdkit.Chem.Crippen.html), formal charge, formula, [N/O TPSA, donor and acceptor counts and strict rotors](https://www.rdkit.org/docs/source/rdkit.Chem.rdMolDescriptors.html). TPSA excludes contributions from S and P under this convention. cLogP is a model estimate, not a measurement or a pH-dependent logD. Input flags, charge state, stereochemistry and unsupported chemistry still require human review. Synthetic consistency is a software result only.

## Reproduction after approval

Keep the inspector environment independent. The approved Windows runtime uses CPython 3.13.17 and the [platform-specific wheel lock](../../environments/rdkit-win-amd64-py313.txt). For an authorized rebuild in a fresh environment with a trusted local wheelhouse, use the following commands from the root. Choose an unused destination outside synced directories. No setup command is required to use the already-created environment.

    $dest = Join-Path $env:LOCALAPPDATA 'Oxiranyl\rdkit-313'
    if (Test-Path $dest) { throw 'Choose a new destination' }
    & "$env:LOCALAPPDATA\Python\pythoncore-3.13-64\python.exe" -m venv $dest
    & "$dest\Scripts\python.exe" -m pip install --no-index --find-links ./wheels --only-binary=:all: --require-hashes -r environments/rdkit-win-amd64-py313.txt
    & "$dest\Scripts\python.exe" -m pip check

Use the approved interpreter to run `python tests/verify_phase1.py` and inspect the log for skipped tests. A base-environment run cannot substantiate descriptor behavior. Expected synthetic values are regression references for this wheel set. Require independent reference compounds and review before expanding the scope.
