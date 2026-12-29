# Terminal Commands Reference

```powershell
# System & CLI
.\.venv\Scripts\python.exe -m secureheal.cli status
.\.venv\Scripts\python.exe -m secureheal.cli logs --component agents --follow
.\.venv\Scripts\python.exe -m secureheal.cli monitor --follow
.\.venv\Scripts\python.exe -m secureheal.cli twin-status --follow

# Database
.\.venv\Scripts\python.exe -m alembic upgrade head

# Services
.\.venv\Scripts\python.exe -m uvicorn secureheal.main:app --reload --host 127.0.0.1 --port 8000
.\.venv\Scripts\python.exe -m uvicorn target_services.python_fastapi.app.main:app --reload --host 127.0.0.1 --port 8080
cd frontend; npm run dev

# Testing & Experiments
.\.venv\Scripts\python.exe -m pytest tests/ -v --cov=secureheal --cov-report=term-missing
.\scripts\RUN-EXPERIMENTS.ps1
```
