@echo off
setlocal
cd /d "%~dp0"
set "CARGO_TARGET_DIR=%CD%\build\native-target"
set "TOOLS=%CD%\build\rust-tools"
set "CARGO_EXE=cargo.exe"
if exist "%TOOLS%\cargo\bin\cargo.exe" (
    set "CARGO_EXE=%TOOLS%\cargo\bin\cargo.exe"
    set "CARGO_HOME=%TOOLS%\cargo"
    set "RUSTUP_HOME=%TOOLS%\rustup"
    set "RUSTUP_TOOLCHAIN=stable-x86_64-pc-windows-gnu"
    set "CARGO_TARGET_X86_64_PC_WINDOWS_GNU_LINKER=%TOOLS%\rustup\toolchains\stable-x86_64-pc-windows-gnu\lib\rustlib\x86_64-pc-windows-gnu\bin\self-contained\x86_64-w64-mingw32-gcc.exe"
    set "PATH=%TOOLS%\gnu\mingw64\bin;%TOOLS%\cargo\bin;%PATH%"
    set "RUSTFLAGS=-C link-arg=-Wl,--no-insert-timestamp"
)
"%CARGO_EXE%" --version
if errorlevel 1 (
    echo Install Rust with a Windows linker first. See docs\native.md.
    exit /b 1
)
"%CARGO_EXE%" build --release --locked --manifest-path native\Cargo.toml
exit /b %errorlevel%
