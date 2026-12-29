"""Persistent NetworkX Knowledge Graph for SecureHeal-AI.

Explicitly distinguishes observed structural/telemetry relationships
(`relation_origin="observed"`) from AI-inferred causal hypotheses
(`relation_origin="ai_inferred"`).
"""

from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import networkx as nx

from secureheal.config import settings
from secureheal.parsers.treesitter import parse_java_source, parse_python_source

logger = logging.getLogger("secureheal.knowledge.graph")

NODE_TYPES = (
    "Application",
    "Service",
    "Module",
    "Function",
    "Database",
    "Dependency",
    "Incident",
    "Evidence",
    "Root Cause",
    "Repair",
    "Deployment",
    "Recovery",
)

EDGE_TYPES = (
    "DEPENDS_ON",
    "CALLS",
    "CONTAINS",
    "AFFECTS",
    "OBSERVED_IN",
    "SUPPORTED_BY",
    "POSSIBLY_CAUSED_BY",
    "REPAIRED_BY",
    "VERIFIED_BY",
    "APPROVED_BY",
    "RECOVERED_BY",
)


class KnowledgeGraphService:
    """Manages the persistent NetworkX multi-directed knowledge graph."""

    def __init__(self, storage_path: str | Path | None = None) -> None:
        settings.ensure_runtime_dirs()
        self.storage_path = Path(
            storage_path or (Path(settings.RUNTIME_DATA_DIR) / "knowledge_graph.json")
        )
        self.graph = nx.MultiDiGraph()
        self.load()

    def load(self) -> None:
        if self.storage_path.exists():
            try:
                data = json.loads(self.storage_path.read_text(encoding="utf-8"))
                self.graph = nx.node_link_graph(data, directed=True, multigraph=True)
                return
            except Exception as exc:
                logger.warning("Failed to load knowledge graph (%s); starting empty.", exc)
        self.graph = nx.MultiDiGraph()

    def save(self) -> None:
        self.storage_path.parent.mkdir(parents=True, exist_ok=True)
        data = nx.node_link_data(self.graph)
        self.storage_path.write_text(json.dumps(data, indent=2, default=str), encoding="utf-8")

    def upsert_node(
        self,
        node_id: str,
        node_type: str,
        label: str,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        if node_type not in NODE_TYPES:
            raise ValueError(f"Unsupported node type: {node_type}")
        attrs = {
            "node_type": node_type,
            "label": label,
            "updated_at": datetime.now(timezone.utc).isoformat(),
            **(metadata or {}),
        }
        if self.graph.has_node(node_id):
            self.graph.nodes[node_id].update(attrs)
        else:
            attrs["created_at"] = datetime.now(timezone.utc).isoformat()
            self.graph.add_node(node_id, **attrs)

    def add_relation(
        self,
        source_id: str,
        target_id: str,
        relation: str,
        origin: str = "observed",
        confidence: float = 1.0,
        metadata: dict[str, Any] | None = None,
    ) -> None:
        if relation not in EDGE_TYPES:
            raise ValueError(f"Unsupported edge relation: {relation}")
        if origin not in ("observed", "ai_inferred"):
            raise ValueError("origin must be 'observed' or 'ai_inferred'")
        # Avoid duplicate identical edges
        for _, v, d in self.graph.out_edges(source_id, data=True):
            if v == target_id and d.get("relation") == relation:
                d.update({"confidence": confidence, "origin": origin, **(metadata or {})})
                return
        self.graph.add_edge(
            source_id,
            target_id,
            relation=relation,
            origin=origin,
            confidence=confidence,
            timestamp=datetime.now(timezone.utc).isoformat(),
            **(metadata or {}),
        )

    def build_from_source(self, app_name: str, source_dir: str) -> dict[str, int]:
        """Automatically construct Application/Service/Module/Function/Dependency nodes."""
        base = Path(source_dir)
        if not base.exists():
            return {"nodes": 0, "edges": 0}

        app_id = f"app:{app_name}"
        svc_id = f"service:{app_name}"
        self.upsert_node(app_id, "Application", app_name, {"source_dir": str(base)})
        self.upsert_node(svc_id, "Service", app_name)
        self.add_relation(app_id, svc_id, "CONTAINS", origin="observed")

        files = list(base.rglob("*.py")) + list(base.rglob("*.java"))
        for fpath in files:
            if "__pycache__" in str(fpath) or ".venv" in str(fpath) or "tests" in str(fpath):
                continue
            rel = str(fpath.relative_to(base)).replace("\\", "/")
            mod_id = f"module:{app_name}:{rel}"
            self.upsert_node(mod_id, "Module", rel, {"file_path": rel})
            self.add_relation(svc_id, mod_id, "CONTAINS", origin="observed")

            content = fpath.read_text(encoding="utf-8", errors="replace")
            ctx = (
                parse_java_source(content, rel)
                if fpath.suffix == ".java"
                else parse_python_source(content, rel)
            )
            for fn in ctx.functions:
                fn_id = f"func:{app_name}:{rel}:{fn.name}"
                self.upsert_node(
                    fn_id,
                    "Function",
                    fn.name,
                    {"file": rel, "lines": f"{fn.start_line}-{fn.end_line}"},
                )
                self.add_relation(mod_id, fn_id, "CONTAINS", origin="observed")
            for imp in ctx.imports:
                dep_id = f"dep:{imp.name.split('.')[0]}"
                dep_type = (
                    "Database"
                    if any(
                        db in imp.name.lower() for db in ("sqlite", "psycopg", "sqlalchemy", "jpa")
                    )
                    else "Dependency"
                )
                self.upsert_node(dep_id, dep_type, imp.name.split(".")[0])
                self.add_relation(mod_id, dep_id, "DEPENDS_ON", origin="observed")

        self.save()
        return {"nodes": self.graph.number_of_nodes(), "edges": self.graph.number_of_edges()}

    def record_incident_trace(
        self,
        incident_id: str,
        service_name: str,
        classification: str,
        evidence_items: list[dict[str, Any]],
        root_cause: dict[str, Any] | None = None,
        candidates: list[dict[str, Any]] | None = None,
        deployment: dict[str, Any] | None = None,
        recovery: dict[str, Any] | None = None,
    ) -> None:
        """Record incident, evidence, inferred root cause, repair, deployment, and recovery."""
        inc_node = f"incident:{incident_id}"
        svc_node = f"service:{service_name}"
        self.upsert_node(svc_node, "Service", service_name)
        self.upsert_node(
            inc_node,
            "Incident",
            f"{incident_id} ({classification})",
            {"classification": classification},
        )
        self.add_relation(inc_node, svc_node, "AFFECTS", origin="observed")

        for idx, ev in enumerate(evidence_items[:15]):
            ev_id = f"evidence:{incident_id}:{idx}"
            ev_type = ev.get("type", ev.get("evidence_type", "evidence"))
            self.upsert_node(ev_id, "Evidence", f"{ev.get('source', 'log')}: {ev_type}")
            self.add_relation(ev_id, inc_node, "OBSERVED_IN", origin="observed")

        if root_cause:
            rc_node = f"root_cause:{incident_id}"
            self.upsert_node(
                rc_node,
                "Root Cause",
                str(root_cause.get("hypothesis", "Root cause hypothesis"))[:120],
                {"confidence": root_cause.get("confidence", 0.0)},
            )
            self.add_relation(
                inc_node,
                rc_node,
                "POSSIBLY_CAUSED_BY",
                origin="ai_inferred",
                confidence=float(root_cause.get("confidence", 0.5)),
            )
            for idx in range(min(3, len(evidence_items))):
                self.add_relation(
                    rc_node, f"evidence:{incident_id}:{idx}", "SUPPORTED_BY", origin="observed"
                )

            aff_file = root_cause.get("affected_component", {}).get("file")
            if aff_file:
                mod_node = f"module:{service_name}:{aff_file}"
                self.upsert_node(mod_node, "Module", aff_file, {"file_path": aff_file})
                self.add_relation(inc_node, mod_node, "AFFECTS", origin="observed")

        for idx, cand in enumerate(candidates or []):
            rep_node = f"repair:{cand.get('candidate_code', f'{incident_id}-{idx}')}"
            self.upsert_node(
                rep_node,
                "Repair",
                cand.get("file_path", "patch"),
                {"status": cand.get("status", "generated")},
            )
            self.add_relation(inc_node, rep_node, "REPAIRED_BY", origin="ai_inferred")

        if deployment:
            dep_node = f"deployment:{deployment.get('id', incident_id)}"
            self.upsert_node(
                dep_node, "Deployment", f"Deploy {deployment.get('deployed_version', '')}"
            )
            self.add_relation(inc_node, dep_node, "APPROVED_BY", origin="observed")

        if recovery:
            rec_node = f"recovery:{recovery.get('id', incident_id)}"
            self.upsert_node(rec_node, "Recovery", recovery.get("verdict", "Recovered")[:80])
            self.add_relation(inc_node, rec_node, "RECOVERED_BY", origin="observed")

        self.save()

    def rank_root_causes(self, incident_id: str) -> list[dict[str, Any]]:
        """Rank candidate root causes for an incident by evidence support and confidence."""
        inc_node = f"incident:{incident_id}"
        if not self.graph.has_node(inc_node):
            return []
        ranked = []
        for _, target, data in self.graph.out_edges(inc_node, data=True):
            if data.get("relation") == "POSSIBLY_CAUSED_BY":
                attrs = self.graph.nodes[target]
                support_count = sum(
                    1
                    for _, _, ed in self.graph.out_edges(target, data=True)
                    if ed.get("relation") == "SUPPORTED_BY"
                )
                ranked.append(
                    {
                        "node_id": target,
                        "hypothesis": attrs.get("label"),
                        "origin": data.get("origin", "ai_inferred"),
                        "confidence": data.get("confidence", 0.0),
                        "supporting_evidence_count": support_count,
                    }
                )
        ranked.sort(key=lambda x: (x["supporting_evidence_count"], x["confidence"]), reverse=True)
        return ranked

    def change_impact_analysis(self, node_id: str) -> dict[str, Any]:
        """Traverse reverse dependencies and outgoing effects to assess change blast radius."""
        if not self.graph.has_node(node_id):
            return {"node_id": node_id, "impacted_nodes": [], "total_impacted": 0}
        # Nodes depending on this node + nodes reachable downstream
        ancestors = nx.ancestors(self.graph, node_id)
        descendants = nx.descendants(self.graph, node_id)
        impacted = [{"id": nid, **self.graph.nodes[nid]} for nid in sorted(ancestors | descendants)]
        return {
            "node_id": node_id,
            "impacted_nodes": impacted,
            "total_impacted": len(impacted),
        }

    def discover_related_incidents(self, incident_id: str) -> list[dict[str, Any]]:
        """Find other incidents sharing affected services, modules, or classifications."""
        inc_node = f"incident:{incident_id}"
        if not self.graph.has_node(inc_node):
            return []
        targets = {v for _, v in self.graph.out_edges(inc_node)}
        related: list[dict[str, Any]] = []
        for nid, attrs in self.graph.nodes(data=True):
            if attrs.get("node_type") == "Incident" and nid != inc_node:
                other_targets = {v for _, v in self.graph.out_edges(nid)}
                shared = targets & other_targets
                if shared:
                    related.append(
                        {
                            "incident_node": nid,
                            "label": attrs.get("label"),
                            "shared_entities": sorted(shared),
                        }
                    )
        return related

    def get_event_timeline(self, incident_id: str) -> list[dict[str, Any]]:
        """Return ordered timeline of nodes connected to an incident."""
        inc_node = f"incident:{incident_id}"
        if not self.graph.has_node(inc_node):
            return []
        events = []
        for u, v, data in list(self.graph.in_edges(inc_node, data=True)) + list(
            self.graph.out_edges(inc_node, data=True)
        ):
            other = u if v == inc_node else v
            attrs = self.graph.nodes.get(other, {})
            events.append(
                {
                    "node_id": other,
                    "node_type": attrs.get("node_type", ""),
                    "label": attrs.get("label", other),
                    "relation": data.get("relation", ""),
                    "origin": data.get("origin", "observed"),
                    "timestamp": data.get("timestamp", ""),
                }
            )
        events.sort(key=lambda e: e.get("timestamp", ""))
        return events

    def export_graph(
        self,
        node_type: str | None = None,
        relation: str | None = None,
        origin: str | None = None,
    ) -> dict[str, Any]:
        """Export filtered nodes and edges for interactive UI visualization."""
        nodes = []
        included_ids = set()
        for nid, attrs in self.graph.nodes(data=True):
            if node_type and attrs.get("node_type") != node_type:
                continue
            included_ids.add(nid)
            nodes.append({"id": nid, **attrs})

        edges = []
        for u, v, key, attrs in self.graph.edges(keys=True, data=True):
            if u not in included_ids or v not in included_ids:
                continue
            if relation and attrs.get("relation") != relation:
                continue
            if origin and attrs.get("origin") != origin:
                continue
            edges.append({"id": f"{u}->{v}:{key}", "source": u, "target": v, **attrs})

        return {
            "nodes": nodes,
            "edges": edges,
            "stats": {
                "total_nodes": len(nodes),
                "total_edges": len(edges),
                "observed_edges": sum(1 for e in edges if e.get("origin") == "observed"),
                "ai_inferred_edges": sum(1 for e in edges if e.get("origin") == "ai_inferred"),
            },
        }


knowledge_graph = KnowledgeGraphService()
