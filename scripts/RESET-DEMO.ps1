$ErrorActionPreference = "Continue"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "Resetting SecureHeal-AI demo workspace and runtime state..." -ForegroundColor Cyan
& (Join-Path $PSScriptRoot "STOP-ALL.ps1")

$DemoWs = Join-Path $Root "runtime_data\demo_workspace"
if (Test-Path $DemoWs) { Remove-Item -Recurse -Force $DemoWs }
$Twins = Join-Path $Root "runtime_data\twins"
if (Test-Path $Twins) { Remove-Item -Recurse -Force $Twins }

$Src = Join-Path $Root "target_services\python_fastapi"
if (Test-Path $Src) {
    Copy-Item -Recurse -Force $Src (Join-Path $DemoWs "python_fastapi")
}
Write-Host "Demo workspace restored to clean baseline." -ForegroundColor Green
