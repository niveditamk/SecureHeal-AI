param(
    [string]$CommitMessage = "chore: sync verified SecureHeal-AI milestone",
    [switch]$SkipTests
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

Write-Host "=== SecureHeal-AI GitHub Milestone Sync ===" -ForegroundColor Cyan

# 1. Verify git repository & origin remote
$RemoteUrl = git remote get-url origin 2>$null
if (-not $RemoteUrl) { throw "No 'origin' remote found." }
$Branch = git branch --show-current
if (-not $Branch) { throw "Detached HEAD — checkout a branch before syncing." }
Write-Host "Repository : $RemoteUrl"
Write-Host "Branch     : $Branch"

# 2. Fetch remote state & check divergence
git fetch origin $Branch
$AheadBehind = git rev-list --left-right --count "HEAD...origin/$Branch" 2>$null
if ($AheadBehind) {
    $parts = $AheadBehind -split "\s+"
    if ([int]$parts[1] -gt 0) {
        Write-Host "WARNING: Remote branch origin/$Branch has $($parts[1]) commit(s) not present locally." -ForegroundColor Yellow
        Write-Host "Run 'git pull --rebase origin $Branch' and resolve any conflicts before pushing." -ForegroundColor Yellow
        exit 1
    }
}

# 3. Run automated verification unless explicitly skipped
if (-not $SkipTests) {
    & (Join-Path $PSScriptRoot "RUN-TESTS.ps1")
}

# 4. Stage intended source changes only (gitignore protects secrets, venv, runtime_data, node_modules)
git add -A

# Double-check no forbidden secret or runtime files were staged
$Staged = git diff --cached --name-only
if (-not $Staged) {
    Write-Host "Nothing new to commit. Working tree matches index." -ForegroundColor Green
    exit 0
}
foreach ($file in $Staged) {
    if ($file -match "^\.env$|\.key$|\.pem$|\.pfx$|\.db$|\.sqlite|^runtime_data/|node_modules/|\.venv/") {
        git reset HEAD $file | Out-Null
        throw "Blocked staging of protected file: $file"
    }
}

Write-Host "`n[Staged Files]" -ForegroundColor Yellow
git diff --cached --stat

# 5. Commit and push to authorized upstream (never force push)
git commit -m $CommitMessage
git push origin $Branch

Write-Host "`n[Remote Verification]" -ForegroundColor Green
git log -1 --oneline
git status -sb
