# Windows 11 Setup & Startup Scripts

## Automated Batch & PowerShell Entry Points
- `FIRST-SETUP.bat` -> `scripts/FIRST-SETUP.ps1`: Validates Python, Node.js, npm, Git; creates `.venv`; installs `.[dev]` and `frontend/node_modules`; initializes `.env` from `.env.example` if absent; runs `alembic upgrade head`.
- `OPEN-IN-VSCODE.bat`: Locates `code` / `Code.exe` and opens the existing `SecureHeal-AI` workspace (`code --new-window .`).
- `START-ALL.bat` -> `scripts/START-ALL.ps1`: Checks port availability (`8000`, `8080`, `5173`) to avoid duplicates and starts Backend API, Demo Application, and React Frontend.
- `STOP-ALL.bat` -> `scripts/STOP-ALL.ps1`: Stops only SecureHeal-AI managed processes while preserving database and configuration files.
- `RUN-TESTS.bat` -> `scripts/RUN-TESTS.ps1`: Runs `pytest tests/ -v --cov=secureheal` and `npm run build` in `frontend/`.
