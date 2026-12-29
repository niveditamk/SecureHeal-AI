# Knowledge Graph Architecture (`secureheal/knowledge/graph.py`)

Implemented with `networkx.MultiDiGraph` and persisted to `runtime_data/knowledge_graph.json`.

## Node Types (12)
`Application`, `Service`, `Module`, `Function`, `Database`, `Dependency`, `Incident`, `Evidence`, `Root Cause`, `Repair`, `Deployment`, `Recovery`.

## Edge Relations (11)
`DEPENDS_ON`, `CALLS`, `CONTAINS`, `AFFECTS`, `OBSERVED_IN`, `SUPPORTED_BY`, `POSSIBLY_CAUSED_BY`, `REPAIRED_BY`, `VERIFIED_BY`, `APPROVED_BY`, `RECOVERED_BY`.

## Epistemic Distinction (`origin`)
- **`observed`**: Deterministic facts extracted from AST parsing (`CONTAINS`, `DEPENDS_ON`), monitoring alerts (`OBSERVED_IN`, `AFFECTS`), and deployment/recovery records (`APPROVED_BY`, `RECOVERED_BY`).
- **`ai_inferred`**: Probabilistic hypotheses (`POSSIBLY_CAUSED_BY`, `REPAIRED_BY`). Correlation is never presented as proven causation.

## Supported Operations
- Automatic source-to-graph construction (`build_from_source`)
- Incident subgraph tracing (`record_incident_trace`)
- Root cause ranking by supporting evidence count and confidence (`rank_root_causes`)
- Downstream/upstream blast-radius calculation (`change_impact_analysis`)
- Related incident discovery & event timeline export (`discover_related_incidents`, `get_event_timeline`, `export_graph`)
