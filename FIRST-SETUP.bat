@echo off
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0scripts\FIRST-SETUP.ps1"
if %errorlevel% neq 0 pause
