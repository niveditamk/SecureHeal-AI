"""Agent 3 — Context Intelligence.

Combines AST/Tree-sitter structural parsing, NetworkX dependency impact analysis,
and RAG historical solution retrieval to build repair context and constraints.
"""

from __future__ import annotations

import json
import time

from langchain_core.messages import HumanMessage, SystemMessage

from secureheal.agents.base import BaseAgent, ProviderUnavailableError
from secureheal.core.redaction import redact_data
from secureheal.knowledge.graph import knowledge_graph
from secureheal.knowledge.retrieval import knowledge_base
from secureheal.orchestrator.state import SecureHealState
from secureheal.parsers.treesitter import parse_java_source, parse_python_source
from secureheal.repair.constraints import SecurityConstraints

SYSTEM_PROMPT = """\
You are a code and dependency context intelligence specialist within SecureHeal-AI.

Respond ONLY with valid JSON:
{
  "affected_files": [{"path": "...", "vulnerable_functions": ["..."], "line_ranges": ["10-25"]}],
  "api_endpoint_map": {"/api/...": {"handler": "...", "file": "...", "method": "..."}},
  "dependency_analysis": [
    {"name": "...", "version": "...", "known_cves": [], "usage_in_code": "..."}
  ],
  "code_patterns": {
    "input_validation": "missing",
    "output_encoding": "present",
    "auth_checks": "missing"
  },
  "coding_conventions": "...",
  "repair_context": "Summary of repair constraints and architecture context"
}
"""


class ContextIntelligenceAgent(BaseAgent):
    """Analyzes source code AST, dependency graph, and RAG historical memory."""

    name = "context_intelligence"
    role = "Context Intelligence Agent"

    async def execute(self, state: SecureHealState) -> dict:
        t0 = time.perf_counter()
        root_cause = state.get("root_cause")
        if not root_cause:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "context_map": None,
                "current_phase": "context_intelligence",
                "workflow_log": self.log_action(
                    state,
                    "No root cause — skipping context analysis",
                    status="SKIPPED",
                    duration_ms=dur,
                ),
            }

        raw_evidence = redact_data(state.get("evidence", []))
        source_evidence = [
            e for e in raw_evidence if e.get("source") in ("source_code", "dependency")
        ]

        # AST structural extraction from source evidence
        parsed_structures: list[dict] = []
        for ev in source_evidence:
            if ev.get("source") == "source_code":
                content = ev.get("content", {})
                code = content.get("content", "")
                fpath = content.get("file_path", "unknown.py")
                lang = content.get("language", state.get("language", "python"))
                ctx = (
                    parse_java_source(code, fpath)
                    if lang == "java"
                    else parse_python_source(code, fpath)
                )
                parsed_structures.append(
                    {
                        "file": fpath,
                        "functions": [f.name for f in ctx.functions],
                        "imports": [i.name for i in ctx.imports],
                        "endpoints": ctx.api_endpoints,
                    }
                )

        # RAG lookup for verified patterns and rejected pitfalls
        threat = state.get("threat_report") or {}
        cwe_id = str(threat.get("cwe_id", state.get("incident_classification", "")))
        lang = str(state.get("language", "python"))
        rag_verified = knowledge_base.query_repair_patterns(cwe_id, lang, k=3)
        rag_rejected = knowledge_base.query_rejected_solutions(f"{cwe_id} {lang}", k=2)
        related_incidents = knowledge_graph.discover_related_incidents(
            str(state.get("incident_id", ""))
        )

        messages = [
            SystemMessage(content=SYSTEM_PROMPT),
            HumanMessage(
                content=(
                    f"Root Cause:\n{json.dumps(root_cause, indent=2, default=str)}\n\n"
                    f"AST Structures:\n{json.dumps(parsed_structures, indent=2, default=str)}\n\n"
                    f"RAG Reference Patterns (reference only):\n"
                    f"{json.dumps(rag_verified, indent=2, default=str)}\n\n"
                    f"Previously Rejected Patterns to Avoid:\n"
                    f"{json.dumps(rag_rejected, indent=2, default=str)}\n\n"
                    f"Related Graph Incidents:\n"
                    f"{json.dumps(related_incidents, indent=2, default=str)}\n\n"
                    f"Source/Dependency Evidence:\n"
                    f"{json.dumps(source_evidence, indent=2, default=str)}"
                )
            ),
        ]

        try:
            context_map, retries = await self.invoke_llm_json(messages)
        except ProviderUnavailableError as exc:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "context_map": None,
                "error": str(exc),
                "current_phase": "context_intelligence",
                "workflow_log": self.log_action(
                    state, f"AI provider unavailable: {exc}", status="UNAVAILABLE", duration_ms=dur
                ),
            }
        except Exception as exc:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "context_map": None,
                "error": str(exc),
                "current_phase": "context_intelligence",
                "workflow_log": self.log_action(
                    state, f"Context intelligence failed: {exc}", status="FAILED", duration_ms=dur
                ),
            }

        context_map["retrieved_knowledge"] = rag_verified
        context_map["rejected_references"] = rag_rejected
        context_map["parsed_structures"] = parsed_structures

        constraints = self._derive_constraints(state, context_map)
        dur = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "context_map": context_map,
            "repair_constraints": constraints,
            "current_phase": "context_intelligence",
            "workflow_log": self.log_action(
                state,
                "Context intelligence completed",
                {
                    "files_analyzed": len(context_map.get("affected_files", [])),
                    "rag_hits": len(rag_verified),
                    "retries": retries,
                },
                status="COMPLETED",
                duration_ms=dur,
            ),
        }

    def _derive_constraints(self, state: SecureHealState, context_map: dict) -> list[str]:
        threat = state.get("threat_report") or {}
        cwe_id = str(threat.get("cwe_id", ""))
        return SecurityConstraints().get_constraints_for_cwe(cwe_id)
