# Research Contributions

1. **Six-Agent Explainable LangGraph Pipeline** (`secureheal/agents/`, `secureheal/orchestrator/graph.py`): Typed I/O contracts, secret redaction before external inference, bounded retries (`MAX_RETRIES`), and SQLite/PostgreSQL workflow persistence.
2. **13-Stage Independent Verification Engine** (`secureheal/verification/runner.py`): Real `ast.parse`/`compileall`, `pytest` subprocess execution, ephemeral-port `uvicorn` startup & `/health` checks, API contract validation, CWE security policy checks, and strict zero-test rejection.
3. **Dual-Origin NetworkX Knowledge Graph & Segregated RAG Memory** (`secureheal/knowledge/graph.py`, `retrieval.py`): 12 node types, 11 edge types, `observed` vs `ai_inferred` labeling, plus verified vs rejected ChromaDB collections.
4. **Hash-Bound Human Governance & Real Snapshot Rollback** (`secureheal/governance/`, `secureheal/deployment/controller.py`): RBAC-enforced Reviewer approval bound to SHA-256 `code_hash`, per-application concurrency locks, pre-deployment file snapshots, and automatic rollback on post-deploy health failure.
5. **20-Scenario Reproducible Evaluation Engine** (`secureheal/experiments/runner.py`): Baseline A/B/C vs Proposed comparison across 20 documented metrics with mean, standard deviation, 95% confidence intervals, and CSV/JSON exports.
