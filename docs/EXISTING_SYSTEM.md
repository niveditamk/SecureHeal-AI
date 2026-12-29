# Existing System vs. Proposed System

## Existing System Limitations
- Traditional SIEM/APM tools alert on symptoms (HTTP 500s, latency spikes, WAF blocks) without generating verified remediations.
- Conventional static analyzers (Semgrep, Bandit) flag patterns without runtime trace correlation or functional regression validation.
- Naive single-LLM code assistants generate unverified snippets without isolated test execution, human approval binding, or rollback snapshots.

## Proposed System (SecureHeal-AI)
- Integrates live runtime monitoring, AST/Tree-sitter code analysis, NetworkX causal/structural graphs, and ChromaDB historical RAG memory.
- Enforces mandatory 13-stage independent verification inside isolated replicas where zero executed tests never pass.
- Computes deterministic 9-factor risk scores and 12-question XAI summaries before requesting authenticated human approval.
- Applies approved patches only to authorized local workspaces after taking file snapshots and validating post-deployment `/health`, rolling back automatically on failure.
