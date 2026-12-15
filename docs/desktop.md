# Desktop audit • 15 December 2026

The measurements below come from the Windows desktop, before the isolated RDKit install. They are snapshots and do not establish application performance.

| Item | Measurement and source |
|---|---|
| OS | Windows 11 25H2, build 26200, x86-64. Registry and Python platform. |
| CPU | AMD Ryzen 7 7800X3D, eight cores per CPU model string, 16 logical processors reported by Python. Windows registry supplied the name when CIM was denied. |
| RAM | 33,378,181,120 bytes visible, 18,814,246,912 available, about 31.1 and 17.5 GiB. GlobalMemoryStatusEx. |
| Project volume | 1,999,342,923,776 bytes total and 811,569,303,552 free, about 756 GiB free. Python shutil.disk_usage. |
| Discrete graphics | NVIDIA GeForce RTX 4070 SUPER, 12,282 MiB total and 10,600 MiB free. Driver 610.88, compute capability 8.9. nvidia-smi. |
| Acceleration | Driver advertises CUDA UMD 13.3. OpenCL enumerated NVIDIA CUDA 3.0 and AMD Radeon Graphics (device OpenCL 2.0). No nvcc on PATH. No CUDA toolkit, simulation engine or GPU execution verified. |
| WSL | wsl --list --verbose reported WSL absent. No distribution or WSL2 installed during this work. |
| Python | Local Python core interpreters 3.13.17 and 3.15.3. Project .venv uses 3.13.17 with an existing editable ChemFlow 0.1.0 package. An existing Glass venv is referenced in pyvenv.cfg. Bare python, python3 and py unavailable on the worker PATH. |
| Scientific tools | No RDKit, NumPy, Meeko, Vina, OpenMM or ADMET-AI found by import discovery in the original project venv. No vina, obabel, gmx, pymol, meeko or plip command detected. No conda on PATH or registered environments detected at checked standard user and ProgramData locations. Nonstandard installations remain possible. |
| Development | Git 2.56.0.windows.4, Codex CLI 0.178.0-alpha.5. No Glass controller or agentctl command exposed. See [roles](../agents/README.md). |

## Approved change

Created only the separate Python 3.13 environment at `%LOCALAPPDATA%\Oxiranyl\rdkit-313` for synthetic descriptor work. Binary wheels from PyPI supplied RDKit 2026.9.3, NumPy 2.5.5 and Pillow 13.0.0. pip check succeeded. The [wheel lock](../environments/rdkit-win-amd64-py313.txt) records the hashes from the installation report. No additional platform, provider or science runtime was configured.

## Cross-platform approach

Keep Python, the inspection schema and synthetic controls shared. Run the native CPU path first. On the reported M5 Mac with 16 GB unified memory, inspect the existing Conda environment separately before proposing any changes. Do not copy Windows binaries or this wheel lock to macOS. Pin native arm64 builds and compare results by source hash, graph, units and descriptor tolerances, recording version differences. No Mac test was performed.

Reserve the Windows GPU for separately approved workloads after a CPU reference, backend compatibility check, memory estimate and numerical comparison. A Linux-only dependency may justify a separate WSL2 evaluation. No basis yet for a system-wide CUDA, Conda or WSL installation.
