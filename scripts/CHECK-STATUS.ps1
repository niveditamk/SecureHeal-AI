param()
$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  SecureHeal-AI System Check" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ("Timestamp : " + (Get-Date -Format "yyyy-MM-dd HH:mm:ss"))
Write-Host ("Workspace : " + $Root)

Write-Host "`n[Versions]" -ForegroundColor Yellow
python --version
node --version
npm --version
git --version
docker --version

$VenvPy = Join-Path $Root ".venv\Scripts\python.exe"
if (Test-Path $VenvPy) {
    Write-Host ("`n[Venv] Active: " + (& $VenvPy --version)) -ForegroundColor Green
} else {
    Write-Host "`n[Venv] Missing .venv — run FIRST-SETUP.bat" -ForegroundColor Red
}

Write-Host "`n[Configuration Check]" -ForegroundColor Yellow
if (Test-Path (Join-Path $Root ".env")) { Write-Host "  .env present (secrets redacted)" -ForegroundColor Green } else { Write-Host "  .env missing (copy .env.example)" -ForegroundColor Yellow }
if (Test-Path $VenvPy) { & $VenvPy -m secureheal.cli status }

Write-Host "`n[Port Availability]" -ForegroundColor Yellow
foreach ($p in @(5173, 8000, 8080, 8501, 5432)) {
    $inUse = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue
    if ($inUse) { Write-Host ("  Port {0}: IN USE (PID {1})" -f $p, $inUse[0].OwningProcess) -ForegroundColor Green }
    else { Write-Host ("  Port {0}: FREE" -f $p) -ForegroundColor Gray }
}

Write-Host "`n[Git Status]" -ForegroundColor Yellow
git status --short
