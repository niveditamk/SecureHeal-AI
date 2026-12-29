# SecureHeal-AI: An Explainable Multi-Agent AI Framework for Causal Root Cause Analysis, Security-Constrained Automated Program Repair and Human-Verified Self-Healing of Cloud-Native Applications

**Draft Manuscript (IEEE Format)**

---

## Abstract
Cloud-native microservices are increasingly exposed to security vulnerabilities and runtime reliability faults that overwhelm manual triage. While Large Language Model (LLM) agents show promise for Automated Program Repair (APR), existing prototypes frequently rely on unverified AI self-judgement, conflate correlation with causation, and lack cryptographic human governance and verifiable rollback. We present **SecureHeal-AI**, a modular six-agent LangGraph framework integrating real-time telemetry monitoring, secret-redacted evidence collection, a dual-origin NetworkX Knowledge Graph (`observed` vs. `ai_inferred`), segregated verified/rejected Retrieval-Augmented Generation (RAG) memory, isolated replica testing, a 13-stage independent verification runner, a deterministic 9-factor Risk Engine with 12-question Explainable AI (XAI) summaries, hash-bound human approval, and snapshot-based automatic rollback. Evaluated on Python FastAPI and Java Spring Boot demonstration services across 20 controlled synthetic failure scenarios and 6 mandatory end-to-end recovery workflows, SecureHeal-AI enforces zero-test rejection, human approval binding, and automatic version restoration on post-deployment health failures.

**Keywords—** Multi-Agent Systems, Automated Program Repair, Causal Root Cause Analysis, Explainable AI, Digital Twin Verification, Human-in-the-Loop Governance, Self-Healing Systems.

---

## I. Introduction
Modern cloud-native APIs require rapid detection and remediation of both security weaknesses (e.g., CWE-89 SQL Injection, CWE-79 XSS, CWE-862 Missing Authorization, CWE-918 SSRF) and operational degradations. Traditional monitoring flags symptoms rather than code-level root causes, whereas naive LLM patching tools risk introducing syntax regressions or security defects when patches are applied without independent test execution.

SecureHeal-AI bridges this gap by enforcing strict separation between AI-generated proposals and deterministic verification/governance gates.

## II. Problem Statement & Related Gaps
Three gaps motivate SecureHeal-AI:
1. **Unverified Repair Claims:** Treating LLM output as proof of functional or security correctness.
2. **Opaque Causal Reasoning:** Failing to distinguish observed AST/runtime telemetry from AI hypotheses.
3. **Unsafe Deployment Automation:** Applying patches without candidate-hash binding, RBAC enforcement, or verified pre-deployment snapshots.

## III. System Architecture & Methodology
SecureHeal-AI comprises six layers:
1. **Telemetry & Redaction:** `MonitoringManager` polls host CPU/memory (`psutil`) and service `/health` + `/metrics` endpoints, redacting secrets (`redact_data`) before persisting `Evidence` or invoking external LLMs.
2. **Six-Agent LangGraph Pipeline:** Coordinates `ThreatDetectionAgent`, `RootCauseAgent`, `ContextIntelligenceAgent`, `RepairGenerationAgent` (generating up to 3 candidates), `PatchVerificationAgent`, and `RecoveryGovernanceAgent` with bounded retries (`MAX_RETRIES`).
3. **Dual-Origin Knowledge Graph & RAG:** `KnowledgeGraphService` (NetworkX) records 12 node types and 11 edge types tagged `observed` or `ai_inferred`. `KnowledgeBase` (ChromaDB) stores verified solutions separately from rejected patches.
4. **Isolated Replica & 13-Stage Verification:** `DigitalTwinManager` creates secret-free isolated workspaces (Docker container when daemon is active; `isolated_test_replica` otherwise), measures baseline vs. repaired CPU/RAM/latency via ephemeral `uvicorn` processes, and executes real `pytest` suites. Candidates with zero executed tests never pass.
5. **Deterministic Risk & XAI:** Computes a 9-factor weighted risk score (`LOW`, `MEDIUM`, `HIGH`, `CRITICAL`, `UNKNOWN`) and answers 12 structured XAI questions.
6. **Hash-Bound Approval & Snapshot Rollback:** Reviewers (`Reviewer`/`Administrator` JWT roles) approve/reject exact SHA-256 candidate hashes. `DeploymentController` captures file snapshots (`RollbackPoint`) before updating authorized local workspaces and automatically restores snapshots if post-deployment `/health` fails.

## IV. Experimental Setup & Evaluation Metrics
The evaluation harness (`secureheal/experiments/runner.py`) defines 20 controlled synthetic scenarios (`SCN-01`–`SCN-20`) and 20 documented metrics comparing Baselines A (manual, marked `NOT MEASURED` unless recorded), B (single LLM), C (multi-agent without isolated replica), and Proposed System.

## V. Observed Verification & Results
In automated testing of the implemented platform:
- All 6 mandatory E2E workflows (healthy recovery, bounded retry halt, human rejection blocking deployment, failed-deployment automatic rollback, RAG historical retrieval, and backend restart persistence) pass against real FastAPI test suites and SQLite persistence.
- Independent verification reliably rejects syntax errors and zero-test directories while passing parameterized SQL fixes with measured baseline/repaired latency and resource metrics.
- Experimental metrics requiring live external LLM calls or manual developer timings are explicitly reported as `NOT MEASURED` rather than fabricated.

## VI. Limitations & Conclusion
Current verification uses isolated local workspace replicas when the Docker Desktop daemon is stopped, and Java verification relies on static/structural checks unless Maven/JDK is configured. SecureHeal-AI demonstrates that combining multi-agent AI reasoning with deterministic verification, cryptographic approval binding, and snapshot rollback yields an auditable, human-governed self-healing engineering workflow.

## References
*Note: Only verified architectural standards and official tool documentation are referenced below; no unverified citations or synthetic DOIs are included.*
1. MITRE Common Weakness Enumeration (CWE): CWE-89, CWE-79, CWE-862, CWE-918, CWE-22, CWE-78, CWE-502, CWE-798. https://cwe.mitre.org/
2. LangGraph Stateful Multi-Agent Orchestration Documentation. https://langchain-ai.github.io/langgraph/
3. FastAPI Web Framework Documentation. https://fastapi.tiangolo.com/
4. SQLAlchemy 2.0 & Alembic Documentation. https://docs.sqlalchemy.org/
5. NetworkX Graph Analysis Documentation. https://networkx.org/
6. Chroma Vector Database Documentation. https://docs.trychroma.com/
