# Project Scope

## In Scope
- Authorized local demonstration applications (`target_services/python_fastapi` and `target_services/java_spring_boot`) and explicitly registered local projects.
- Controlled synthetic software failures and 8 CWE vulnerability classes (`CWE-89`, `CWE-79`, `CWE-862`, `CWE-918`, `CWE-22`, `CWE-78`, `CWE-502`, `CWE-798`).
- Full-stack platform: FastAPI backend (59 API endpoints + SSE), 25-table SQLite/PostgreSQL persistence with Alembic, 22-page React/TypeScript/Vite frontend, preserved Streamlit fallback dashboard, NetworkX KG, ChromaDB RAG, Digital Twin / isolated replica testing, 13-stage verification, controlled local deployment, and snapshot rollback.
- Academic evaluation across 20 scenarios and 4 configurations (`Baseline A`, `Baseline B`, `Baseline C`, `Proposed System`).

## Out of Scope
- Autonomous deployment to external production infrastructure (`ALLOW_EXTERNAL_PRODUCTION_DEPLOY=False` by default).
- Unsupervised exploitation or scanning of unauthorized external targets.
- Silent fabrication of AI outputs when no LLM API key or local Ollama endpoint is configured.
