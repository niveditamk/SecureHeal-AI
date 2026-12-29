$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
$PidFile = Join-Path $Root "runtime_data\service_pids.json"

Write-Host "Stopping SecureHeal-AI services..." -ForegroundColor Cyan

if (Test-Path $PidFile) {
    $Pids = Get-Content $PidFile -Raw | ConvertFrom-Json
    foreach ($prop in $Pids.PSObject.Properties) {
        $procId = $prop.Value
        if ($procId) {
            $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
            if ($p) {
                Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
                Write-Host "  Stopped $($prop.Name) (PID $procId)" -ForegroundColor Yellow
            }
        }
    }
    Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
}

# Clean up any project processes listening on SecureHeal ports (8000, 8080, 5173, 8501)
foreach ($port in @(8000, 8080, 5173, 8501)) {
    $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
    foreach ($c in $conns) {
        $proc = Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue
        if ($proc -and ($proc.ProcessName -match "python|uvicorn|node")) {
            Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue
            Write-Host "  Freed port $port ($($proc.ProcessName) PID $($c.OwningProcess))" -ForegroundColor Yellow
        }
    }
}
Write-Host "All SecureHeal-AI services stopped. Project data preserved." -ForegroundColor Green
