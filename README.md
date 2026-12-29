# SecureHeal-AI

> **An Explainable Multi-Agent AI Framework for Causal Root-Cause Analysis, Security-Constrained Automated Program Repair, and Human-Verified Self-Healing of Cloud-Native Applications and APIs**

---

## Project Overview

**SecureHeal-AI** is an end-to-end security remediation and software reliability operations platform that combines runtime observability, structural code intelligence, retrieval-augmented security memory, isolated replica validation, and strict human-in-the-loop governance.

When an incident or vulnerability is detected on a monitored service, SecureHeal-AI orchestrates six specialized agents over a shared typed LangGraph state (`SecureHealState`), verifies candidate fixes inside an isolated replica (`Digital Twin`), scores operational and security risk transparently, and enforces human approval before applying controlled deployments with automatic snapshot-backed rollback on health-check failure.

---

## Problem Statement

Conventional security scanners and automated patching pipelines suffer from three persistent limitations:

1. **Fragmented Triage:** Runtime logs, error spikes, dependency metadata, and source ASTs are evaluated in isolation, slowing causal root-cause identification.
2. **Unverified AI Patches:** Single-model code generators often hallucinate fixes, silently introduce new weaknesses, or break existing functional behavior.
3. **Unsafe Automation:** Blindly merging or deploying unverified patches risks production regressions and lacks auditable risk explanations or reversible rollback safeguards.

---

## Objectives

- Detect runtime anomalies and security threats across logs, traces, HTTP health probes, and static/API scanners with secret redaction before LLM exposure.
- Construct causal root-cause hypotheses backed by a NetworkX dependency and incident knowledge graph distinguishing **observed facts** from **AI-inferred hypotheses**.
- Retrieve verified repair patterns and avoid previously rejected pitfalls via ChromaDB RAG memory constrained by explicit CWE security rules.
- Validate every candidate fix in an isolated replica across **13 verification stages** (including syntax, security checks, target test execution, and health probing) with up to 3 bounded repair-verification retries.
- Enforce a deterministic **Risk Engine + Human Approval Gate** before deployment, paired with version-drift protection and snapshot-backed automatic rollback.
- Support reproducible academic benchmarking across controlled vulnerability scenarios and baselines (`Baseline A` manual NOT MEASURED, `Baseline B` single AI, `Baseline C` multi-agent without replica validation, and `Proposed System`).

---

## Key Implemented Features

- **React + TypeScript Operations Studio (`frontend/`):** Domain-rail & sub-tab navigation (`Overview`, `Services`, `Incidents`, `Changes`, `Recovery`, `Insights`), `Ctrl+K` Command Palette, Monaco diff/code inspector, React Flow dependency/knowledge graphs, Recharts experiment analytics, and Server-Sent Events (SSE) live updates.
- **FastAPI Control Plane (`secureheal/main.py` & `secureheal/api/`):** Async REST + SSE backend exposing 26 API router groups (`auth`, `users`, `applications`, `monitoring`, `incidents`, `evidence`, `agents`, `workflows`, `root_causes`, `kg`, `knowledge`, `repairs`, `candidates`, `twins`, `verification`, `approvals`, `deployments`, `rollback`, `recovery`, `metrics`, `experiments`, `audit`, `notifications`, `settings`, `events`, `feedback`) plus `/health`, `/ready`, and Prometheus `/metrics`.
- **Role-Based Access Control (`secureheal/auth/`):** JWT authentication + bcrypt hashing across 5 roles (`admin`, `reviewer`, `developer`, `researcher`, `viewer`).
- **Six-Agent LangGraph Pipeline (`secureheal/orchestrator/` & `secureheal/agents/`):** Bounded remediation workflow with persistent phase logs and secret redaction.
- **Dual Database & Migration Support (`secureheal/db/`, `alembic/`):** 25-table SQLAlchemy 2 async schema managed by Alembic (`alembic/versions/d3811cd32955_initial_25_tables.py`), supporting PostgreSQL primary databases and automatic local SQLite (`aiosqlite`) fallback.
- **Intentionally Vulnerable Target Workloads (`target_services/`):** FastAPI Python target and Spring Boot Java target covering 8 target vulnerability classes (`CWE-89`, `CWE-79`, `CWE-862`, `CWE-918`, `CWE-22`, `CWE-78`, `CWE-502`, `CWE-798`) strictly marked for isolated local/test use.
- **Reproducible Research Benchmarks (`secureheal/experiments/runner.py`):** 20 synthetic failure/recovery scenarios with CSV and JSON export (`scripts/RUN-EXPERIMENTS.ps1`).
- **Legacy Streamlit Fallback (`secureheal/dashboard/app.py`):** Retained for archival comparison alongside `docker-compose.yml`.

---

## Six-Agent Architecture & System Workflow

```mermaid
flowchart TB
    UI["React + TypeScript Operations Studio (Vite :5173)"] --> API["FastAPI Control Plane (:8000)"]
    API --> AUTH["JWT Auth & 5-Role RBAC"]
    API --> MON["Live Service Monitor (psutil + HTTP Probes)"]
    MON --> ORCH["LangGraph 6-Agent Orchestrator"]
    API --> ORCH
    ORCH --> KG["NetworkX Knowledge Graph"]
    ORCH --> RAG["ChromaDB Vector Memory"]
    ORCH --> TWIN["Digital Twin / Isolated Replica"]
    TWIN --> VER["13-Stage Independent Verifier"]
    ORCH --> GOV["Deterministic Risk Engine & Approval Gate"]
    GOV --> DEP["Controlled Deployment Controller"]
    DEP --> RB["Snapshot Rollback Manager"]
    API --> DB[("PostgreSQL / SQLite (25 Tables)")]
```

### Multi-Agent Remediation Pipeline

```mermaid
flowchart LR
    EV["Collected & Redacted Evidence"] --> A1["1. Threat Detection Agent"]
    A1 --> A2["2. Causal Root-Cause Agent"]
    A2 --> A3["3. Context Intelligence Agent (AST + KG + RAG)"]
    A3 --> A4["4. Repair Generation Agent (up to 3 candidates)"]
    A4 --> A5["5. Patch Verification Agent (Twin + 13 Stages)"]
    A5 -->|Failed & retries < 3| A4
    A5 -->|Passed| A6["6. Recovery Governance Agent (Risk + Rollback Plan)"]
    A6 --> GATE["Human Reviewer Approval Gate"]
    GATE -->|Approved| DEPLOY["Controlled Deployment & Health Check"]
    DEPLOY -->|Health Check Failed| ROLLBACK["Automatic Snapshot Rollback"]
```

| Agent | Module | Primary Responsibility |
|-------|--------|------------------------|
| **1. Threat Detection** | `secureheal/agents/threat_detection.py` | Correlates redacted telemetry, logs, and scans; classifies threat type, CWE ID, and severity |
| **2. Root Cause** | `secureheal/agents/root_cause.py` | Builds causal hypotheses and component attribution backed by evidence graphs |
| **3. Context Intelligence** | `secureheal/agents/context_intelligence.py` | Extracts AST structure, Knowledge Graph relations, and ChromaDB RAG historical patterns |
| **4. Repair Generation** | `secureheal/agents/repair_generation.py` | Generates CWE-constrained minimal patches (`<= 3` candidates) preserving API compatibility |
| **5. Patch Verification** | `secureheal/agents/patch_verification.py` | Runs 13-stage isolated replica validation and weighted ranking (`0.30/0.25/0.20/0.15/0.10`) |
| **6. Recovery Governance** | `secureheal/agents/recovery_governance.py` | Synthesizes risk summary, XAI justification, deployment strategy, and rollback checklist |

> Additional editable diagrams are catalogued in [docs/MERMAID_DIAGRAMS.md](docs/MERMAID_DIAGRAMS.md).

---

## Technology Stack

| Layer | Technologies |
|-------|--------------|
| **Frontend UI** | React 18, TypeScript 5.6, Vite 5, Tailwind CSS, React Router, `@xyflow/react`, `@monaco-editor/react`, Recharts, Lucide React |
| **Backend API** | Python 3.11+, FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2 (Async), Alembic, Prometheus Client, psutil |
| **AI & Orchestration** | LangGraph, LangChain, Google Gemini (`langchain-google-genai`), OpenAI (`langchain-openai`), Ollama |
| **Analysis & Security** | Python AST / Tree-sitter (`tree-sitter`), Semgrep integration, Gitleaks scanner, NetworkX Knowledge Graph, ChromaDB |
| **Databases** | PostgreSQL (`asyncpg` / `psycopg2-binary`), SQLite (`aiosqlite` fallback) |
| **Quality & CI** | Pytest, `pytest-asyncio`, `pytest-cov`, Ruff, Mypy, TypeScript (`tsc -b`), GitHub Actions |
| **Containers** | Docker, Docker Compose (`postgres`, `secureheal-backend`, `zap`, target apps) |

---

## Installation & Setup

### Prerequisites

- **Python** `>= 3.11` (CI runs Python `3.13`)
- **Node.js** `>= 20` and **npm** (for the React Operations Studio)
- **Git** (and optionally **GitHub CLI** `gh` for CI inspection)
- **Docker Desktop** (optional; enables full PostgreSQL / ZAP / container workflows)
- At least one LLM provider configured in `.env` (`GOOGLE_API_KEY`, `OPENAI_API_KEY`, or `MODEL_NAME=ollama/<model>`) for live LLM agent calls

### Windows One-Step Setup

1. Copy `.env.example` to `.env` (or let setup generate it) and configure your local keys/settings without committing `.env`:
   ```powershell
   .\FIRST-SETUP.bat
   ```
   Or directly via PowerShell:
   ```powershell
   .\scripts\FIRST-SETUP.ps1
   ```
2. Start all local services (Database migrations, FastAPI Backend, Demo Target App, React Frontend):
   ```powershell
   .\START-ALL.bat
   ```
3. Stop all running background services:
   ```powershell
   .\STOP-ALL.bat
   ```

### Manual Local Development

```powershell
# 1. Create and activate Python virtual environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# 2. Install backend + dev dependencies
pip install -e ".[dev]"

# 3. Configure environment and initialize database schema
copy .env.example .env
python -m alembic upgrade head

# 4. Run FastAPI backend (Terminal 1)
python -m uvicorn secureheal.main:app --reload --host 127.0.0.1 --port 8000

# 5. Run Demo Target Service (Terminal 2)
python -m uvicorn target_services.python_fastapi.app.main:app --reload --host 127.0.0.1 --port 8080

# 6. Install & run React Frontend (Terminal 3)
cd frontend
npm ci
npm run dev
```

### Docker Compose Stack

```bash
docker compose up --build
```

---

## VS Code Automatic Execution

Open the repository in Microsoft Visual Studio Code (or run `.\OPEN-IN-VSCODE.bat`). The workspace `.vscode/` configuration provides:

- **Launch Configurations (`.vscode/launch.json`, press `F5`):**
  - `SecureHeal: Debug FastAPI Backend`
  - `SecureHeal: Debug Demo Application`
  - `SecureHeal: Debug Pytest Suite`
- **Integrated Tasks (`.vscode/tasks.json`, Terminal -> Run Task):**
  - `SecureHeal: Start All` (configured with `runOn: folderOpen` when automatic tasks are allowed)
  - `SecureHeal: System Check` / `SecureHeal: Project Health Check`
  - `SecureHeal: Start Database`, `SecureHeal: Start Backend`, `SecureHeal: Start Frontend`, `SecureHeal: Start Demo Application`
  - `SecureHeal: Run Tests`, `SecureHeal: Run Experiments`, `SecureHeal: Restart All`
  - `SecureHeal: GitHub Status` and `SecureHeal: GitHub Sync` (`scripts/GITHUB-SYNC.ps1`)

---

## Application URLs

| Service | Local URL |
|---------|-----------|
| **React Operations Studio** | `http://127.0.0.1:5173` |
| **FastAPI Backend API** | `http://127.0.0.1:8000` |
| **Interactive Swagger Docs** | `http://127.0.0.1:8000/docs` |
| **Health & Readiness Probes** | `http://127.0.0.1:8000/health`, `http://127.0.0.1:8000/ready` |
| **Prometheus Metrics** | `http://127.0.0.1:8000/metrics` |
| **Python Demo Target App** | `http://127.0.0.1:8080/health` |

---

## Testing & Verification Commands

```powershell
# Compile check
.\.venv\Scripts\python.exe -m compileall -q secureheal

# Lint, format & static types (matches GitHub Actions ci.yml)
.\.venv\Scripts\python.exe -m ruff check secureheal/ tests/
.\.venv\Scripts\python.exe -m ruff format --check secureheal/ tests/
.\.venv\Scripts\python.exe -m mypy secureheal/ --ignore-missing-imports

# Backend unit & integration tests with coverage
.\.venv\Scripts\python.exe -m pytest tests/ -v --cov=secureheal --cov-report=term-missing

# Frontend TypeScript & Vite production build
cd frontend
npm run build
```

All-in-one PowerShell runner:

```powershell
.\RUN-TESTS.bat
```

---

## Research Methodology

1. **Ground-Truth & Baseline Design:** Evaluates controlled synthetic failure/repair scenarios across 4 baselines defined in `secureheal/experiments/runner.py`:
   - `baseline_a`: Manual developer repair (**never fabricated** — reports `NOT_MEASURED` unless recorded externally)
   - `baseline_b`: Single AI model repair
   - `baseline_c`: Multi-agent repair without isolated replica validation
   - `proposed`: Multi-agent + causal evidence + RAG + isolated replica + human approval
2. **Real Execution Components:** Uses actual isolated workspace cloning, 13-stage verification (`compileall`, AST checks, functional/regression test runs, health probing), ChromaDB retrieval, and rollback verification rather than mock numbers.
3. **Evaluation Metrics:** Detection precision/recall, root-cause accuracy, verified repair success rate, security regression prevention rate, MTTD/MTTR timings, and token/cost telemetry.

---

## Project Folder Structure

```text
SecureHeal-AI/
├── .github/workflows/ci.yml      # GitHub Actions (Ruff, Mypy, Pytest, Docker Build)
├── .vscode/                      # VS Code tasks, launch configs, settings, extensions
├── alembic/                      # Alembic migrations (d3811cd32955_initial_25_tables.py)
├── docs/                         # Technical documentation, architecture & Mermaid diagrams
├── frontend/                     # React + TypeScript + Tailwind Operations Studio
│   ├── public/                   # Static SVG favicon & assets
│   └── src/
│       ├── api/                  # Typed REST client
│       ├── components/           # Branding, layout, top navigation, command palette, UI primitives
│       ├── context/              # AuthContext
│       └── pages/                # 14 domain modules (overview, services, incidents, repairs, etc.)
├── scripts/                      # PowerShell automation (FIRST-SETUP, START-ALL, RUN-TESTS, GITHUB-SYNC)
├── secureheal/                   # Python core backend & multi-agent engine
│   ├── agents/                   # 6 specialized AI agents + BaseAgent
│   ├── analysis/                 # Causal hypothesis builder & evidence correlation
│   ├── api/                      # FastAPI routers (26 endpoint groups)
│   ├── auth/                     # JWT tokens, RBAC guards, seeded default users
│   ├── core/                     # Secret redaction, SSE event bus, structured logging
│   ├── dashboard/                # Offline deterministic fallback engine & legacy Streamlit app
│   ├── db/                       # 25 ORM models, repository layer, async session manager
│   ├── deployment/               # Version-drift-checked controlled deployment controller
│   ├── evidence/                 # Telemetry & multi-source evidence collectors
│   ├── experiments/              # 20-scenario academic evaluation runner & exporter
│   ├── gitops/                   # Patch application manager
│   ├── governance/               # Deterministic risk scoring, XAI, approval gate, rollback
│   ├── knowledge/                # NetworkX Knowledge Graph & ChromaDB RAG memory
│   ├── monitoring/               # Background psutil/HTTP service health monitor
│   ├── orchestrator/             # LangGraph workflow state & agent graph
│   ├── parsers/                  # Python AST & Java regex/Tree-sitter parsers
│   ├── repair/                   # CWE constraints, candidate generator, weighted ranker
│   ├── scanners/                 # Semgrep & Gitleaks wrappers
│   ├── twin/                     # Isolated replica sandbox manager
│   └── verification/             # 13-stage verification runner & security/functional checks
├── target_services/              # Intentionally vulnerable FastAPI & Spring Boot test targets
├── tests/                        # Unit, API, RBAC, agent contract, twin & experiment tests
├── vulnerability_cases/          # Curated vulnerability datasets (Python & Java)
├── Dockerfile                    # Multi-stage FastAPI container build
├── docker-compose.yml            # Full multi-service orchestration
└── pyproject.toml                # Package dependencies, Ruff, Mypy & Pytest settings
```

---

## Current Limitations

- **LLM Availability Required for Live AI Inference:** Without `GOOGLE_API_KEY`, `OPENAI_API_KEY`, or an active Ollama instance, live agent nodes fail cleanly with `ProviderUnavailableError` (explicitly preserving honesty rather than fabricating AI responses; deterministic offline/test scenarios remain testable).
- **Docker Daemon Dependency:** Container-level Digital Twin isolation falls back to isolated temporary replica workspaces when a local Docker daemon is unavailable.
- **Target Scope:** Out-of-the-box target workloads and parser/verifier pipelines focus primarily on Python (FastAPI) and Java (Spring Boot) patterns.
- **External Production Deploy Disabled by Default:** `ALLOW_EXTERNAL_PRODUCTION_DEPLOY` defaults to `False` for research and controlled-environment safety.

---

## Future Enhancements

- Native containerized OWASP ZAP & Semgrep streaming inside CI/CD pull-request checks.
- Expanded multi-language AST & test-runner support (TypeScript/Node.js and Go microservices).
- Automated frontend component & end-to-end Playwright test suite integrated into GitHub Actions.
- Canary traffic-splitting telemetry integration with Kubernetes / OpenTelemetry exporters.

---

## License

MIT — Research and controlled educational/authorized testing use only. Intentionally vulnerable targets inside `target_services/` must never be deployed to production.
