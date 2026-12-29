# Installation, Windows Setup, VS Code Automation, GitHub Sync & Terminal Guides

## Prerequisites (Windows 11)
- Python 3.11+ (`.venv` managed automatically by `FIRST-SETUP.bat`)
- Node.js 20+ & npm (`frontend/`)
- Git (`origin` connected to GitHub)
- Microsoft Visual Studio Code
- Optional: Docker Desktop (for container isolation mode; `isolated_test_replica` activates automatically when Docker daemon is stopped)

## Quick Start
1. Double-click `FIRST-SETUP.bat` (or run `.\scripts\FIRST-SETUP.ps1`) to create `.venv`, install Python & React dependencies, copy `.env` if absent, and run `alembic upgrade head`.
2. Double-click `OPEN-IN-VSCODE.bat` (or run `code --new-window .`).
3. On folder open (once workspace trust is granted), `SecureHeal: Start All` automatically launches the **10 integrated terminals**:
   - `01 - SYSTEM CHECK` (`scripts/CHECK-STATUS.ps1`)
   - `02 - DATABASE` (`python -m alembic upgrade head`)
   - `03 - BACKEND API` (`uvicorn secureheal.main:app --reload --host 127.0.0.1 --port 8000`)
   - `04 - FRONTEND` (`npm run dev` on port `5173`, opens browser automatically)
   - `05 - AI AGENTS` (`python -m secureheal.cli logs --component agents --follow`)
   - `06 - DEMO APPLICATION` (`uvicorn target_services.python_fastapi.app.main:app --reload --host 127.0.0.1 --port 8080`)
   - `07 - LIVE MONITORING` (`python -m secureheal.cli monitor --follow`)
   - `08 - DIGITAL TWIN` (`python -m secureheal.cli twin-status --follow`)
   - `09 - AUTOMATED TESTING` (`scripts/RUN-TESTS.ps1`)
   - `10 - GITHUB STATUS` (`git status`, `git remote -v`, `git branch --show-current`, `git log -5 --oneline`)

## Keyboard Shortcuts & CLI Scripts
- `Ctrl + Shift + B`: Runs default build task (`SecureHeal: Start All`)
- `F5`: Launches debugger for FastAPI Backend, Demo App, or Pytest (`launch.json`)
- `START-ALL.bat` / `STOP-ALL.bat` / `RUN-TESTS.bat`
- `scripts/GITHUB-SYNC.ps1`: Runs verification tests, enforces `.gitignore` secret protection, commits intended source files, and pushes to `origin/main` without force pushing.
