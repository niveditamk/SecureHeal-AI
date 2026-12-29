"""Multi-candidate repair eligibility gates and configurable weighted ranking.

Weights:
- Functional correctness: 30%
- Regression compatibility: 25%
- Security policy compliance: 20%
- Performance: 15%
- Maintainability: 10%

A high overall score NEVER overrides a failed mandatory requirement.
"""

from __future__ import annotations

from typing import Any

from secureheal.config import settings


def evaluate_and_rank_candidates(
    candidates: list[dict[str, Any]],
    verification_reports: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """Enforce mandatory eligibility gates and compute normalized weighted rank scores."""
    ranked: list[dict[str, Any]] = []

    for idx, cand in enumerate(candidates):
        ver = verification_reports[idx] if idx < len(verification_reports) else {}

        mandatory_ok = bool(
            ver.get("syntax_pass")
            and ver.get("build_pass")
            and ver.get("functional_pass")
            and ver.get("regression_pass")
            and ver.get("policy_pass")
            and ver.get("security_pass")
            and ver.get("total_tests", 0) > 0
            and ver.get("status") == "PASSED"
        )

        # Normalized component scores in [0.0, 1.0]
        total_tests = max(1, int(ver.get("total_tests", 0)))
        func_score = (
            min(1.0, int(ver.get("passed_tests", 0)) / total_tests)
            if ver.get("functional_pass")
            else 0.0
        )
        reg_score = 1.0 if ver.get("regression_pass") else 0.0
        sec_score = 1.0 if (ver.get("security_pass") and ver.get("policy_pass")) else 0.0

        base_lat = ver.get("baseline_probe", {}).get("latency_ms")
        rep_lat = ver.get("repaired_probe", {}).get("latency_ms")
        if base_lat and rep_lat and base_lat > 0:
            ratio = rep_lat / base_lat
            perf_score = max(0.0, min(1.0, 1.5 - 0.5 * ratio))
        elif ver.get("health_pass"):
            perf_score = 0.85
        else:
            perf_score = 0.0

        orig_lines = max(1, len(str(cand.get("original_code", "")).splitlines()))
        diff_lines = len(str(cand.get("diff", "")).splitlines())
        maint_score = max(
            0.2, min(1.0, 1.0 - max(0, diff_lines - orig_lines) / max(20, orig_lines * 4))
        )

        weighted = (
            settings.WEIGHT_FUNCTIONAL * func_score
            + settings.WEIGHT_REGRESSION * reg_score
            + settings.WEIGHT_SECURITY * sec_score
            + settings.WEIGHT_PERFORMANCE * perf_score
            + settings.WEIGHT_MAINTAINABILITY * maint_score
        )
        # Mandatory failure caps eligibility to False
        final_score = round(weighted * 100, 2) if mandatory_ok else round(weighted * 25, 2)

        breakdown = {
            "functional": round(func_score, 3),
            "regression": round(reg_score, 3),
            "security": round(sec_score, 3),
            "performance": round(perf_score, 3),
            "maintainability": round(maint_score, 3),
            "weights": {
                "functional": settings.WEIGHT_FUNCTIONAL,
                "regression": settings.WEIGHT_REGRESSION,
                "security": settings.WEIGHT_SECURITY,
                "performance": settings.WEIGHT_PERFORMANCE,
                "maintainability": settings.WEIGHT_MAINTAINABILITY,
            },
            "mandatory_eligible": mandatory_ok,
        }
        enriched = {
            **cand,
            "eligible": mandatory_ok,
            "rank_score": final_score,
            "rank_breakdown": breakdown,
            "verification": ver,
            "status": "verified" if mandatory_ok else "failed",
        }
        ranked.append(enriched)

    ranked.sort(key=lambda c: (c["eligible"], c["rank_score"]), reverse=True)
    return ranked
