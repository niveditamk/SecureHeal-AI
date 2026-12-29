"""Agent 5 — Independent Patch Verification.

Delegates verification to IndependentVerificationRunner (real syntax, build,
pytest execution inside isolated replicas, live HTTP /health probing, API contract,
security policy checks, and resource comparisons). An AI claim is NEVER treated
as test evidence.
"""

from __future__ import annotations

import time
from pathlib import Path

from secureheal.agents.base import BaseAgent
from secureheal.config import PROJECT_ROOT
from secureheal.orchestrator.state import SecureHealState
from secureheal.repair.ranking import evaluate_and_rank_candidates
from secureheal.verification.runner import verification_runner


class PatchVerificationAgent(BaseAgent):
    """Independently executes tests and policy checks on candidate patches."""

    name = "patch_verification"
    role = "Independent Patch Verification Agent"

    async def execute(self, state: SecureHealState) -> dict:
        t0 = time.perf_counter()
        patches = state.get("candidate_patches", [])
        if not patches:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "verification_results": [],
                "current_phase": "patch_verification",
                "workflow_log": self.log_action(
                    state, "No patches to verify", status="SKIPPED", duration_ms=dur
                ),
            }

        language = str(state.get("language", "python"))
        service_name = str(state.get("service_name", "python-fastapi-target"))
        source_dir = str(
            state.get("source_dir")
            or (
                PROJECT_ROOT
                / "target_services"
                / ("java_spring_boot" if language == "java" else "python_fastapi")
            )
        )
        target_cwe = str((state.get("threat_report") or {}).get("cwe_id", ""))

        results: list[dict] = []
        for idx, patch in enumerate(patches):
            if Path(source_dir).exists():
                report = verification_runner.verify_candidate(
                    candidate=patch,
                    source_dir=source_dir,
                    target_cwe=target_cwe,
                    language=language,
                    application_name=service_name,
                )
            else:
                report = {
                    "status": "NOT_EXECUTED",
                    "functional_pass": False,
                    "security_pass": False,
                    "regression_pass": False,
                    "policy_pass": False,
                    "total_tests": 0,
                    "passed_tests": 0,
                    "failed_tests": 0,
                    "error_messages": [f"Source directory not found: {source_dir}"],
                }
            report["patch_index"] = idx
            report["overall_recommendation"] = (
                "accept" if report.get("status") == "PASSED" else "needs_revision"
            )
            results.append(report)

        ranked_candidates = evaluate_and_rank_candidates(patches, results)
        any_passed = any(r.get("status") == "PASSED" for r in results)
        dur = round((time.perf_counter() - t0) * 1000, 2)

        return {
            "candidate_patches": ranked_candidates,
            "verification_results": results,
            "current_phase": "patch_verification",
            "workflow_log": self.log_action(
                state,
                "Independent patch verification completed",
                {
                    "patches_verified": len(results),
                    "any_passed": any_passed,
                    "total_tests_run": sum(r.get("total_tests", 0) for r in results),
                },
                status="COMPLETED" if any_passed else "FAILED",
                duration_ms=dur,
            ),
        }
