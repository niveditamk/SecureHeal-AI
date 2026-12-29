# SecureHeal-AI — Requirements Traceability Matrix

| Req ID | Phase | Description | Status | Source File(s) | Test File(s) | Notes |
|--------|-------|-------------|--------|----------------|--------------|-------|
| REQ-00 | Phase 0 | Existing Project Audit & Tracking | VERIFIED | `docs/INITIAL_AUDIT.md`, `PROJECT_PROGRESS.md` | N/A | Completed baseline audit & 36 baseline tests |
| REQ-01 | Phase 1 | Centralized Config, Logging, Health & Readiness | PARTIAL | `secureheal/config.py`, `secureheal/main.py` | Planned | Needs SQLite fallback, `/ready`, redaction, CLI |
| REQ-02 | Phase 2 | 25-Table Persistent DB & Alembic Migrations | PARTIAL | `secureheal/db/models.py`, `secureheal/db/session.py` | Planned | Only 6 tables exist; disconnected from API |
| REQ-03 | Phase 3 | Auth, RBAC (5 Roles) & Protected Routes | MISSING | — | Planned | No auth module yet |
| REQ-04 | Phase 4 | App Registry & Real-Time Telemetry Monitoring | MISSING | `secureheal/evidence/collector.py`, `telemetry.py` | `tests/test_evidence_and_analysis.py` | Collector exists; live monitor loop missing |
| REQ-05 | Phase 5 | Six Typed AI Agents with Audit & Retries | IMPLEMENTED_BUT_UNVERIFIED | `secureheal/agents/*.py` | `test_agents.py` | Exists; needs schema enforcement, metrics, DB logging |
| REQ-06 | Phase 6 | Full LangGraph Orchestration & Checkpointing | PARTIAL | `secureheal/orchestrator/graph.py`, `state.py` | `tests/test_orchestrator.py` | Retry loop bug; needs approval interrupt & deploy/rollback nodes |
| REQ-07 | Phase 7 | NetworkX Knowledge Graph (12 Nodes / 11 Edges) | PARTIAL | `secureheal/analysis/causal.py` | `tests/test_evidence_and_analysis.py` | Basic dict graph only |
| REQ-08 | Phase 8 | RAG & Knowledge Memory (Verified vs Rejected) | PARTIAL | `secureheal/knowledge/retrieval.py` | Planned | ChromaDB CWE lookup only |
| REQ-09 | Phase 9 | Multi-Candidate Repair (Up to 3) & Weighted Ranking | PARTIAL | `secureheal/repair/generator.py`, `constraints.py` | `tests/test_evidence_and_analysis.py` | Single-patch flow in offline store; needs weighted ranking |
| REQ-10 | Phase 10 | Digital Twin & Isolated Replica Testing | MISSING | — | Planned | No twin manager yet |
| REQ-11 | Phase 11 | Independent 13-Stage Verification Runner | PARTIAL | `secureheal/verification/functional.py`, `security.py` | `tests/test_evidence_and_analysis.py` | Heuristic checks only; no real test execution |
| REQ-12 | Phase 12 | Explainable AI Report & Deterministic Risk Engine | PARTIAL | `secureheal/governance/approval.py` | `tests/test_governance.py` | Basic 3-level risk heuristic only |
| REQ-13 | Phase 13 | Authenticated Human-in-the-Loop Approval | PARTIAL | `secureheal/governance/approval.py`, `api/routes.py` | `tests/test_governance.py` | Unauthenticated; doesn't advance deployment |
| REQ-14 | Phase 14 | Controlled Demo Deployment & GitOps Isolation | PARTIAL | `secureheal/gitops/patch_manager.py` | Planned | Has NoneType bug; mutates active repo |
| REQ-15 | Phase 15 | Actual Pre-Deployment Snapshots & Rollback | PARTIAL | `secureheal/governance/rollback.py` | `tests/test_governance.py` | Currently simulated in-memory dict |
| REQ-16 | Phase 16 | 22-Page React + TypeScript + Vite Dashboard | MISSING | `secureheal/dashboard/app.py` (Streamlit) | `tests/test_offline_dashboard.py` | Streamlit exists with hardcoded metrics tab |
| REQ-17 | Phase 17 | 26 FastAPI Endpoint Groups & SSE Streaming | PARTIAL | `secureheal/api/routes.py` | Planned | Only 7 prototype endpoints |
| REQ-18 | Phase 18 | 20-Scenario Research Evaluation & Baselines | MISSING | `vulnerability_cases/` | Planned | Curated JSON cases exist; runner missing |
| REQ-19 | Phase 19 | Organized Test Suite & 6 Mandatory E2E Workflows | PARTIAL | `tests/` | 4 existing files (36 tests) | Needs full module + E2E coverage |
| REQ-20 | Phase 20–21 | VS Code Auto-Open, Settings & 10 Integrated Terminals | PARTIAL | `.vscode/settings.json` | N/A | Only `useEnvFile` set |
| REQ-21 | Phase 22–23 | Safe GitHub Milestone Sync & `.gitignore` Protection | PARTIAL | `.gitignore` | N/A | Needs `GITHUB-SYNC.ps1` & expanded `.gitignore` |
| REQ-22 | Phase 24–26 | Windows BAT/PS1 Scripts & Client Demo Mode | MISSING | — | N/A | Needs all BAT/PS1 scripts & E2E demo flow |
| REQ-23 | Phase 27 | Complete Docs, 16 Mermaid Diagrams & IEEE Draft | PARTIAL | `README.md`, `audit_report.md` | N/A | Needs `docs/*.md` suite |
| REQ-24 | Phase 28–29 | Final Independent Audit & Source-Only Zip | MISSING | — | N/A | Final verification & `SecureHeal-AI-Complete-Source.zip` |
