# SecureHeal-AI — Test Results Log

## Final Verification Run (2026-12-29)

- **Backend & E2E Test Suite:**
  - Command: `.\.venv\Scripts\python.exe -m pytest tests/ -v --cov=secureheal --cov-report=term-missing`
  - Result: **53 passed, 0 failed, 0 skipped** in `74.39s` (`57%` statement coverage across `secureheal/`).
  - Covers:
    - Unit & Contract tests (`test_evidence_and_analysis.py`, `test_governance.py`, `test_offline_dashboard.py`, `test_orchestrator.py`, `tests/agents/test_agents_contracts.py`)
    - Auth & 5-Role RBAC (`tests/api/test_auth_and_rbac.py`)
    - Digital Twin, 13-Stage Independent Verification, NetworkX KG, RAG Memory, Risk Engine, 20-Scenario Experiments (`tests/integration/test_twin_verification_and_experiments.py`)
    - Mandatory E2E Workflows 1, 3, 4, and 6 (`tests/api/test_api_and_persistence.py`)
- **Frontend Build & Typecheck:**
  - Command: `cd frontend; npm run build` (`tsc -b && vite build`)
  - Result: **0 TypeScript errors**, built `frontend/dist/` in `4.13s`.
- **FastAPI OpenAPI & Readiness Check:**
  - `/health`: `200 OK`
  - `/ready`: `ready: True`, `database: sqlite`, `59` `/api/*` endpoints across 26 routers.
