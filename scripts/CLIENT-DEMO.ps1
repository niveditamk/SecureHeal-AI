$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "=== SecureHeal-AI Client Demonstration Readiness & Walkthrough ===" -ForegroundColor Cyan

$BackendHealth = Invoke-RestMethod -Uri "http://127.0.0.1:8000/health" -TimeoutSec 3 -ErrorAction SilentlyContinue
$DemoHealth = Invoke-RestMethod -Uri "http://127.0.0.1:8080/health" -TimeoutSec 3 -ErrorAction SilentlyContinue

if (-not $BackendHealth -or -not $DemoHealth) {
    Write-Host "Starting required services first..." -ForegroundColor Yellow
    & (Join-Path $PSScriptRoot "START-ALL.ps1")
    Start-Sleep -Seconds 4
    $BackendHealth = Invoke-RestMethod -Uri "http://127.0.0.1:8000/health" -TimeoutSec 5
    $DemoHealth = Invoke-RestMethod -Uri "http://127.0.0.1:8080/health" -TimeoutSec 5
}

Write-Host "[OK] Backend API: $($BackendHealth.status) (v$($BackendHealth.version))" -ForegroundColor Green
Write-Host "[OK] Demo App   : $($DemoHealth.status) (db_connected=$($DemoHealth.db_connected))" -ForegroundColor Green

# Authenticate as Developer & Reviewer for reproducible live demo
$DevLogin = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/auth/login" -ContentType "application/json" -Body '{"username":"developer","password":"Dev@SecureHeal1!"}'
$RevLogin = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/auth/login" -ContentType "application/json" -Body '{"username":"reviewer","password":"Reviewer@SecureHeal1!"}'
$DevH = @{ Authorization = "Bearer $($DevLogin.access_token)" }
$RevH = @{ Authorization = "Bearer $($RevLogin.access_token)" }

$Apps = (Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/applications" -Headers $DevH).applications
$DemoApp = $Apps | Where-Object { $_.local_project_id -eq "python-fastapi-demo" } | Select-Object -First 1

Write-Host "[STEP 1-4] Triggering controlled fault on $($DemoApp.name)..." -ForegroundColor Cyan
$FaultRes = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/applications/$($DemoApp.id)/fault/inject" -Headers $DevH -ContentType "application/json" -Body '{"fault_type":"db_failure"}'
Write-Host "  Monitoring status=$($FaultRes.monitoring_probe.status), Incident=$($FaultRes.monitoring_probe.created_incident_code)"

Write-Host "[STEP 5-10] Running 6-agent investigation & independent replica verification..." -ForegroundColor Cyan
$DemoInc = "DEMO-" + (Get-Date -Format "HHmmss")
$RunRes = Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/incidents/$DemoInc/run" -Headers $DevH -ContentType "application/json" -Body '{"service_name":"python-fastapi-target","language":"python","classification":"sql_injection","allow_deterministic_demo_fallback":true}'
Write-Host "  Workflow status=$($RunRes.status), Eligible candidates=$($RunRes.eligible_count)"

Write-Host "[STEP 11-14] Clearing fault & presenting approval package in dashboard..." -ForegroundColor Cyan
Invoke-RestMethod -Method Post -Uri "http://127.0.0.1:8000/api/applications/$($DemoApp.id)/fault/clear" -Headers $DevH | Out-Null

Write-Host "`n=== Demonstration URLs ===" -ForegroundColor Green
Write-Host "  React Dashboard : http://127.0.0.1:5173"
Write-Host "  Swagger OpenAPI : http://127.0.0.1:8000/docs"
Write-Host "  Demo Application: http://127.0.0.1:8080/health"
Start-Process "http://127.0.0.1:5173/approvals"
