param(
    [string]$CommitMessage = "",
    [switch]$SkipTests
)

$ErrorActionPreference = "Stop"
$Root = Split-Path -Parent $PSScriptRoot
Set-Location $Root

$VenvPy = Join-Path $Root ".venv\Scripts\python.exe"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  SecureHeal-AI GitHub Sync" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan

# 1. Verify git repository & origin remote
$RemoteUrl = git remote get-url origin 2>$null
if (-not $RemoteUrl) { throw "No 'origin' remote found." }
$Branch = git branch --show-current
if (-not $Branch) { throw "Detached HEAD — checkout a branch before syncing." }
Write-Host "Repository : $RemoteUrl"
Write-Host "Branch     : $Branch"

# 2. Fetch remote state & check divergence
git fetch origin $Branch
if ($LASTEXITCODE -ne 0) { throw "git fetch failed. Check GitHub authentication or network connectivity." }

$AheadBehind = git rev-list --left-right --count "HEAD...origin/$Branch" 2>$null
if ($AheadBehind) {
    $parts = ($AheadBehind.Trim()) -split "\s+"
    if ($parts.Count -ge 2 -and [int]$parts[1] -gt 0) {
        Write-Host "WARNING: Remote branch origin/$Branch has $($parts[1]) commit(s) not present locally." -ForegroundColor Yellow
        Write-Host "Run 'git pull --rebase origin $Branch' and resolve any conflicts before pushing." -ForegroundColor Yellow
        exit 1
    }
}

# 3. Detect pending source changes before running checks
$PendingChanges = git status --porcelain
if (-not $PendingChanges) {
    $LocalOnly = git rev-list --count "origin/$Branch..HEAD"
    if ([int]$LocalOnly -eq 0) {
        Write-Host "Local repository and origin/$Branch are already synchronized. No commit created." -ForegroundColor Green
        exit 0
    }
    Write-Host "Working tree clean, pushing $LocalOnly pending local commit(s) to origin/$Branch..." -ForegroundColor Yellow
}

# 4. Run automated verification unless explicitly skipped
if (-not $SkipTests) {
    if (-not (Test-Path $VenvPy)) {
        throw "Python virtual environment not found at $VenvPy. Run FIRST-SETUP.bat first."
    }
    Write-Host "`n[Verify 1/4] Python bytecode compilation..." -ForegroundColor Cyan
    & $VenvPy -m compileall -q secureheal
    if ($LASTEXITCODE -ne 0) { throw "Python compileall failed. Sync aborted." }

    Write-Host "[Verify 2/4] Ruff lint & format checks..." -ForegroundColor Cyan
    & $VenvPy -m ruff check secureheal/ tests/
    if ($LASTEXITCODE -ne 0) { throw "Ruff lint failed. Fix errors before syncing." }
    & $VenvPy -m ruff format --check secureheal/ tests/
    if ($LASTEXITCODE -ne 0) { throw "Ruff format check failed. Run 'ruff format secureheal/ tests/' first." }

    Write-Host "[Verify 3/4] Mypy type check..." -ForegroundColor Cyan
    & $VenvPy -m mypy secureheal/ --ignore-missing-imports
    if ($LASTEXITCODE -ne 0) { throw "Mypy failed. Fix type errors before syncing." }

    Write-Host "[Verify 4/4] Backend pytest & frontend build..." -ForegroundColor Cyan
    & (Join-Path $PSScriptRoot "RUN-TESTS.ps1")
    if ($LASTEXITCODE -ne 0) { throw "Tests or frontend build failed. Sync aborted." }
}

if ($PendingChanges) {
    # 5. Stage intended source changes only (.gitignore excludes secrets, venv, runtime_data, node_modules)
    git add -A

    $Staged = git diff --cached --name-only
    if (-not $Staged) {
        Write-Host "Nothing staged after filtering. Working tree matches HEAD." -ForegroundColor Green
        exit 0
    }

    # Double-check no forbidden secret, binary, or generated files are added or modified (allow deletions cleanup)
    $AddedOrModified = git diff --cached --name-only --diff-filter=ACMR
    $ProtectedPattern = "(^|/)(\.env($|\.(?!example$).*))|\.(key|pem|pfx|db|sqlite|sqlite3|zip|exe|dll|pyd|tsbuildinfo|log)$|^(runtime_data|private_credentials|temporary_artifacts|\.venv|venv)/|(^|/)node_modules/"
    foreach ($file in $AddedOrModified) {
        if ($file -match $ProtectedPattern) {
            git reset HEAD -- $file | Out-Null
            throw "Blocked staging of protected or generated file: $file"
        }
    }

    # Verify diff formatting (conflict markers / broken whitespace errors)
    git diff --cached --check | Out-Null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "WARNING: git diff --cached --check reported trailing whitespace or conflict markers." -ForegroundColor Yellow
    }

    if (-not $CommitMessage) {
        $FileCount = ($Staged | Measure-Object).Count
        $Timestamp = Get-Date -Format "yyyy-MM-dd HH:mm"
        $CommitMessage = "chore: sync $FileCount verified file(s) ($Timestamp)"
    }

    Write-Host "`n[Staged Files]" -ForegroundColor Yellow
    git diff --cached --stat

    # 6. Commit verified changes (never create empty/duplicate commits)
    git commit -m $CommitMessage
    if ($LASTEXITCODE -ne 0) { throw "git commit failed." }
}

# 7. Push to authorized upstream (never force push)
Write-Host "`n[Pushing to origin/$Branch]" -ForegroundColor Cyan
git push origin $Branch
if ($LASTEXITCODE -ne 0) { throw "git push failed." }

# 8. Post-push remote verification
git fetch origin $Branch
$LocalSha = (git rev-parse HEAD).Trim()
$RemoteSha = (git rev-parse "origin/$Branch").Trim()

Write-Host "`n[Remote Synchronization Verified]" -ForegroundColor Green
Write-Host "Local HEAD  : $LocalSha"
Write-Host "Remote HEAD : $RemoteSha"
if ($LocalSha -ne $RemoteSha) {
    throw "Post-push SHA mismatch between HEAD and origin/$Branch!"
}
git log -1 --oneline
git status -sb
