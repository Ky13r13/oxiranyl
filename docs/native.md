# Oxiranyl desktop

## Open and build

Double-click **Oxiranyl.cmd** on Windows. It opens the optimized executable in `build/native-target/release`. The window is independent of Chrome and does not bind a port. Closing it ends the desktop session. Export any results you want to keep before leaving. A previous browser session has its own lifetime.

On a fresh checkout, install a current stable 64-bit Rust toolchain and a matching linker. **Build Oxiranyl.cmd** uses Cargo on PATH or the isolated GNU installation under `build/rust-tools` if present. The first build downloads the packages pinned by `native/Cargo.lock`. Close the executable before rebuilding. From the repository root, the equivalent standard Cargo commands are

```powershell
cargo build --release --locked --manifest-path native/Cargo.toml --target-dir build/native-target
cargo test --release --locked --manifest-path native/Cargo.toml --target-dir build/native-target
```

The checkout includes the compiled CUDA PTX and shader source. No system CUDA toolkit or NVRTC installation is required to **run** it. The Windows renderer requires a Vulkan adapter with 4× multisampling and a 24-bit depth attachment. CUDA needs a driver able to load PTX 8.8 for compute capability 7.5 or newer. If unavailable, surface density falls back to Rust on the CPU. The renderer stays on the graphics adapter. The macOS configuration selects Metal. It has not been built or tested on a Mac.

## Daily use

Choose **Docking → Imatinib → Pose heatmap → Density cloud** for a thermal overlay of the saved poses. Drag to rotate, scroll to zoom and adjust **Opacity**. Use **Surface** for the pocket cutaway or **Ligand only** to remove the protein. Toggle **Selected pose** to see the cloud alone and **Overlay crystal ligand** for the pink reference. Select a cell to compare a pose with the cloud. Switch to **Pose sticks** for individual orientations.

**All poses** uses every displayed result. In cloud mode **Run leaders** uses rank one from each imatinib run, independent of selection. In stick mode a lower-ranked selection is also drawn. **Selection only** isolates the current pose. Each system uses its own score scale across filters. CP-17 compares saved search leaders for the active variant. Carfilzomib compares ranks within a single search.

Both viewers use the nearest ligand atom of each pose at each grid point. A Gaussian display kernel with σ = 0.8 Å and a 2.4 Å cutoff weights each pose once. The cloud uses the weighted mean of the saved Vina scores for color and the sum of weights divided by pose count for opacity along the viewing ray. Cyan indicates lower scores, gold higher. The camera cutaway and foreground sticks prioritize legibility. Inspect from several angles. Overlap depends on sampling and smoothing and cannot establish binding probability, free energy or a unique optimum.

- **Docking** opens CP-17 in the Tv20S β5 pocket. Select a seed, show the deposited reference, or expand **Edit molecule**. An accepted terminal edit loads saved results. **Original CP-17** uses the parent pose with the same search seed.
- Choose **Carfilzomib** to inspect all five saved poses and distance guides to the reacted threonine positions. **CP-17 · Experimental** displays the four 8P0T sites. Violet solid bonds belong to X5C. Predicted carfilzomib distances use dashed guides. Neither the GPU nor the viewer performs covalent docking.
- Drag to rotate, right-drag or Shift-drag to pan, scroll to zoom and double-click to reset the camera. **Assembly** fits the entire model. **Pocket** returns to the binding site. **Ribbons** uses the saved helix and sheet annotations. The ligand is drawn in front for readability. This depth convention can hide steric overlap.
- Choose **Imatinib** to compare 1IEP searches, toggle the crystal overlay or color individual bonds by MMFF94 stretch penalty. **Vina probe field** reads the matching saved single-probe map from the existing public benchmark cache. Choose a YZ slice or a 3D isosurface. A missing or changed run fails the grid check. Probe values and stretch penalties do not measure affinity.
- **Workspace** opens V2000 MOL and SDF files for coordinate preview. The separate inspection action uses the original strict parser. **Properties** uses the current workspace file. **Stoichiometry** supports manual rows, reviewed reaction import, SVG export and CSV. Confirm all equivalents and material forms. A missing or invalid quantity leaves the derived field blank or marked with a dash.
- **SAR**, **BBB** and **Validation** show fixed public evidence. The calibration plots use the stored bin means. **New study** accepts a fitted protein model, a reviewed rigid PDBQT and a ligand for noncovalent docking. Review the selected input and receptor before submission. The public/synthetic restrictions in [validation](validation.md) apply.
- **Compute** runs optional synthetic CUDA checks. The status bar reports geometry construction time, not frame rate. The application has no production FEA, force field, boundary-condition model or validated atomic simulator.

## Runtime boundaries

The standalone binary contains the native UI, V2000 coordinate preview, saved structures and results, 3D viewer, basic worksheet and CUDA kernels. It does not need a JavaScript runtime or web server. Public study data are compiled from the checked-in snapshots. The build extracts the carfilzomib object from the existing saved literal without evaluating scripts.

For inspection archives, descriptor calculations, reaction parsing, cached Vina grids, custom studies and benchmark reruns, keep the binary in the project and the documented isolated environments installed. A background job runs the embedded Python adapter over pipes and delegates to the original engines. The parent process never starts the HTTP adapter. No new Vina or BBB study was run for this port. The new kernels do not accelerate Vina, RDKit or ADMET-AI. The desktop uses saved results for its main comparisons and exports separate rerun reports. Browser-only controls such as live public trial replay, session history and some detailed energy and residue tools remain in **Oxiranyl browser.cmd**.

## Rendering and compute

The render callback holds indexed buffers on the GPU. Camera movement writes a 112-byte uniform. Changing the ligand updates its geometry separately from the receptor. A worker builds a pocket or assembly on demand and ignores out-of-date results. The CUDA driver is dynamically loaded. The density kernel accumulates compact radial contributions into a scalar field. The CPU extracts a surface-net mesh, then uploads it through wgpu. This is a staged transfer with no direct CUDA–Vulkan memory sharing.

The desktop surface is a smoothed atom-density envelope. For distance d and display radius r the scalar contribution is max(0, 1 − (d / 2r)²)⁴. The threshold is 0.75⁴. The local grid is 112³ with 0.38 Å spacing and a 19 Å selection. The assembly uses 160³ samples fitted to its extent. The boundary of the selection is artificial. This differs from the rolling-probe approximation in the browser. Surface shading is illustrative.

The remaining CUDA kernels assemble local contributions into an existing CSR pattern, run fixed Jacobi iterations on strictly diagonally dominant systems and advance positions and velocities from supplied forces using symplectic Euler. The solver retains intermediate iterates on the device. Particle updates currently transfer state per invocation. These primitives have no physical units assigned and use single precision. Real simulations would need independent model and convergence checks. No speedup relative to the browser has been measured.

To regenerate PTX after editing `native/src/compute.cu`, use the isolated NVIDIA NVRTC 12.9.86 wheel and run `python native/compile_ptx.py build/nvrtc` on Windows. Review the regenerated PTX, rerun the GPU checks and rebuild. CUDA calls and kernel signatures must agree.

## Verification record

- Rust 1.100.1, x86_64 Windows GNU, GNU binutils 2.47, eframe 0.31.1, wgpu 24.0.5. Build and test outputs are excluded from version control. The first installer checksum read returned raw bytes. Decoding the digest verified the installer. A missing assembler and a startup fault with the mixed LLVM and GNU tools were resolved with matching GNU binutils. NVRTC required its built-ins on the process PATH. The worker test initially missed the project in Cargo's deeper test output directory.
- The public 1IEP display uses the 2,229 verified receptor atoms and saved search data from run `20261215T223350066469Z`. Report SHA-256 `b79e28f7c9a9218db0fc2737dd1edbbc07246b7215eb6abcc1a3ad9307a80069`. The BBB display uses metrics from `20261215T211200621528Z`. Report SHA-256 `e8d41146acd5d539696ef56bda5a4d0ae61312470b713c8d10c2d8edbab2c9ef`. See [benchmark methods](../benchmarks/results.md), [Tv20S evidence](tv20s-review.md) and [carfilzomib](carfilzomib.md).
- On an NVIDIA GeForce RTX 4070 SUPER, driver 610.88, the native window reported Vulkan and CUDA. Interactive checks covered pocket rotation, the full assembly, ribbons, the saved carbon probe slice and isosurface and the Compute controls. The final theme uses the Windows Segoe UI fallback from the browser design. Fonts are read locally and are not redistributed.
- With the GPU and project worker installed, add `-- --include-ignored --nocapture` to the Cargo test command. Eight tests passed. The synthetic assembly accumulated 49,148 contributions into 8,192 rows. After 32 iterations the maximum absolute error against the known unit solution was zero at single precision. The particle check exercised 65,537 states. The largest absolute difference between CUDA and CPU density over 175,616 grid samples was 0.000005246 or less. The worker opened the two-record synthetic SDF and rejected an unconfirmed job.
- Python unittest discovery passed 42 tests in the full environment. Both fixtures matched across repeated fresh inspections in `build/verify-p10imk_n` and `build/verify-giixjs9c`. The base and RDKit runs had 16 and three optional skips respectively. The browser suite passed 28 tests. Independent scientific review remains pending.
