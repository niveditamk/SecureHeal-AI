# Testing Report

## Verified Automated Test Execution (Post-Final-Edit)
- **Command:** `.\.venv\Scripts\python.exe -m pytest tests/ -v --cov=secureheal --cov-report=term-missing`
- **Result:** **53 passed, 0 failed, 0 skipped** in `74.39s` (`57%` overall statement coverage; `100%` on `db/models.py`, `orchestrator/state.py`, `evidence/models.py`, `api/routes.py`, `97%` on `verification/security.py` and `repair/ranking.py`, `96%` on `core/redaction.py`, `91%` on `verification/runner.py` and `config.py`).
- **Frontend Production Build:** `cd frontend; npm run build` (`tsc -b && vite build`) — **0 errors**, built `dist/` in `4.13s`.

## Covered Test Suites
- `tests/test_evidence_and_analysis.py` (14 tests): Evidence collection, causal graphs, CWE constraints, security verifier.
- `tests/test_governance.py` (6 tests): Approval package, rollback point lifecycle.
- `tests/test_offline_dashboard.py` (6 tests): Offline store & light theme checks.
- `tests/test_orchestrator.py` (10 tests): State fields, conditional edges, LangGraph compile.
- `tests/agents/test_agents_contracts.py` (3 tests): Redaction, unavailable AI provider rejection, bounded retry counter.
- `tests/api/test_auth_and_rbac.py` (4 tests): 401 enforcement, login/logout revocation, Viewer RBAC block, password recovery.
- `tests/api/test_api_and_persistence.py` (4 tests): Mandatory E2E Workflows 1, 3, 4, and 6 (full heal + deploy, human rejection block, failed deploy automatic rollback restoration, backend restart DB persistence).
- `tests/integration/test_twin_verification_and_experiments.py` (6 tests): Broken-syntax & zero-test rejection, valid SQLi fix verification & ranking, NetworkX KG epistemic separation, RAG deduplication & deletion, Risk Engine + 12-question XAI, and 20-scenario Research Experiments + CSV export.
