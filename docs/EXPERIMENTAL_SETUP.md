# Experimental Setup, Research Metrics & Results Discussion

## Experimental Setup
- **Controlled Scenarios (20):** Covers database failures, API timeouts, configuration/secret errors (`CWE-798`), null references, calculation bugs, dependency mismatches, resource exhaustion, startup failures, malformed responses, missing config, failed deployments, regression after repair, human rejection, repeated incidents, unavailable AI providers, incomplete evidence, failed verification, failed rollback, stale candidates, and successful end-to-end recovery (`SCN-01` through `SCN-20`).
- **Comparison Baselines:**
  - **Baseline A:** Manual developer repair (`NOT MEASURED` unless human-recorded timings are supplied).
  - **Baseline B:** Single AI model repair without multi-agent RCA, RAG, or isolated replica validation.
  - **Baseline C:** Multi-agent repair without isolated replica validation.
  - **Proposed System:** Six-agent LangGraph + causal evidence + RAG + isolated replica 13-stage verification + hash-bound human approval.

## 20 Evaluation Metrics
Precision, Recall, F1 Score, Root Cause Accuracy, Repair Generation Success Rate, Verified Repair Success Rate, Regression Prevention Rate, Approval Enforcement Rate, Deployment Success Rate, Rollback Success Rate, Mean Time to Detect (ms), Mean Time to Recovery (ms), AI Processing Time (ms), Verification Time (ms), Repair Generation Time (ms), False Positive Rate, Resource Utilization (%), AI Token Usage, Estimated API Cost (USD), and Retrieval Effectiveness.

## Limitations & Future Work
- Docker Desktop daemon was not running during local verification; isolated replica mode executed real `pytest` and ephemeral `uvicorn` processes on loopback ports instead of container cgroups.
- Java target (`target_services/java_spring_boot`) uses regex/structural checks unless Maven/JDK is present in the host verification runner.
- Future enhancements: full OTLP Jaeger collector integration, multi-service Kubernetes canary rollouts, and automated JUnit execution inside JDK containers.
