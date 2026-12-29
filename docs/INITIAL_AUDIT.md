# SecureHeal-AI — Initial Codebase & Architecture Audit (Phase 0)

**Audit Date:** 2026-12-29  
**Workspace:** `c:\Users\nived\OneDrive\Desktop\SecureHeal-AI`  
**Git Remote:** `origin` → `https://github.com/niveditamk/SecureHeal-AI.git` (Branch: `main`, HEAD: `fea0f24`)

---

## 1. Environment & Toolchain Verification

| Component | Observed Status | Details |
|-----------|----------------|---------|
| Python (`.venv`) | `VERIFIED` (Host) | Python `3.13.14` in `.venv` (WindowsApps Python 3.13 base). All 36 baseline tests pass on host. |
| System Python 3.11 | `VERIFIED` | `C:\Users\nived\AppData\Local\Programs\Python\Python311\python.exe` (`Python 3.11.9`). |
| Node.js & npm | `VERIFIED` | Node `v24.18.1`, npm `11.16.0`. |
| Git | `VERIFIED` | Existing repo on `main`, tracking `origin/main`. Uncommitted user changes in `secureheal/dashboard/app.py`, `offline_store.py`, `.streamlit/`, `tests/test_offline_dashboard.py`. |
| Docker | `PARTIAL` | Docker CLI `29.10.1` installed; Docker Desktop Linux Engine daemon not running (`open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified`). |
| VS Code CLI | `VERIFIED` | `C:\Users\nived\AppData\Local\Programs\Microsoft VS Code\bin\code.cmd` present. |
| PostgreSQL (5432) | `PARTIAL` | Not running locally on port 5432; SQLite fallback required for local dev/demo. |
| `.env` | `PARTIAL` | Present with `OPENAI_API_KEY` (len 23), `GOOGLE_API_KEY` (len 24), `DATABASE_URL` pointing to Postgres. |

---

## 2. Module-by-Module Code Audit

### 2.1 Configuration & Entry Point (`secureheal/config.py`, `secureheal/main.py`)
- **Status:** `PARTIAL`
- **Findings:**
  - `main.py` connects unconditionally to PostgreSQL via `settings.DATABASE_URL` during `lifespan` (`create_all`); backend fails to start if PostgreSQL is offline.
  - Missing `/ready` readiness endpoint, structured logging configuration, JWT/auth settings, CORS configuration, and Alembic migration integration.
  - No CLI entry point (`secureheal/cli.py`) for terminal log streaming, monitoring, or status checks.

### 2.2 Database Layer (`secureheal/db/models.py`, `secureheal/db/session.py`)
- **Status:** `PARTIAL` (Models defined, disconnected from API & workflow)
- **Findings:**
  - Only 6 ORM tables exist (`incidents`, `evidence`, `root_cause_hypotheses`, `candidate_patches`, `verification_results`, `approval_records`).
  - Uses `sqlalchemy.dialects.postgresql.UUID` and `Enum` types that break cross-compatibility with SQLite local development.
  - **Disconnected:** `secureheal/api/routes.py` uses in-memory dictionaries (`_incidents`, `_pipeline_results`) instead of SQLAlchemy sessions. Restarting the backend loses all state.
  - No Alembic migration environment (`alembic.ini`, `alembic/`).
  - Missing 19 required tables (`users`, `applications`, `application_environments`, `agent_executions`, `dependencies`, `digital_twins`, `approval_requests`, `deployments`, `rollback_points`, `recovery_history`, `knowledge_memory`, `developer_feedback`, `audit_logs`, `evaluation_metrics`, `workflow_executions`, `notifications`, `model_configurations`, `experiment_runs`, `monitoring_metrics`).

### 2.3 Authentication & Authorization
- **Status:** `MISSING`
- **Findings:**
  - Zero user accounts, password hashing, JWT/session authentication, or RBAC (`Administrator`, `Developer`, `Reviewer`, `Researcher`, `Read-only Viewer`).
  - `POST /api/patches/{patch_id}/approve` trusts an arbitrary `reviewer` string from the JSON request body.

### 2.4 Application Registration & Real-Time Monitoring
- **Status:** `MISSING`
- **Findings:**
  - No application registry (`target_services` is static on disk).
  - No live CPU, RAM, latency, request count, error rate, or health polling loop.
  - `secureheal/evidence/telemetry.py` line 121 has a bug: `extract_anomalies` passes hardcoded `{"resourceSpans": []}` instead of `telemetry.traces`.
  - No credential redaction filter before storing evidence or sending prompts to LLMs.

### 2.5 Six AI Agents (`secureheal/agents/*.py`)
- **Status:** `IMPLEMENTED_BUT_UNVERIFIED` / `PARTIAL`
- **Findings:**
  - All 6 agent classes and `BaseAgent` exist and import cleanly.
  - **Bugs & Gaps:**
    - `RepairGenerationAgent.execute()` checks `if state.get("current_phase") == "repair_generation": retry_count += 1`. When looping back from `verify_patches`, `current_phase` is `"patch_verification"`, so `retry_count` **never increments** — creating an infinite retry loop risk!
    - Agents use raw `json.loads(response.content)` without stripping markdown code fences or enforcing Pydantic output schemas.
    - No execution duration tracking, timeout handling, bounded LLM retry, or DB `agent_executions` persistence.
    - `PatchVerificationAgent` relies purely on LLM evaluation rather than running real tests.
    - `ContextIntelligenceAgent` does not invoke `treesitter.py`, `KnowledgeBase`, or the NetworkX graph.

### 2.6 LangGraph Orchestration (`secureheal/orchestrator/graph.py`, `state.py`)
- **Status:** `PARTIAL`
- **Findings:**
  - 7-node `StateGraph` compiles and passes unit routing tests (`tests/test_orchestrator.py`).
  - Missing durable checkpointing, pause/interrupt for human approval, isolated replica creation, independent verification execution, deployment, health monitoring, recovery validation, rollback, and knowledge memory update.

### 2.7 Knowledge Graph & RAG (`secureheal/knowledge/retrieval.py`, `secureheal/analysis/causal.py`)
- **Status:** `PARTIAL`
- **Findings:**
  - `CausalAnalyzer.build_evidence_graph` creates simple Python dicts (no NetworkX persistent graph, no full node/edge taxonomy).
  - `KnowledgeBase` initializes ChromaDB with 8 static CWE entries; no document ingestion/chunking/CRUD, no rejected-solution separation, no historical incident memory loop, no retrieval evaluation.

### 2.8 Parsers, Scanners, Verification & Repair (`parsers/treesitter.py`, `scanners/`, `verification/`, `repair/`)
- **Status:** `PARTIAL`
- **Findings:**
  - `treesitter.py` has multiple defects: `load_python_language()` calls removed `Language.build_library`, `parse_python_source()` references undefined `node_text_from_node`, `parse_java_source()` fails to set parser language. Always degrades to regex fallback.
  - `FunctionalVerifier` and `SecurityVerifier` perform static/AST/regex heuristics only — zero subprocess/pytest/HTTP test execution.
  - `semgrep.py` and `gitleaks.py` invoke external CLIs via `subprocess.run` (binaries not installed in current PATH; graceful fallback needed).

### 2.9 Governance, GitOps & Rollback (`governance/approval.py`, `governance/rollback.py`, `gitops/patch_manager.py`)
- **Status:** `PARTIAL` / `SIMULATED`
- **Findings:**
  - `RollbackManager.execute_rollback` and `verify_rollback` are **completely simulated** (in-memory dict flag + hardcoded `"passed"` response).
  - `PatchManager.apply_patch` has a `NoneType.replace` bug at line 242 when `diff_path` is `None`, mutates the active git repository directly instead of an isolated workspace/replica, and instantiates a local `RollbackManager()` that cannot be queried later.
  - Approval does not bind to a verified candidate hash/version or trigger controlled deployment.

### 2.10 Frontend & API (`secureheal/api/routes.py`, `secureheal/dashboard/app.py`)
- **Status:** `PARTIAL`
- **Findings:**
  - No React/TypeScript/Vite frontend exists.
  - Streamlit dashboard works in offline mode (`offline_store.py`), with hardcoded metrics charts in Tab 4 (`92%` precision, `88%` recall, static 12-month arrays, static CWE MTTR).
  - API lacks SSE/WebSocket real-time streaming, pagination, RBAC, and 20+ required endpoint groups.

### 2.11 Research Evaluation, VS Code, Scripts, Docs
- **Status:** `MISSING`
- **Findings:**
  - No research benchmark/experiment runner (`20` scenarios, baselines A/B/C vs proposed, 20 metrics, CSV/JSON export).
  - `.vscode/` contains only a 3-line `settings.json`; no `tasks.json`, `launch.json`, `extensions.json`.
  - No `scripts/*.ps1` or `*.bat` automation scripts.
  - No `docs/` engineering/academic documentation or IEEE manuscript draft.
  - Existing tests: 36 unit tests pass; no API, DB, E2E, auth, digital twin, or experiment tests.

---

## 3. Baseline Test Execution
- Command: `.\.venv\Scripts\python.exe -m pytest -v`
- Result: **36 passed** in `1.29s` (4 test files: `test_evidence_and_analysis.py`, `test_governance.py`, `test_offline_dashboard.py`, `test_orchestrator.py`).
- Python 3.11 syntax compile check (`py_compile`) across `secureheal/`, `target_services/`, `tests/`: **0 errors**.
