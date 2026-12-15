# Phase I review packet — 2026-12-15

## Phase I infrastructure and optional properties

Local Windows worker only. Both `python tests/verify_phase1.py` runs retained checks.txt and worker-exit.txt with outer status 0. Both used Python 3.13.17, reran verbose discovery and module help and inspected both synthetic fixtures twice in fresh directories. Source bytes, hashes, embedded JSON and repeated reports matched.

| Interpreter | Directory under build | Result |
|---|---|---|
| Unchanged project .venv | verify-lp3dmgl0 | 13 passed, four optional RDKit tests skipped |
| Separate RDKit venv | verify-le7def7e | 17 passed, zero skips |

The second directory also contains properties-checks.txt and two fresh descriptor outputs each for synthetic.mol, pair.sdf and Aster-01.mol. The worker compared raw JSON bytes for each pair, required calculated status and verified the input digests. All matched. The three locked versions and wheel hashes agreed with the pip installation report. The preceding attempt hit a Windows decoding error reading that report. Reading it as UTF-8 resolved the problem. The invalid-valence control now scopes log suppression to that fixture so an expected warning cannot split the test counter's output.

The browser rendered the synthetic Aster properties and initiated a JSON download. Automated tests compared GUI and CLI descriptor bytes for pair.sdf. The three project TOML profiles parsed with required fields. The handoff JSON parsed. Profile activation, Mac parity, real compounds, production methods, model downloads, docking and BBB evaluation were not tested.

No controller tool was exposed. Glass must associate a fresh revision and job ID with its own checks, then route automatic review. This packet provides worker evidence only. The [validation protocol](validation.md) and [benchmark backlog](../benchmarks/README.md) define the next gates.

## Oxiranyl workspace

Windows worker verification used the existing project Python 3.13.17. The command `python tests/verify_phase1.py` exited 0. See `build/verify-rztzfgeb/checks.txt`, `worker-exit.txt` and the synthetic1, synthetic2, pair1 and pair2 directories. All 12 tests passed. Four fresh inspections matched their archives, SHA-256 digests, embedded JSON and repeat reports. The first results for both inputs also matched the corresponding `build/verify-1a1emx7x` files byte for byte. A separate `python -m oxiranyl inspect` run matched the synthetic MOL results.

The new loopback tests compare GUI responses and unzipped bundle contents with the CLI writer. Browser checks included the illustrative Aster-01 model, rotation, SDF record switching, Demo 2 metadata and lines 13–23, source display, invalid MOL handling, bond filtering and a ZIP download. No package installation, scientific workflow or private input was used. The original ChemFlow schema and report heading are retained for compatibility.

Glass controller checks and automatic independent review are pending. No controller job or review command is available to this worker. Use the existing controller handoff procedure below with a fresh directory.

## Signed atom count regression

The worker ran `python tests/verify_phase1.py` before and after limiting each fixed-column substitution to its first match. Baseline was `build/verify-spjqshne/`. Final `build/verify-ljku9c6p/` retains checks.txt, worker-exit.txt (0) and four fresh outputs. Seven tests passed, help and four inspections exited 0, and archives, hashes, embedded JSON and repeated reports matched.

In a separate Python process the worker patched intake.integers in memory to accept a leading plus only in the atom count, preserving bond validation. Verbose discovery exited 1 with exactly one failure, the +2 subtest in test_fixed_columns. Runtime files were unchanged.

## Controller handoff

The latest worker rerun of `python tests/verify_phase1.py` exited 0. The directory `build/verify-1a1emx7x/` contains `checks.txt`, `worker-exit.txt` and four fresh outputs. Seven tests passed, help and all four inspections exited 0, and both fixtures passed the archive, SHA-256, embedded JSON and repeatability checks.

The reviewer independently compared the earlier retained outputs and reported matches. Fresh discovery in the reviewer's read-only sandbox exited 1 during temporary directory setup for all seven tests. Glass must associate its own fresh run with a controller job ID and outer exit 0 before automatic sign-off.

Controller evidence is still missing. The worker has no Glass controller runner or check ID. Both navigation reads returned Access denied. Keep the current team and reviewer permissions.

Previous worker runs remain in `build/verify-ihlwygpc/`, `build/verify-ogu46lmu/` and `build/verify-8dvxecml/`.

The reviewer reported seven setup errors because temporary storage was unavailable. For the controller run, preserve the first stdout line (the new run directory), its `checks.txt` and all four outputs. Capture the process exit code immediately from the runner or PowerShell `$LASTEXITCODE`. The log records child exits before the final comparisons, so those exits alone cannot establish success.

The writable Glass controller can retain its own result from the project root in PowerShell. Preserve the controller job record alongside the directory so the reviewer can establish who ran the checks.

    $lines = @(python tests/verify_phase1.py)
    $status = $LASTEXITCODE
    $lines
    if ($lines) { Set-Content -LiteralPath (Join-Path $lines[0] 'controller-exit.txt') -Value $status }
    exit $status

## Previous verifier change

The worker ran `python tests/verify_phase1.py` before and after adding a minimum of seven explicit verbose unittest passes to the verifier. Both runs exited 0. Baseline was `build/verify-xf16prvk/`. Final `build/verify-0mt9q5mq/` retains checks.txt, worker-exit.txt and four outputs. Seven tests passed, help and all four inspections exited 0, and both archive, SHA-256 and report comparisons passed.

For automatic review, Glass must retain a separate fresh run directory, checks.txt and outer process status from its writable controller. Require exit 0 and all comparisons before sign-off.

## Earlier extension regression

On 2026-12-15 the worker ran `python tests/verify_phase1.py` before and after the extension regression change. Both exited 0. Baseline log is in `build/verify-llr6kgyr/`. Final `build/verify-aflw2kkv/checks.txt` records seven passing tests, help and four successful inspections. Archives, hashes, embedded JSON and repeated reports matched. The worker saved its outer status in the same directory as `worker-exit.txt`.

In a temporary copy with only the suffix guard removed, `python -m unittest discover -s tests -v` exited 1. Only test_bad_files failed because valid MOL bytes named unsupported.xyz returned 0. The original runtime was untouched. Both navigation reads returned Access denied.

Glass controller verification remains pending. Run `python tests/verify_phase1.py` in the writable controller workspace. Retain its printed directory, checks.txt and the controller's own process exit status before automatic independent review. Reviewer temporary storage was unavailable during setup for all seven tests. Keep reviewer permissions unchanged.

## Earlier worker runs

The lead repeated `python tests/verify_phase1.py` on 2026-12-15. The worker process exited 0. The new log at `build/verify-qmqpm0g0/checks.txt` records seven passing tests, help and four fresh inspections with exit 0. Both archive and SHA-256 checks passed for each fixture. Both report formats repeated byte-for-byte and the embedded JSON matched. Both navigation reads were denied again.

The reviewer reported seven temporary-directory setup errors. Only the writable controller can supply the missing independent run evidence. Capture its process exit code separately because checks.txt records child exits only.

## Previous worker run

The writable worker ran `python tests/verify_phase1.py` from the root and observed exit 0. The fresh log at `build/verify-j53r0mxj/checks.txt` records seven passing tests, successful help and four successful inspections. Both fixtures matched their archives and hashes. Embedded JSON matched and repeated reports were byte-identical. Both navigation reads returned Access denied.

Controller execution remains unverified. This worker has no Glass controller command tool or check ID. Before automatic review, the writable controller should run `python tests/verify_phase1.py` and retain the outer exit status and the printed directory's checks.txt. Keep reviewer permissions unchanged.

## Prior review history
Glass assigns chemistry and evidence. Returning work triggers controller checks followed by automatic independent review. Sign-off is pending.
Both .agentctl/REPO_MAP.md and .agentctl/HANDOFF.md reads were denied again. Used supplied context and local files. Ponytail, workspace audit and ADR guidance loaded.

## Resume checks on 2026-12-15

Python platform, os.cpu_count, GlobalMemoryStatusEx and shutil.disk_usage measured Windows 11 build 26200, AMD64 family 25 model 97, 16 logical processors, Python 3.13.17, 33378181120 bytes RAM and 811754819584 bytes free. nvidia-smi, Get-Command and find_spec reproduced the historical inventory below. wsl -l -v still reports no installation.

[Codex custom agents](https://developers.openai.com/codex/multi-agent/) support project TOML roles under .codex/agents on supported clients. [Configuration](https://developers.openai.com/codex/config-reference/) governs concurrency via agents.max_threads. Keep the assigned Glass roles and serialize edits. No matching official Glass manual surfaced in public search.

## Historical context
The runtime exposes read_skill and read_skill_page. No separate public Glass manual was located. Treat the live tool schemas as session-specific. No Glass project command runner was exposed. Navigation files returned Access denied.
[Codex delegation](https://developers.openai.com/codex/multi-agent/) supports concurrent threads where enabled. [Project guidance](https://developers.openai.com/codex/guides/agents-md/) persists in AGENTS.md with directory scope. [Permissions](https://developers.openai.com/codex/permissions/) remain subject to the host. Inactive TOML example only: `sandbox_mode = "workspace-write"`. No workflow changes. Keep Glass peer reads sequential with writes because concurrent edits interrupted the first evidence call. A retry succeeded. No independent approval yet.

## Host observations

Windows NT 10.0.26200.0, Python 3.13.17 (Glass venv), platform.processor AMD64 family 25 model 97 stepping 2. GlobalMemoryStatusEx returned 33378181120 bytes RAM and shutil.disk_usage returned 812199997440 bytes free. Get-CimInstance CPU, system and video queries failed with 0x80041003. Get-PSDrive free space was blank. nvidia-smi reported RTX 4070 SUPER, 12282 MiB, driver 610.88. CUDA execution untested.
Get-Command did not locate py, conda, vina, gmx, pymol, codex or glass. Python find_spec found pip but no rdkit, openmm, meeko, setuptools or wheel. No version lock. Reported docking and receptorfix environments were untouched and compatibility unknown.
Use native Windows CPU for inspection. wsl -l -v reported WSL absent. Consider WSL2 for Linux-only dependencies after approval and retesting. The reported M5 MacBook Pro with 16 GB unified memory is an untested CPU inspection candidate. Verify memory and backend support separately before scientific workloads.

## Historical verification and review request

From root, python -m unittest discover -s tests -v passed five tests, python -m chemflow --help exited 0 and python -m chemflow inspect examples/synthetic.mol --output build/smoke exited 0. Get-FileHash matched 274da6e0b471742966f8ca1c16ce65b1312252fd238e32ea092480cae7cbf48f. The smoke run preceded a counts validation cleanup. Tests exercised the revised parser.
python -m pip cache list setuptools found no locally built wheels. No approved disposable install environment supplied. Skipped installation and console execution pending environment approval. Other Python versions, real ChemDraw exports and production calculations untested.

Independent reviewer should check the README procedure in a clean checkout, compare reports and source bytes, test installation only after approval, inspect parser boundaries and reconcile references.md with docs/adr/0001-offline.md. Report regressions and unresolved judgments to lead.

## Final worker measurements 2026-12-15

Changed chemflow/intake.py, tests/test_cli.py, README.md, AGENTS.md, references.md, docs/adr/0001-offline.md and docs/review.md. No commit baseline. The existing CLI and report writer passed the expanded checks unchanged.

    python -m unittest discover -s tests -v
    python -m chemflow inspect examples/synthetic.mol --output build/baseline8

Five baseline tests passed and inspection exited 0. Expanded suite before correction produced six failures for numeric syntax, truncated bonds, symbol spacing and blank metadata names. Final commands succeeded.

    python -m unittest discover -s tests -v
    python -m chemflow --help
    python -m chemflow inspect examples/synthetic.mol --output build/phase1-verified
    python -m chemflow inspect examples/synthetic.mol --output build/mol8
    python -m chemflow inspect examples/pair.sdf --output build/sdf8
    python -m chemflow inspect examples/pair.sdf --output build/sdf9

Nine tests passed including failure exits 1 and 2 and output protection. Help exited 0. Inline Python compared both runs per fixture byte-wise, parsed embedded Markdown JSON and matched original bytes and hashlib SHA-256. MOL lines 1-8 matched the historical digest. SDF lines 1-11 and 13-23 retained Demo 1 and Demo 2 with digest 0938ce99b05ff74b53f0dd86d754b7716fa8aa9e2ee73f2dfd265b48f5abad8d.
tomllib confirmed empty runtime dependencies and chemflow.__main__:main resolved to a callable. Version 0.1.0. Installation, console executable, alternate platforms, coordinate review and science workloads remain untested. Require approval for environment changes and calculations. Local observations have no Glass check IDs. Controller verification and automatic review remain pending.

## Review revision 2026-12-15

The reviewer reported unavailable writable temporary storage and WinError 5 on fresh output. Both navigation reads again returned access denied. No permissions changed. These are local worker observations. Glass controller results and independent sign-off remain pending.

Nine baseline tests passed. In tests/test_cli.py the repeated inspection now covers both former standalone tests and checks the exact endpoint mapping. In a temporary project copy, changing only CNS exposure to renamed in chemflow/report.py made discovery exit 1 with one failure in test_repeat_both_formats. Runtime files were unchanged.

Each command below exited 0 in the writable workspace. Discovery passed seven consolidated tests. The original phase1-verified directory was occupied and preserved.

    python -m unittest discover -s tests -v
    python -m chemflow --help
    python -m chemflow inspect examples/synthetic.mol --output build/mol-review1
    python -m chemflow inspect examples/synthetic.mol --output build/mol-review2
    python -m chemflow inspect examples/pair.sdf --output build/sdf-review1
    python -m chemflow inspect examples/pair.sdf --output build/sdf-review2

Inline Python comparisons exited 0. Archives matched input bytes and the SHA-256 digests above. Both reports matched byte-for-byte across repeats per fixture. Embedded JSON matched report.json. MOL covered 1-8 and SDF covered 1-11 and 13-23 with exact ID headers and Demo 1 and Demo 2 values.

Controller should retain exit codes and comparisons when repeating these commands with writable temporary storage and four unused output paths before automatic review. Keep scientific gates in references.md pending.

## Complete record regression, 2026-12-15

Worker rerun on 2026-12-15. From the root, `python tests/verify_phase1.py` exited 0. The new helper sets TMPDIR for child processes inside a fresh build directory. It saved commands, exit codes, output and comparisons in `build/verify-k4pfbq4n/checks.txt`. Discovery passed seven tests. Help and all four inspections (synthetic1, synthetic2, pair1, pair2) exited 0. Archives and SHA-256 matched both inputs, embedded JSON matched and each report repeated byte-for-byte. Separate temporary copies with a renamed CNS endpoint, altered ID header or incremented bond count each failed discovery as expected with exit 1 and only test_repeat_both_formats failing.

The reviewer reported seven temporary-directory setup errors. Both navigation reads again returned Access denied. No controller runner or Glass check IDs were exposed here. The controller can run `python tests/verify_phase1.py` in its writable workspace and retain the newly printed directory and log for automatic review. Keep reviewer permissions unchanged. Controller confirmation and independent sign-off remain pending.

Changed tests/test_cli.py and this log. Baseline and revised discovery each passed seven tests. In separate temporary copies of chemflow, examples and tests, replacing <ID> with <BAD> only in the returned header or incrementing the returned bond count each made discovery exit 1 with only test_repeat_both_formats failing. Runtime and fixtures remain unchanged. Packaging metadata and callable entry point checked without installation.

PowerShell from root with process-local temporary storage. Every command below succeeded with Python exit code 0. The existing phase1-verified output was preserved. Python tempfile.mkdtemp under build supplied the fresh parent.

    $env:TMPDIR=(Resolve-Path build).Path
    python -m unittest discover -s tests -v
    python -m chemflow --help
    python -m chemflow inspect examples/synthetic.mol --output build/tmpqu4h_kan/synthetic1
    python -m chemflow inspect examples/synthetic.mol --output build/tmpqu4h_kan/synthetic2
    python -m chemflow inspect examples/pair.sdf --output build/tmpqu4h_kan/pair1
    python -m chemflow inspect examples/pair.sdf --output build/tmpqu4h_kan/pair2

Inline Python comparison exited 0. All archives matched source bytes and both SHA-256 values above. JSON and Markdown each repeated byte-for-byte per fixture and embedded JSON matched each report. Discovery checks complete ordered record dictionaries including empty and populated field lists and the exact five unassessed endpoints.

Glass controller should repeat with writable temporary storage and a new parent, retaining exit codes and comparisons before automatic independent review. Installation, hardware and broader citation verification were not repeated. Scientific approval remains pending.
