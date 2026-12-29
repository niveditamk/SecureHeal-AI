# LangGraph Agent Workflow

The orchestrator (`secureheal/orchestrator/graph.py`) executes the following deterministic state machine:

1. `collect_evidence`: Normalizes and redacts logs, traces, API alerts, and source files.
2. `detect_threats` (Agent 1): Classifies incident or halts cleanly if evidence is insufficient or AI provider is unavailable.
3. `analyze_root_cause` (Agent 2): Builds causal chains and alternative hypotheses.
4. `gather_context` (Agent 3): Parses AST structure, queries related graph nodes, and derives CWE security constraints.
5. `retrieve_knowledge`: Queries ChromaDB RAG memory for verified patterns and rejected pitfalls.
6. `generate_repairs` (Agent 4): Produces up to 3 minimal candidate patches (`retry_count` increments cleanly on verification retries).
7. `verify_patches` (Agent 5 + Digital Twin): Executes 13-stage verification inside an isolated replica.
   - If verification fails and `retry_count < MAX_RETRIES`: routes back to `generate_repairs` with failure feedback.
   - If retries are exhausted: stops with `developer_investigation_required`.
8. `governance_review` (Agent 6): Computes deterministic risk + XAI report and pauses at `paused_for_approval` (`ApprovalRequest`).
9. Human Approval Gate (`POST /api/approvals/{id}/decide`):
   - `rejected` -> blocks deployment and stores patch in rejected RAG memory.
   - `approved` -> advances to `DeploymentController.deploy_approved_candidate`.
10. Controlled Deployment & Recovery Validation:
    - Creates pre-deployment snapshot (`RollbackPoint`), applies patch to authorized local demo workspace, runs compile & `/health` check.
    - If health fails -> triggers `RollbackManager.execute_rollback`, restores snapshot, verifies `/health` & smoke tests, and records `RecoveryHistory`.
