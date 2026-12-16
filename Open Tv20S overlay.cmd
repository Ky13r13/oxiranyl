@echo off
setlocal
set "pymol=%LOCALAPPDATA%\Oxiranyl\pymol-313\Scripts\pythonw.exe"
set "scene=%~dp0build\CP17-1\Tv20S-CP17.pse"
if not exist "%pymol%" goto missing
if not exist "%scene%" goto missing
start "" "%pymol%" -m pymol -q "%scene%"
exit /b 0
:missing
echo The isolated PyMOL viewer or Tv20S session is missing. See docs\guide.md.
pause
exit /b 1
