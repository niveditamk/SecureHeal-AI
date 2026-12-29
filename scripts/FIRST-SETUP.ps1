$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "=== SecureHeal-AI First-Time Setup ===" -ForegroundColor Cyan

foreach ($cmd in @("python", "node", "npm", "git")) {
    if (-not (Get-Command $cmd -ErrorAction SilentlyContinue)) {
        throw "Required tool '$cmd' not found in PATH."
    }
}

$VenvPy = Join-Path $Root ".venv\Scripts\python.exe"
if (-not (Test-Path $VenvPy)) {
    Write-Host "Creating Python virtual environment..."
    python -m venv .venv
}

Write-Host "Installing Python dependencies..."
& $VenvPy -m pip install -e ".[dev]"

Write-Host "Installing frontend dependencies..."
Push-Location (Join-Path $Root "frontend")
npm install
Pop-Location

if (-not (Test-Path (Join-Path $Root ".env")) -and (Test-Path (Join-Path $Root ".env.example"))) {
    Copy-Item (Join-Path $Root ".env.example") (Join-Path $Root ".env")
    Write-Host "Created .env from .env.example" -ForegroundColor Yellow
}

Write-Host "Initializing database & running Alembic migrations..."
& $VenvPy -m alembic upgrade head

Write-Host "Setup complete!" -ForegroundColor Green
