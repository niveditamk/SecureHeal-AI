# System Architecture

SecureHeal-AI follows a layered, modular architecture:

- **Presentation Layer (`frontend/` & `secureheal/dashboard/`):** 22-page React 18 + TypeScript + Vite + Tailwind CSS enterprise dashboard (with Monaco DiffEditor, React Flow Knowledge Graph, Recharts telemetry, light/dark modes, and SSE live updates), plus preserved Streamlit fallback.
- **API & Real-Time Layer (`secureheal/main.py`, `secureheal/api/`, `secureheal/core/events.py`):** FastAPI REST API across 26 endpoint groups (59 routes), JWT + 5-role RBAC, Prometheus `/metrics`, `/health`, `/ready`, and SSE `/api/events` with `Last-Event-ID` replay.
- **Orchestration & AI Layer (`secureheal/orchestrator/`, `secureheal/agents/`):** LangGraph `StateGraph` coordinating 6 specialized agents (`ThreatDetectionAgent`, `RootCauseAgent`, `ContextIntelligenceAgent`, `RepairGenerationAgent`, `PatchVerificationAgent`, `RecoveryGovernanceAgent`) with Gemini / OpenAI-compatible / Ollama support.
- **Knowledge & Analysis Layer (`secureheal/knowledge/`, `secureheal/analysis/`, `secureheal/parsers/`):** NetworkX Knowledge Graph, ChromaDB RAG memory, `CausalAnalyzer`, `EvidenceCorrelator`, and Python AST / Java parser.
- **Isolation, Verification & Recovery Layer (`secureheal/twin/`, `secureheal/verification/`, `secureheal/deployment/`, `secureheal/governance/`):** Isolated replica manager, 13-stage test runner, deterministic Risk Engine, hash-bound approval workflow, controlled demo deployment controller, and snapshot rollback manager.
- **Persistence Layer (`secureheal/db/`, `alembic/`):** 25-table portable SQLAlchemy ORM supporting PostgreSQL (`asyncpg`) with automatic local SQLite (`aiosqlite`) fallback and Alembic migrations.
