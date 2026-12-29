# Multi-Agent Architecture

All six agents inherit from `BaseAgent` (`secureheal/agents/base.py`), which enforces:
- Pre-inference secret redaction (`redact_data`).
- Provider validation (raises `ProviderUnavailableError` when no API key or Ollama endpoint is configured).
- Bounded retries (`AI_MAX_RETRIES`) and timeouts (`AI_TIMEOUT_SECONDS`).
- Execution timestamps, millisecond duration tracking, evidence references, and SSE event emission.

| Agent | Module | Primary Inputs | Primary Outputs |
|-------|--------|----------------|-----------------|
| Agent 1: Threat Detection | `threat_detection.py` | Redacted telemetry, logs, scan alerts | `threat_report` (CWE, severity, indicators, `insufficient_evidence`) |
| Agent 2: Causal Root Cause | `root_cause.py` | `threat_report`, `CausalAnalyzer` graph, `EvidenceCorrelator` | `root_cause` (hypothesis, causal chain, uncertainty, alternatives) |
| Agent 3: Context Intelligence | `context_intelligence.py` | `root_cause`, AST structures, RAG hits, KG relations | `context_map`, `repair_constraints` |
| Agent 4: Repair Generation | `repair_generation.py` | `root_cause`, `context_map`, constraints, prior feedback | Up to 3 `candidate_patches` with SHA-256 `code_hash` and unified diffs |
| Agent 5: Patch Verification | `patch_verification.py` | `candidate_patches`, target source directory | Real 13-stage `verification_results` & weighted `rank_score` |
| Agent 6: Recovery Governance | `recovery_governance.py` | Ranked candidates, `verification_results`, evidence | Deterministic Risk score, 12-question XAI report, `ApprovalRequest` |
