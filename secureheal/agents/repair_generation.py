"""Agent 4 — Repair Generation.

Generates up to three candidate patches for ordinary software failures and
security defects, respecting authorized file boundaries and never touching
the running original application.
"""

from __future__ import annotations

import difflib
import json
import time
import uuid

from langchain_core.messages import HumanMessage, SystemMessage

from secureheal.agents.base import BaseAgent, ProviderUnavailableError
from secureheal.config import settings
from secureheal.db.repository import compute_code_hash
from secureheal.orchestrator.state import SecureHealState
from secureheal.repair.generator import RepairGenerator

SYSTEM_PROMPT = """\
You are a security-constrained automated program repair specialist within SecureHeal-AI.

Generate 1 to 3 minimal, contract-preserving candidate repairs for the authorized application.
Respond ONLY with a valid JSON array of up to 3 objects:
[
  {
    "file_path": "relative/path/to/file.py",
    "affected_files": ["relative/path/to/file.py"],
    "original_code": "exact snippet to replace",
    "patched_code": "repaired snippet",
    "explanation": "why this fixes the root cause",
    "expected_outcome": "expected application & test behavior",
    "assumptions": ["..."],
    "required_tests": ["..."],
    "constraints_satisfied": ["..."]
  }
]
"""


class RepairGenerationAgent(BaseAgent):
    """Generates up to 3 candidate repairs and tracks retry attempts accurately."""

    name = "repair_generation"
    role = "Repair Generation Agent"

    async def execute(self, state: SecureHealState) -> dict:
        t0 = time.perf_counter()
        root_cause = state.get("root_cause")
        context_map = state.get("context_map")
        if not root_cause or not context_map:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "candidate_patches": [],
                "current_phase": "repair_generation",
                "workflow_log": self.log_action(
                    state,
                    "Missing root cause or context — cannot generate repairs",
                    status="SKIPPED",
                    duration_ms=dur,
                ),
            }

        prior_verifications = state.get("verification_results", [])
        retry_count = int(state.get("retry_count", 0))
        if prior_verifications:
            retry_count += 1

        constraints = state.get("repair_constraints", [])
        messages = [
            SystemMessage(content=SYSTEM_PROMPT),
            HumanMessage(
                content=(
                    f"## Root Cause\n{json.dumps(root_cause, indent=2, default=str)}\n\n"
                    f"## Code Context\n{json.dumps(context_map, indent=2, default=str)}\n\n"
                    f"## Prior Failed Verification Feedback (if retrying)\n"
                    f"{json.dumps(prior_verifications, indent=2, default=str)}\n\n"
                    f"## Repair Constraints\n"
                    + "\n".join(f"- {c}" for c in constraints)
                    + f"\n\n## Language: {state.get('language', 'python')}\n"
                    f"## CWE: {(state.get('threat_report') or {}).get('cwe_id', 'unknown')}\n"
                )
            ),
        ]

        try:
            patches, llm_retries = await self.invoke_llm_json(messages, temperature=0.2)
            if isinstance(patches, dict):
                patches = [patches]
            if not isinstance(patches, list):
                patches = []
            patches = patches[:3]
        except ProviderUnavailableError as exc:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "candidate_patches": [],
                "retry_count": retry_count,
                "error": str(exc),
                "current_phase": "repair_generation",
                "workflow_log": self.log_action(
                    state, f"AI provider unavailable: {exc}", status="UNAVAILABLE", duration_ms=dur
                ),
            }
        except Exception as exc:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "candidate_patches": [],
                "retry_count": retry_count,
                "error": str(exc),
                "current_phase": "repair_generation",
                "workflow_log": self.log_action(
                    state, f"Repair generation failed: {exc}", status="FAILED", duration_ms=dur
                ),
            }

        gen = RepairGenerator()
        enriched_patches: list[dict] = []
        for p in patches:
            if not isinstance(p, dict):
                continue
            orig = str(p.get("original_code", ""))
            patched = str(p.get("patched_code", ""))
            fpath = str(p.get("file_path", "app/main.py"))
            if "diff" not in p or not p["diff"]:
                p["diff"] = self._generate_diff(orig, patched, fpath)
            p["candidate_code"] = p.get("candidate_code") or f"CAND-{uuid.uuid4().hex[:8].upper()}"
            p["incident_id"] = state.get("incident_id", "")
            p["application_version"] = state.get("application_version", "1.0.0")
            p["affected_files"] = p.get("affected_files") or [fpath]
            p["model_identifier"] = settings.MODEL_NAME
            p["code_hash"] = compute_code_hash(patched)
            p["status"] = "generated"
            enriched_patches.append(gen.apply_constraints(p, constraints))

        dur = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "candidate_patches": enriched_patches,
            "retry_count": retry_count,
            "current_phase": "repair_generation",
            "workflow_log": self.log_action(
                state,
                "Repair generation completed",
                {
                    "patches_generated": len(enriched_patches),
                    "retry_attempt": retry_count,
                    "llm_retries": llm_retries,
                },
                status="COMPLETED",
                duration_ms=dur,
            ),
        }

    @staticmethod
    def _generate_diff(original: str, patched: str, file_path: str) -> str:
        original_lines = original.splitlines(keepends=True)
        patched_lines = patched.splitlines(keepends=True)
        diff = difflib.unified_diff(
            original_lines,
            patched_lines,
            fromfile=f"a/{file_path}",
            tofile=f"b/{file_path}",
        )
        return "".join(diff)
