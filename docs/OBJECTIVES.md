# Project Objectives

1. **Real-Time Observability:** Monitor authorized local demonstration services with real CPU, RAM, latency, request/error rate, and database connectivity probes (`psutil` + HTTP) and automatically create deduplicated, secret-redacted incidents.
2. **Explainable Multi-Agent Diagnosis:** Coordinate six typed AI agents (`ThreatDetectionAgent`, `RootCauseAgent`, `ContextIntelligenceAgent`, `RepairGenerationAgent`, `PatchVerificationAgent`, `RecoveryGovernanceAgent`) via LangGraph with bounded retries and persistent audit logs.
3. **Causal & Retrieval Grounding:** Maintain a persistent NetworkX Knowledge Graph (`observed` vs `ai_inferred` edges) and ChromaDB RAG memory (verified vs rejected solutions).
4. **Isolated Independent Verification:** Validate up to three repair candidates inside non-privileged isolated replicas using a 13-stage runner (including real `pytest` execution and ephemeral-port `/health` probing), rejecting zero-test or failing candidates.
5. **Human-Verified Governance & Controlled Recovery:** Enforce RBAC-authenticated Reviewer approval bound to candidate SHA-256 hash and app version, deploy only to authorized local demo workspaces with pre-deployment snapshots, and restore previous versions automatically on health failure.
6. **Reproducible Research & IDE Automation:** Provide a 20-scenario research evaluation suite, 22-page React/TypeScript enterprise UI, and 10-terminal VS Code automation.
