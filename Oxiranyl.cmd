@echo off
setlocal
cd /d "%~dp0"
if not exist "build\native-target\release\oxiranyl.exe" (
    call "Build Oxiranyl.cmd"
    if errorlevel 1 (
        pause
        exit /b 1
    )
)
start "" "%~dp0build\native-target\release\oxiranyl.exe"
