# SecureHeal-AI — Project Overview

**Title:** SecureHeal-AI: An Explainable Multi-Agent AI Framework for Causal Root Cause Analysis, Security-Constrained Automated Program Repair and Human-Verified Self-Healing of Cloud-Native Applications.

## Purpose
SecureHeal-AI is a modular, human-governed self-healing engineering platform for cloud-native web services and APIs. Rather than blindly applying LLM-generated code patches directly to running applications, SecureHeal-AI enforces an auditable pipeline:
1. Live application registration and real-time telemetry collection (`psutil` + HTTP `/health` & `/metrics` probes).
2. Secret-redacted evidence aggregation and deduplicated incident creation.
3. Six specialized AI agents orchestrated through LangGraph with bounded retries and durable state persistence.
4. NetworkX Knowledge Graph tracing (separating observed AST/telemetry edges from AI-inferred hypotheses) and ChromaDB RAG memory (separating verified solutions from rejected patterns).
5. Isolated Digital Twin / Test Replica verification executing a 13-stage validation pipeline including real `pytest` subprocess execution and live HTTP startup/health probing.
6. Deterministic Risk Engine and 12-question Explainable AI (XAI) reporting.
7. Authenticated Human-in-the-Loop Approval bound by SHA-256 candidate hash and application version.
8. Controlled local deployment with pre-deployment snapshots and automatic health-checked rollback.
