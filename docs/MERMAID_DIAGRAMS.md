# SecureHeal-AI — 16 Editable Mermaid Architecture & Workflow Diagrams

## 1. System Architecture
```mermaid
flowchart TB
    UI["React + TypeScript Dashboard (5173)"] --> API["FastAPI REST + SSE API (8000)"]
    API --> AUTH["JWT + 5-Role RBAC"]
    API --> MON["psutil + HTTP Monitor"]
    API --> ORCH["LangGraph 6-Agent Orchestrator"]
    ORCH --> KG["NetworkX Knowledge Graph"]
    ORCH --> RAG["ChromaDB RAG Memory"]
    ORCH --> TWIN["Digital Twin / Isolated Replica"]
    TWIN --> VER["13-Stage Verification Runner"]
    ORCH --> GOV["Risk Engine + XAI + Approval Gate"]
    GOV --> DEP["Controlled Deployment Controller"]
    DEP --> RB["Snapshot Rollback Manager"]
    API --> DB[("SQLite / PostgreSQL (25 Tables)")]
```

## 2. Multi-Agent Architecture
```mermaid
flowchart LR
    E["Redacted Evidence"] --> A1["Agent 1: Threat Detection"]
    A1 --> A2["Agent 2: Causal Root Cause"]
    A2 --> A3["Agent 3: Context Intelligence"]
    A3 --> A4["Agent 4: Repair Generation (<=3)"]
    A4 --> A5["Agent 5: Independent Verification"]
    A5 -->|Fail & retry < 3| A4
    A5 -->|Pass| A6["Agent 6: Recovery Governance"]
    A6 --> H["Human Reviewer Gate"]
```

## 3. Use Case Diagram
```mermaid
flowchart LR
    Dev["Developer"] --> UC1["Register & Monitor App"]
    Dev --> UC2["Trigger Multi-Agent Workflow"]
    Rev["Reviewer"] --> UC3["Review XAI, Diff & Tests"]
    Rev --> UC4["Approve / Reject / Request Retest"]
    Res["Researcher"] --> UC5["Run 20-Scenario Benchmarks"]
    Adm["Administrator"] --> UC6["Manage Users, Roles & Backups"]
    View["Read-only Viewer"] --> UC7["Inspect Dashboards & Audit Logs"]
```

## 4. DFD Level 0 (Context Diagram)
```mermaid
flowchart LR
    User["Authenticated Users"] -->|Requests & Decisions| SH["SecureHeal-AI Platform"]
    Demo["Local Demo Applications"] -->|Health, Metrics & Logs| SH
    SH -->|Dashboards, XAI & Exports| User
    SH -->|Controlled Patch & Rollback| Demo
```

## 5. DFD Level 1 (Core Subsystems)
```mermaid
flowchart TD
    D1["Monitoring & Evidence Collector"] -->|Redacted Events| P1["Incident & Workflow Engine"]
    P1 -->|Context Query| D2[("Knowledge Graph & RAG")]
    P1 -->|Candidates| P2["Replica & 13-Stage Verifier"]
    P2 -->|Test Evidence| P3["Risk Engine & Approval Gate"]
    P3 -->|Approved Hash| P4["Deployment & Rollback Controller"]
    P4 --> D3[("25-Table Relational DB")]
```

## 6. DFD Level 2 (Verification & Governance Detail)
```mermaid
flowchart LR
    C["Candidate Patch"] --> S1["Syntax & Boundary Check"]
    S1 --> S2["Isolated Replica Snapshot"]
    S2 --> S3["Pytest Execution + Ephemeral /health"]
    S3 --> S4["CWE Policy & Rank Score"]
    S4 --> S5["9-Factor Deterministic Risk"]
    S5 --> S6["SHA-256 Hash-Bound Approval"]
```

## 7. Entity Relationship Diagram (Core Tables)
```mermaid
erDiagram
    USERS ||--o{ APPROVALS : submits
    APPLICATIONS ||--o{ MONITORING_METRICS : emits
    APPLICATIONS ||--o{ INCIDENTS : experiences
    INCIDENTS ||--o{ EVIDENCE : collects
    INCIDENTS ||--o{ AGENT_EXECUTIONS : logs
    INCIDENTS ||--o{ ROOT_CAUSES : diagnoses
    INCIDENTS ||--o{ REPAIR_CANDIDATES : proposes
    REPAIR_CANDIDATES ||--o{ VERIFICATION_RESULTS : tested_by
    REPAIR_CANDIDATES ||--o{ APPROVAL_REQUESTS : packaged_in
    APPROVAL_REQUESTS ||--o{ APPROVALS : decided_by
    REPAIR_CANDIDATES ||--o{ DEPLOYMENTS : deployed_via
    DEPLOYMENTS ||--o| ROLLBACK_POINTS : guarded_by
    INCIDENTS ||--o{ RECOVERY_HISTORY : records
```

## 8. Sequence Diagram (End-to-End Recovery)
```mermaid
sequenceDiagram
    participant Mon as Monitor
    participant Orch as LangGraph
    participant Twin as Replica/Verifier
    participant Rev as Reviewer
    participant Dep as DeployController
    Mon->>Orch: Auto-create redacted Incident
    Orch->>Twin: Verify up to 3 candidates
    Twin-->>Orch: Pytest + /health PASSED
    Orch-->>Rev: ApprovalRequest (SHA-256 bound)
    Rev->>Dep: Approve & Deploy
    Dep->>Dep: Snapshot + Apply + /health check
```

## 9. Activity Diagram (Pipeline Control Flow)
```mermaid
flowchart TD
    Start(["Incident Detected"]) --> Ev["Redact & Collect Evidence"]
    Ev --> A1{"Threats Found?"}
    A1 -- No --> Stop1(["Halt: Insufficient/None"])
    A1 -- Yes --> RCA["RCA + Context + RAG"]
    RCA --> Rep["Generate Candidates"]
    Rep --> Ver{"13-Stage Passed?"}
    Ver -- No & Retries < 3 --> Rep
    Ver -- No & Retries == 3 --> Stop2(["Manual Investigation"])
    Ver -- Yes --> Gate{"Human Decision"}
    Gate -- Reject --> Block(["Block & Store Rejected RAG"])
    Gate -- Approve --> Dep["Snapshot + Deploy + Health"]
```

## 10. Class Diagram (Core Services)
```mermaid
classDiagram
    class BaseAgent {
      +name: str
      +execute(state) dict
      +invoke_llm_json()
    }
    class DigitalTwinManager {
      +create_replica()
      +apply_candidate_to_replica()
      +probe_python_service()
      +destroy_replica()
    }
    class IndependentVerificationRunner {
      +verify_candidate() dict
    }
    class DeploymentController {
      +deploy_approved_candidate()
    }
    class RollbackManager {
      +create_rollback_point()
      +execute_rollback()
      +verify_real_rollback()
    }
    BaseAgent <|-- PatchVerificationAgent
    PatchVerificationAgent --> IndependentVerificationRunner
    IndependentVerificationRunner --> DigitalTwinManager
    DeploymentController --> RollbackManager
```

## 11. Deployment Diagram
```mermaid
flowchart TB
    Host["Windows 11 Local Host"]
    Host --> FE["Vite React UI :5173"]
    Host --> BE["FastAPI Uvicorn :8000"]
    Host --> Demo["Demo FastAPI App :8080"]
    Host --> DB[("SQLite / Postgres :5432")]
    Host --> Twin["Isolated Test Replicas / Docker"]
```

## 12. Digital Twin Workflow
```mermaid
flowchart LR
    Src["Authorized Source"] --> Copy["Sanitized Replica Copy"]
    Copy --> Base["Baseline Probe (CPU/RAM/Latency)"]
    Base --> Patch["Apply Candidate in Replica"]
    Patch --> Test["Compile + Pytest + /health"]
    Test --> Clean["Destroy Replica & Clean Processes"]
```

## 13. Human Approval Workflow
```mermaid
flowchart LR
    Pkg["Approval Package (Diff + Tests + Risk + XAI)"] --> Auth{"JWT Role == Reviewer/Admin?"}
    Auth -- No --> Deny["403 Forbidden"]
    Auth -- Yes --> Hash{"Code Hash & Version Match?"}
    Hash -- No --> Inv["Invalidate Stale Approval"]
    Hash -- Yes --> Dec["Record Decision + Audit Log"]
```

## 14. Rollback Workflow
```mermaid
flowchart TD
    Dep["Post-Deploy Health Check"] -->|Pass| Done(["Deployment Complete"])
    Dep -->|Fail| Snap["Restore Pre-Deploy Snapshot"]
    Snap --> Check{"Health & Smoke Tests Pass?"}
    Check -- Yes --> RB(["Status: rolled_back"])
    Check -- No --> Esc(["Escalate: Manual Intervention"])
```

## 15. Knowledge Graph Architecture
```mermaid
flowchart LR
    AST["AST Parser"] -->|observed| KG[("NetworkX MultiDiGraph")]
    Mon["Telemetry"] -->|observed| KG
    RCA["RootCauseAgent"] -->|ai_inferred| KG
    KG --> Impact["Impact Analysis & Root Cause Ranking"]
```

## 16. Research Experiment Workflow
```mermaid
flowchart LR
    Scn["20 Synthetic Scenarios"] --> Base["Baselines A / B / C vs Proposed"]
    Base --> Met["Compute 20 Real Metrics"]
    Met --> Stats["Mean, Std, 95% CI (or NOT MEASURED)"]
    Stats --> Exp["Export CSV & JSON"]
```
