# SecureHeal-AI — Master Implementation Plan

## Execution Order & Dependency Graph

1. **Phase 1 — Architecture & Stabilization**:
   - Upgrade `pyproject.toml` dependencies (`alembic`, `networkx`, `bcrypt`, `pyjwt`, `prometheus-client`, `psutil`, `python-multipart`, `pytest-cov`, `httpx`).
   - Refactor `secureheal/config.py` (centralized Pydantic settings, SQLite default + PostgreSQL support, JWT secrets, AI provider fallback chain: Gemini / OpenAI-compatible / Ollama, explicit `UNAVAILABLE` handling without silent fake AI).
   - Add structured logging, credential redaction utilities (`secureheal/core/redaction.py`), Prometheus metrics, `/health` & `/ready` endpoints, and `secureheal/cli.py`.
2. **Phase 2 — Persistent Database & Alembic**:
   - Expand `secureheal/db/models.py` to all 25 required tables with SQLite + PostgreSQL portable UUID/JSON/Enum types, FKs, indexes, and constraints.
   - Add `alembic/` migrations and `secureheal/db/repository.py` with pagination, filtering, search, transactions, and backup export.
3. **Phase 3 — Authentication & RBAC**:
   - Implement `secureheal/auth/` (bcrypt password hashing, JWT tokens, session expiration, 5 roles: `Administrator`, `Developer`, `Reviewer`, `Researcher`, `Read-only Viewer`, auth audit logging, default seeded accounts for local demo).
4. **Phase 4 — Application Registry & Live Monitoring**:
   - Implement `secureheal/monitoring/service.py` with real `psutil` + HTTP health/latency/error probes against registered local applications (starting with `target_services/python_fastapi` on port 8080/9001), incident deduplication, automatic incident creation, and credential redaction.
5. **Phase 5 & 6 — Six AI Agents & Full LangGraph Workflow**:
   - Upgrade all 6 agents with typed Pydantic I/O, duration/timestamps, bounded retries, timeout handling, DB audit logging, and live SSE events.
   - Fix `retry_count` loop bug in LangGraph, add SQLite/DB checkpointing, pause/resume for human approval, isolated replica creation, independent verification, controlled deployment, health validation, rollback, and knowledge memory update.
6. **Phase 7 & 8 — Knowledge Graph (NetworkX) & RAG Memory (ChromaDB + Local Fallback)**:
   - Implement `secureheal/knowledge/graph.py` (12 node types, 11 edge types, observed vs AI-inferred separation, JSON persistence, impact analysis, root-cause ranking).
   - Upgrade `secureheal/knowledge/retrieval.py` (ingestion, chunking, semantic search, rejected-solution store, policy isolation, duplicate prevention).
7. **Phase 9, 10 & 11 — Multi-Candidate Repair, Digital Twin & Real Independent Verification**:
   - Generate up to 3 candidates with weighted ranking (30/25/20/15/10) where failed mandatory gates block selection.
   - Implement `secureheal/twin/manager.py` (Docker container isolation when daemon available + isolated temporary workspace/process replica when Docker daemon is stopped, with resource limits and explicit labeling).
   - Implement `secureheal/verification/runner.py` (13-stage real verification: syntax, authorized boundaries, pytest/unittest execution, HTTP startup/health/API contract tests, security checks, performance comparison; zero-test rejection).
8. **Phase 12, 13, 14 & 15 — Explainable AI, Risk Engine, Human Approval, Controlled Deployment & Actual Rollback**:
   - Deterministic configurable risk engine + 12-question XAI decision report.
   - Authenticated human approval bound to candidate hash & app version; rejection blocks deployment.
   - Controlled deployment to isolated/registered demo workspace (`deployments` table, pre-deployment snapshot, build/start/health check) and real file/process/git rollback restoration + health/smoke verification.
9. **Phase 16 & 17 — Complete FastAPI API, SSE & 22-Page React/TypeScript/Vite Frontend**:
   - Implement all 26 `/api/*` endpoint groups + `/api/events` SSE stream.
   - Scaffold `frontend/` (React 18 + TypeScript + Vite + Tailwind CSS + React Router + Lucide + Recharts + React Flow + Monaco Editor) with all 22 working pages, light/dark modes, RBAC, and zero fake data.
   - Preserve Streamlit dashboard in `secureheal/dashboard/app.py` (removing hardcoded metrics in favor of real data).
10. **Phase 18 & 19 — Research Evaluation Engine & Comprehensive Testing**:
    - 20 synthetic failure scenarios, Baselines A/B/C vs Proposed comparison, 20 real metrics, CSV/JSON export.
    - Organized `tests/` suite covering unit, integration, API, auth, DB persistence, agents, LangGraph, monitoring, KG, RAG, twin, verification, governance, deployment, rollback, and all 6 mandatory E2E workflows.
11. **Phase 20–29 — VS Code 10-Terminal Automation, PowerShell/BAT Scripts, GitHub Sync, Docs, Final Audit & Source Zip**.
