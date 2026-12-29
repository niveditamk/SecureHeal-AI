"""Agent 2 — Causal Root Cause Analysis.

Correlates event timelines, exception traces, and dependencies using CausalAnalyzer
and EvidenceCorrelator, distinguishes symptoms from causes, ranks alternative
explanations, and explicitly represents uncertainty.
"""

from __future__ import annotations

import json
import time

from langchain_core.messages import HumanMessage, SystemMessage

from secureheal.agents.base import BaseAgent, ProviderUnavailableError
from secureheal.analysis.causal import CausalAnalyzer
from secureheal.analysis.correlation import EvidenceCorrelator
from secureheal.core.redaction import redact_data
from secureheal.evidence.models import EvidenceItem, EvidenceSource
from secureheal.orchestrator.state import SecureHealState

SYSTEM_PROMPT = """\
You are a causal root-cause analysis specialist within SecureHeal-AI.

Distinguish observed symptoms from underlying causes, reference supporting evidence IDs,
rank alternative explanations, and explicitly state uncertainty.
Respond ONLY with valid JSON:
{
  "hypothesis": "...",
  "symptoms_observed": ["..."],
  "causal_chain": ["step1", "step2"],
  "affected_component": {"file": "...", "function": "...", "line_range": "..."},
  "confidence": 0.85,
  "uncertainty_notes": "...",
  "supporting_evidence": ["evidence_id"],
  "alternative_explanations": [{"hypothesis": "...", "likelihood": "low|medium"}]
}
"""


class RootCauseAgent(BaseAgent):
    """Forms evidence-backed causal root-cause hypotheses."""

    name = "root_cause_analysis"
    role = "Causal Root Cause Analysis Agent"

    async def execute(self, state: SecureHealState) -> dict:
        t0 = time.perf_counter()
        threat_report = state.get("threat_report")
        if not threat_report:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "root_cause": None,
                "current_phase": "root_cause_analysis",
                "workflow_log": self.log_action(
                    state, "No threat report — skipping RCA", status="SKIPPED", duration_ms=dur
                ),
            }

        raw_evidence = redact_data(state.get("evidence", []))
        evidence_items: list[EvidenceItem] = []
        for idx, ev in enumerate(raw_evidence):
            try:
                src = EvidenceSource(ev.get("source", "log"))
            except ValueError:
                src = EvidenceSource.LOG
            evidence_items.append(
                EvidenceItem(
                    id=str(ev.get("id", f"ev-{idx}")),
                    source=src,
                    type=str(ev.get("type", "event")),
                    content=ev.get("content", ev)
                    if isinstance(ev.get("content"), dict)
                    else {"raw": str(ev)},
                    severity=ev.get("severity"),
                )
            )

        analyzer = CausalAnalyzer()
        ev_graph = analyzer.build_evidence_graph(evidence_items)
        correlator = EvidenceCorrelator()
        src_items = [e for e in evidence_items if e.source == EvidenceSource.SOURCE_CODE]
        api_map = correlator.correlate_api_to_code([], src_items)

        messages = [
            SystemMessage(content=SYSTEM_PROMPT),
            HumanMessage(
                content=(
                    f"Threat Report:\n{json.dumps(threat_report, indent=2, default=str)}\n\n"
                    f"Evidence Graph Summary:\n{json.dumps(ev_graph, indent=2, default=str)}\n\n"
                    f"API-to-Code Correlations:\n{json.dumps(api_map, indent=2, default=str)}\n\n"
                    f"Collected Evidence:\n{json.dumps(raw_evidence, indent=2, default=str)}"
                )
            ),
        ]

        try:
            root_cause, retries = await self.invoke_llm_json(messages)
        except ProviderUnavailableError as exc:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "root_cause": None,
                "error": str(exc),
                "current_phase": "root_cause_analysis",
                "workflow_log": self.log_action(
                    state, f"AI provider unavailable: {exc}", status="UNAVAILABLE", duration_ms=dur
                ),
            }
        except Exception as exc:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "root_cause": None,
                "error": str(exc),
                "current_phase": "root_cause_analysis",
                "workflow_log": self.log_action(
                    state, f"Root cause analysis failed: {exc}", status="FAILED", duration_ms=dur
                ),
            }

        dur = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "root_cause": root_cause,
            "current_phase": "root_cause_analysis",
            "workflow_log": self.log_action(
                state,
                "Causal root cause analysis completed",
                {"confidence": root_cause.get("confidence", 0.0), "retries": retries},
                status="COMPLETED",
                duration_ms=dur,
                evidence_refs=[e.id for e in evidence_items],
            ),
        }
