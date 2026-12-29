@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\RUN-TESTS.ps1"
if %errorlevel% neq 0 pause
