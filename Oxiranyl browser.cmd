@echo off
cd /d "%~dp0"
if exist "%LOCALAPPDATA%\Oxiranyl\rdkit-313\Scripts\python.exe" (
    "%LOCALAPPDATA%\Oxiranyl\rdkit-313\Scripts\python.exe" -m oxiranyl gui
) else if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" -m oxiranyl gui
) else (
    python -m oxiranyl gui
)
if errorlevel 1 pause
