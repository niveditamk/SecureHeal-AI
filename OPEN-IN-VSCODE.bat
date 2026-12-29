@echo off
setlocal
set "ROOT=%~dp0"
cd /d "%ROOT%"

where code >nul 2>nul
if %errorlevel%==0 (
    code --new-window "%ROOT%"
    exit /b 0
)

set "VSCODE_BIN=%LocalAppData%\Programs\Microsoft VS Code\Code.exe"
if exist "%VSCODE_BIN%" (
    start "" "%VSCODE_BIN%" --new-window "%ROOT%"
    exit /b 0
)

set "VSCODE_SYS=C:\Program Files\Microsoft VS Code\Code.exe"
if exist "%VSCODE_SYS%" (
    start "" "%VSCODE_SYS%" --new-window "%ROOT%"
    exit /b 0
)

echo Microsoft Visual Studio Code was not found in PATH or standard locations.
pause
exit /b 1
