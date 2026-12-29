# Database Design (`secureheal/db/models.py`)

SecureHeal-AI uses SQLAlchemy 2.0 async ORM + Alembic migrations (`alembic/versions/d3811cd32955_initial_25_tables.py`) with portable types compatible with both PostgreSQL (`asyncpg`) and SQLite (`aiosqlite` fallback).

## All 25 Tables
1. `users` — RBAC accounts (`Administrator`, `Developer`, `Reviewer`, `Researcher`, `Read-only Viewer`), bcrypt hashes, password reset tokens.
2. `applications` — Registered local applications, version, health check URL, monitoring status.
3. `application_environments` — Environment URLs, ports, start commands, masked env vars.
4. `incidents` — Deduplicated incidents (`dedup_key`), severity, status, XAI report JSON.
5. `evidence` — Secret-redacted log, trace, API event, scan, dependency, and source evidence.
6. `agent_executions` — Per-agent duration, status, retries, evidence refs, decision summaries.
7. `root_causes` — Causal chains, affected components, confidence, uncertainty, alternatives.
8. `dependencies` — Parsed library names, versions, ecosystems, CVEs.
9. `repair_candidates` — Up to 3 candidates per incident, diffs, SHA-256 `code_hash`, `rank_score`, `eligible`.
10. `verification_results` — 13-stage pass flags, real test counts, exit code, duration, sanitized stdout.
11. `digital_twins` — Replica isolation mode, baseline vs repaired CPU/RAM/latency.
12. `approval_requests` — Governance review packages bound to `candidate_hash` and `application_version`.
13. `approvals` — Authenticated reviewer decisions (`reviewer_id`, `reviewer_username` from backend JWT).
14. `deployments` — Controlled demo deployments, versions, post-deploy health check status.
15. `rollback_points` — Pre-deployment snapshot paths and previous version metadata.
16. `recovery_history` — Deployment & rollback verification outcomes and duration.
17. `knowledge_memory` — Redacted verified and rejected solution memory.
18. `developer_feedback` — Comments and rejection rationales attached to incidents/candidates.
19. `audit_logs` — Immutable actor/action/resource audit trail.
20. `evaluation_metrics` — Measured research metrics (`is_measured` flag).
21. `workflow_executions` — Durable LangGraph checkpoint state and node progress.
22. `notifications` — Severity-tagged user alerts.
23. `model_configurations` — Configured Gemini / OpenAI-compatible / Ollama profiles.
24. `experiment_runs` — 20-scenario baseline execution records and outcomes.
25. `monitoring_metrics` — Time-series CPU, RAM, latency, request/error rate samples.
