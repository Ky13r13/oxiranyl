@echo off
setlocal
set "app=%LOCALAPPDATA%\Oxiranyl\pymol-313\Scripts\pythonw.exe"
set "session=%~dp0build\pymol-3\Oxiranyl.pse"
if not exist "%app%" goto missing
if not exist "%session%" goto missing
start "" "%app%" -m pymol -q "%session%"
exit /b
:missing
echo The local PyMOL environment or saved comparison is missing. See docs\guide.md.
pause
