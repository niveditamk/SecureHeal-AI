$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$VenvPy = Join-Path $Root ".venv\Scripts\python.exe"
if (-not (Test-Path $VenvPy)) {
    Write-Host "Virtual environment missing. Running FIRST-SETUP.ps1..." -ForegroundColor Yellow
    & (Join-Path $PSScriptRoot "FIRST-SETUP.ps1")
}

New-Item -ItemType Directory -Force -Path (Join-Path $Root "runtime_data") | Out-Null
$PidFile = Join-Path $Root "runtime_data\service_pids.json"
$Pids = @{}

Write-Host "[1/4] Running database migrations..." -ForegroundColor Cyan
& $VenvPy -m alembic upgrade head

function Start-ManagedService {
    param([string]$Name, [int]$Port, [string]$Exe, [string[]]$ArgsList, [string]$WorkDir)
    $existing = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    if ($existing) {
        Write-Host "[$Name] Port $Port already active (skipping duplicate launch)." -ForegroundColor Yellow
        return $existing[0].OwningProcess
    }
    $proc = Start-Process -FilePath $Exe -ArgumentList $ArgsList -WorkingDirectory $WorkDir -PassThru -WindowStyle Minimized
    Write-Host "[$Name] Started (PID $($proc.Id)) on port $Port" -ForegroundColor Green
    return $proc.Id
}

Write-Host "[2/4] Starting FastAPI Backend (port 8000)..." -ForegroundColor Cyan
$Pids["backend"] = Start-ManagedService -Name "Backend" -Port 8000 -Exe $VenvPy -ArgsList @("-m", "uvicorn", "secureheal.main:app", "--host", "127.0.0.1", "--port", "8000") -WorkDir $Root

Write-Host "[3/4] Starting Demo Application (port 8080)..." -ForegroundColor Cyan
$Pids["demo_app"] = Start-ManagedService -Name "DemoApp" -Port 8080 -Exe $VenvPy -ArgsList @("-m", "uvicorn", "target_services.python_fastapi.app.main:app", "--host", "127.0.0.1", "--port", "8080") -WorkDir $Root

Write-Host "[4/4] Starting React Frontend (port 5173)..." -ForegroundColor Cyan
$Pids["frontend"] = Start-ManagedService -Name "Frontend" -Port 5173 -Exe "cmd.exe" -ArgsList @("/c", "npm", "run", "dev") -WorkDir (Join-Path $Root "frontend")

$Pids | ConvertTo-Json | Set-Content $PidFile

Start-Sleep -Seconds 3
Write-Host "`n=== SecureHeal-AI Running URLs ===" -ForegroundColor Green
Write-Host "  React Dashboard : http://127.0.0.1:5173"
Write-Host "  Backend API     : http://127.0.0.1:8000"
Write-Host "  Swagger Docs    : http://127.0.0.1:8000/docs"
Write-Host "  Demo Application: http://127.0.0.1:8080/health"
