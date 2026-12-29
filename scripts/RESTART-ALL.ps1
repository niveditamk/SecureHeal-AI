$Root = Split-Path -Parent $PSScriptRoot
& (Join-Path $PSScriptRoot "STOP-ALL.ps1")
Start-Sleep -Seconds 1
& (Join-Path $PSScriptRoot "START-ALL.ps1")
