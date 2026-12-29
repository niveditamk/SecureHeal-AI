"""Agent 1 — Incident and Threat Detection.

Analyzes authorized application telemetry, logs, and scan outputs to classify
incidents, identify affected components, estimate severity, and flag
insufficient evidence.
"""

from __future__ import annotations

import json
import time
from typing import Any

from langchain_core.messages import HumanMessage, SystemMessage

from secureheal.agents.base import BaseAgent, ProviderUnavailableError
from secureheal.core.redaction import redact_data
from secureheal.orchestrator.state import SecureHealState

SYSTEM_PROMPT = """\
You are an incident and cybersecurity threat detection specialist within SecureHeal-AI.

Analyze collected evidence (telemetry, logs, traces, API events, scan results) and return a JSON object:
{
  "threat_type": "concise category or null if none",
  "cwe_id": "CWE-XXX or N/A",
  "severity": "critical | high | medium | low",
  "affected_components": ["component or file"],
  "affected_endpoints": ["/api/..."],
  "indicators": ["specific supporting evidence excerpts"],
  "insufficient_evidence": false,
  "decision_summary": "concise summary"
}
Respond ONLY with valid JSON.
"""


class ThreatDetectionAgent(BaseAgent):
    """Identifies incidents and security threats from redacted evidence."""

    name = "threat_detection"
    role = "Incident & Threat Detection Agent"

    async def execute(self, state: SecureHealState) -> dict:
        t0 = time.perf_counter()
        evidence = redact_data(state.get("evidence", []))
        evidence_refs = [str(e.get("id", f"ev-{i}")) for i, e in enumerate(evidence)]

        if not evidence:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "threat_report": None,
                "current_phase": "threat_detection",
                "workflow_log": self.log_action(
                    state,
                    "Insufficient evidence — no telemetry or logs provided",
                    {"insufficient_evidence": True},
                    status="SKIPPED",
                    duration_ms=dur,
                ),
            }

        evidence_text = json.dumps(evidence, indent=2, default=str)
        messages = [
            SystemMessage(content=SYSTEM_PROMPT),
            HumanMessage(
                content=(
                    f"Service: {state.get('service_name', 'unknown')}\n"
                    f"Language: {state.get('language', 'unknown')}\n"
                    f"Classification hint: {state.get('incident_classification', 'unknown')}\n\n"
                    f"Redacted Evidence:\n{evidence_text}"
                )
            ),
        ]

        try:
            threat_report, retries = await self.invoke_llm_json(messages)
        except ProviderUnavailableError as exc:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "threat_report": None,
                "error": str(exc),
                "current_phase": "threat_detection",
                "workflow_log": self.log_action(
                    state,
                    f"AI provider unavailable: {exc}",
                    {"provider_available": False},
                    status="UNAVAILABLE",
                    duration_ms=dur,
                    evidence_refs=evidence_refs,
                ),
            }
        except Exception as exc:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "threat_report": None,
                "error": str(exc),
                "current_phase": "threat_detection",
                "workflow_log": self.log_action(
                    state,
                    f"Threat detection failed: {exc}",
                    {"error": str(exc)},
                    status="FAILED",
                    duration_ms=dur,
                    evidence_refs=evidence_refs,
                ),
            }

        if not isinstance(threat_report, dict) or threat_report.get("threat_type") is None:
            threat_report = None
        else:
            threat_report["evidence_refs"] = evidence_refs

        dur = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "threat_report": threat_report,
            "current_phase": "threat_detection",
            "workflow_log": self.log_action(
                state,
                "Threat detection completed",
                {
                    "threats_found": threat_report is not None,
                    "cwe_id": threat_report.get("cwe_id") if threat_report else None,
                    "retries": retries,
                },
                status="COMPLETED",
                duration_ms=dur,
                evidence_refs=evidence_refs,
            ),
        }
