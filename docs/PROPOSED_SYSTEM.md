# Proposed System, Research Gap & Research Contribution

## Research Gap
1. **Verification Credibility Gap:** Prior LLM-based APR pipelines often treat model self-evaluation as sufficient proof of patch correctness.
2. **Causal vs. Correlation Ambiguity:** Existing knowledge graphs rarely separate deterministic AST/telemetry observations from AI-inferred hypotheses.
3. **Deployment Safety Gap:** Automated patching systems seldom enforce cryptographic candidate-hash binding, RBAC reviewer identity from backend sessions, and automated snapshot restoration on health-check regression.

## Key Research Contributions
1. **Evidence-Enforced Six-Agent LangGraph Architecture** with typed Pydantic contracts, secret redaction, bounded retries, and persistent SQLAlchemy checkpoints.
2. **Dual-Origin NetworkX Knowledge Graph** explicitly tagging `observed` vs `ai_inferred` edges across 12 node types and 11 edge relations.
3. **Isolated Replica 13-Stage Verification & Weighted Candidate Ranking** combining real `pytest` execution and ephemeral HTTP `/health` checks with hard eligibility gates.
4. **Deterministic 9-Factor Risk Engine & Hash-Bound Human Governance** ensuring any post-approval code or version drift invalidates deployment and failed health checks trigger real snapshot rollback.
