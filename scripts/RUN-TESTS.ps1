$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$VenvPy = Join-Path $Root ".venv\Scripts\python.exe"
Write-Host "=== Running SecureHeal-AI Automated Test Suite ===" -ForegroundColor Cyan
& $VenvPy -m pytest tests/ -v --cov=secureheal --cov-report=term-missing
$PyExit = $LASTEXITCODE

Write-Host "`n=== Running Frontend TypeScript & Production Build Check ===" -ForegroundColor Cyan
Push-Location (Join-Path $Root "frontend")
npm run build
$FeExit = $LASTEXITCODE
Pop-Location

if ($PyExit -ne 0 -or $FeExit -ne 0) {
    exit 1
}
Write-Host "`nAll backend tests and frontend build checks PASSED." -ForegroundColor Green
