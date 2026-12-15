# Oxiranyl

Oxiranyl is the new name for the ChemFlow Phase I inspector. The command-line inspector and the local GUI share a V2000 parser and the same report writer. The original `chemflow` module, schema 1 keys and Markdown heading remain compatible with existing scripts and reports.

## Open the workspace

On Windows, double-click **Oxiranyl.cmd** from the project folder. It prefers the separate RDKit environment in LocalAppData, then the existing `.venv`, then Python on PATH. For the basic inspector you can also run either command below from the project root.

    .\.venv\Scripts\python.exe -m oxiranyl gui
    python -m oxiranyl gui

The GUI opens in your browser. It uses an automatically selected port on 127.0.0.1 and needs no internet connection. If your browser does not open, follow the printed local URL. Use `--no-browser` to print the address without opening a tab. Keep the terminal open while working and press Ctrl+C there to stop the server.

- Try the illustrative Aster-01 sample or select **Open file** for a two-record synthetic SDF. You can also drop a supported file up to 8 MiB onto the page. Keep confidential research outside this development workspace.
- Drag or use the arrow keys to rotate. Use the wheel or + and − to zoom. Click an atom or a table row to highlight it. For SDF, choose a record in **Inspection**. The source view contains the whole file.
- **Layout passed** opens the checks and unassessed endpoints. The view plots supplied coordinates. It does not generate conformers, interpret stereo flags, validate units or assess chemistry. Display radii are illustrative.
- **Export report** downloads JSON, Markdown or a ZIP containing both reports and the original bytes. Reports include all records and metadata. Check your browser's download destination before saving.

The browser sends the selected bytes to the local Python process for inspection. The app keeps up to ten files in tab memory, clears that session on reload and writes no inspection files server-side. Browser downloads persist separately.

## Molecular properties • experimental

Choose **Properties → Calculate properties** to process all records in the current synthetic file. Switch SDF records using the selector. **Save properties** downloads a separate JSON file with the input digest, record IDs, versions, methods, values and rejection reasons. The standard inspection ZIP is unchanged.

PowerShell in this project, with the approved synthetic test environment

    $python = "$env:LOCALAPPDATA\Oxiranyl\rdkit-313\Scripts\python.exe"
    & $python -m oxiranyl gui
    & $python -m oxiranyl properties examples/pair.sdf --output build/descriptor-example

Use a fresh output directory. A rejected record has no values. The command exits 1 if any record was rejected and saves successful records alongside rejection reasons. An invalid file layout fails before processing. Without RDKit the inspector still works and the properties command explains the missing dependency.

This module reports formula, average molar mass, Wildman–Crippen cLogP, N/O polar surface area, hydrogen-bond donor and acceptor counts, strict rotatable bonds and formal charge. Results describe RDKit's interpretation of the input graph. Hydrogen counts can include implicit atoms absent from the viewer. No BBB model, docking or scientific release has been approved. See [method and environment](docs/adr/0002-properties.md).

## Phase I research resources

- [Desktop inventory](docs/desktop.md) and [platform review](docs/tool-audit.md)
- [Role assignments and handoff](agents/README.md) and [evidence register](references.md)
- [Data boundaries and validation](docs/validation.md) and [prioritized benchmark plans](benchmarks/README.md)
- [Software checks and review status](docs/review.md)

## Phase I command line

Inspect synthetic ChemDraw exports offline with Python 3.11+. Acceptance requires repeatable local inspection, matching archive hashes and reports, explicit unassessed endpoints and passing tests. No AI, network, GPU or scientific packages are needed to run from this directory.

## Setup

Use a fresh environment on a machine where you have permission. Activation is optional if you use the environment's full Python path.

Windows PowerShell

    python -m venv .venv
    .\.venv\Scripts\Activate.ps1

WSL2 with Python 3.11+ and venv installed

    python3 -m venv .venv
    source .venv/bin/activate

Keep environments separate across platforms. For the optional console command install from a trusted local wheel directory containing setuptools>=77 and any build requirements. Otherwise skip installation and use the module.

    python -m pip install --no-index --find-links ./wheels .
    oxiranyl inspect examples/pair.sdf --output build/pair

## Run from the project root

    python -m chemflow --help
    python -m oxiranyl --help
    python -m unittest discover -s tests -v
    python -m chemflow inspect examples/synthetic.mol --output build/phase1-next

Use a new directory such as build/repeat on every rerun. Exit 0 means success, 1 means input or filesystem failure and 2 means invalid command syntax. Existing paths are refused. After disk errors treat partial output as incomplete. For import errors check your working directory and Python version.

Native Windows CPU inspection is the measured path. WSL2 and macOS need separate verification. Keep scientific packages in separate approved environments. If PowerShell blocks activation, invoke .\.venv\Scripts\python.exe directly. If local wheels are missing, use the module without installation.

## Inputs and reports

In ChemDraw use Save As or Export on a copy, choose MDL Molfile V2000 for one structure or SDfile V2000 for multiple records when supported. Preserve originals. Use UTF-8 text, three header lines, fixed-width counts, coordinates and bonds (types 1–4), then M  END. End each SDF record with $$$$ on its own line. Separate named >  <ID> fields with blank lines. Re-export unsupported V3000 or property blocks only if a chemist verifies information preservation.

Use ASCII unsigned three-column counts and bond fields, three ten-column decimal coordinates with leading spaces as needed (no exponents), a space and a one- or two-letter symbol. Optional trailing flags are opaque. UTF-8 BOM and CR/LF variants are accepted. Use nonblank field names. Values may span lines, with no lines starting with >. Repeated fields retain order. For decoding errors export a fresh UTF-8 copy. The pair spans lines 1-11 and 13-23.

Read report.json or the same data in report.md. Compare sha256 with Get-FileHash examples/synthetic.mol on Windows or sha256sum examples/synthetic.mol on Linux and with the archived source.mol. Expect Synthetic, lines 1–8, two atoms, one bond and all five endpoints unassessed. The pair has Demo 1 and Demo 2. Line ranges exclude delimiters. Original bytes retain all header and metadata details. Python version, filename and line endings affect reproducibility. Compare identical input bytes under the same interpreter.

The inspect command covers layout only. Uninterpreted atom flags, symbols, valence, stereochemistry and chemical identity require specialist validation. No inhibition, cellular, ADMET, CNS or therapeutic conclusions follow. See [evidence and backlog](references.md), [decisions](docs/adr/README.md) and [verification](docs/review.md).
