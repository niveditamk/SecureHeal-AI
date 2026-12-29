# GitHub Milestone Synchronization Guide

`scripts/GITHUB-SYNC.ps1` synchronizes verified source changes to the existing `origin` remote (`https://github.com/niveditamk/SecureHeal-AI.git`, branch `main`).

## Safety Guarantees
1. Verifies `origin` remote and current branch before staging.
2. Fetches `origin/main` and aborts if remote has unpulled commits (never force-pushes or overwrites remote history).
3. Runs `scripts/RUN-TESTS.ps1` before committing (unless `-SkipTests` is explicitly passed after a fresh test run).
4. Verifies `.gitignore` protections and aborts if `.env`, `*.key`, `*.pem`, `*.db`, `runtime_data/`, `.venv/`, or `node_modules/` appear in staged files.
5. Commits intended source changes and pushes cleanly to `origin/main`.
