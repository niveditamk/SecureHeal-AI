"""Deterministic, configurable Risk Engine and 12-question Explainable AI (XAI) report builder."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

DEFAULT_RISK_WEIGHTS = {
    "component_criticality": 0.15,
    "affected_files_count": 0.10,
    "dependency_impact": 0.10,
    "test_completeness": 0.15,
    "evidence_quality": 0.10,
    "previous_repair_outcomes": 0.10,
    "performance_changes": 0.10,
    "rollback_availability": 0.10,
    "uncertainty": 0.10,
}


def compute_deterministic_risk(
    candidate: dict[str, Any],
    verification: dict[str, Any] | None,
    evidence_count: int = 0,
    dependency_impact_count: int = 0,
    previous_failures_for_cwe: int = 0,
    rollback_available: bool = True,
    root_cause_confidence: float | None = None,
    severity: str = "medium",
) -> dict[str, Any]:
    """Compute a deterministic risk score (0.0-1.0) and per-factor breakdown."""
    if not verification or verification.get("status") in ("NOT_EXECUTED", "PENDING", None):
        return {
            "risk_level": "UNKNOWN",
            "risk_score": 1.0,
            "factors": {
                "verification_missing": {
                    "score": 1.0,
                    "reason": "Independent verification has not been executed",
                }
            },
        }

    sev_map = {"critical": 0.9, "high": 0.7, "medium": 0.45, "low": 0.2}
    f_crit = sev_map.get(severity.lower(), 0.5)

    affected_files = len(candidate.get("affected_files") or [candidate.get("file_path", "app.py")])
    f_files = min(1.0, max(0.1, (affected_files - 1) * 0.25 + 0.15))
    f_deps = min(1.0, dependency_impact_count * 0.15)

    total_tests = int(verification.get("total_tests", 0))
    passed_tests = int(verification.get("passed_tests", 0))
    if total_tests == 0 or verification.get("status") != "PASSED":
        f_tests = 1.0
    else:
        f_tests = round(max(0.05, 1.0 - (passed_tests / total_tests)), 3)

    f_evidence = 0.2 if evidence_count >= 2 else (0.5 if evidence_count == 1 else 0.9)
    f_history = min(1.0, previous_failures_for_cwe * 0.25)

    base_lat = verification.get("baseline_probe", {}).get("latency_ms")
    rep_lat = verification.get("repaired_probe", {}).get("latency_ms")
    if base_lat and rep_lat and base_lat > 0 and rep_lat > base_lat * 1.5:
        f_perf = 0.7
    else:
        f_perf = 0.1

    f_rollback = 0.05 if rollback_available else 0.95
    if root_cause_confidence is None:
        f_uncert = 0.7
    else:
        f_uncert = round(max(0.05, 1.0 - float(root_cause_confidence)), 3)

    factors = {
        "component_criticality": round(f_crit, 3),
        "affected_files_count": round(f_files, 3),
        "dependency_impact": round(f_deps, 3),
        "test_completeness": round(f_tests, 3),
        "evidence_quality": round(f_evidence, 3),
        "previous_repair_outcomes": round(f_history, 3),
        "performance_changes": round(f_perf, 3),
        "rollback_availability": round(f_rollback, 3),
        "uncertainty": round(f_uncert, 3),
    }

    score = sum(factors[k] * DEFAULT_RISK_WEIGHTS[k] for k in DEFAULT_RISK_WEIGHTS)
    score = round(min(1.0, max(0.0, score)), 4)

    if verification.get("status") != "PASSED" or not verification.get("security_pass"):
        level = "CRITICAL" if not verification.get("security_pass") else "HIGH"
    elif score >= 0.75:
        level = "CRITICAL"
    elif score >= 0.50:
        level = "HIGH"
    elif score >= 0.30:
        level = "MEDIUM"
    else:
        level = "LOW"

    contributions = {
        k: round(factors[k] * DEFAULT_RISK_WEIGHTS[k], 4) for k in DEFAULT_RISK_WEIGHTS
    }
    return {
        "risk_level": level,
        "risk_score": score,
        "factors": factors,
        "contributions": contributions,
    }


def build_xai_report(
    incident: dict[str, Any],
    evidence: list[dict[str, Any]],
    threat_report: dict[str, Any] | None,
    root_cause: dict[str, Any] | None,
    candidate: dict[str, Any] | None,
    verification: dict[str, Any] | None,
    risk_assessment: dict[str, Any],
) -> dict[str, Any]:
    """Generate concise, evidence-backed answers to all 12 XAI questions."""
    threat = threat_report or {}
    rca = root_cause or {}
    cand = candidate or {}
    ver = verification or {}

    return {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "what_happened": (
            f"{threat.get('threat_type', incident.get('classification', 'Incident'))} "
            f"({threat.get('cwe_id', 'N/A')}, severity={incident.get('severity', 'unknown')}) "
            f"detected on {incident.get('service_name', 'application')}."
        ),
        "when_it_happened": str(incident.get("created_at", "")),
        "affected_application": {
            "service_name": incident.get("service_name"),
            "language": incident.get("language"),
            "version": incident.get("application_version", "1.0.0"),
        },
        "available_evidence": [
            {
                "source": e.get("source"),
                "type": e.get("type", e.get("evidence_type")),
                "severity": e.get("severity"),
            }
            for e in evidence[:10]
        ],
        "likely_root_cause": rca.get("hypothesis", "Insufficient evidence for root cause"),
        "alternative_causes": rca.get("alternative_explanations", []),
        "why_repair_proposed": cand.get("explanation", "No repair candidate available"),
        "files_to_change": cand.get("affected_files")
        or ([cand["file_path"]] if cand.get("file_path") else []),
        "tests_executed": {
            "status": ver.get("status", "NOT_EXECUTED"),
            "total_tests": ver.get("total_tests", 0),
            "passed_tests": ver.get("passed_tests", 0),
            "failed_tests": ver.get("failed_tests", 0),
            "duration_ms": ver.get("duration_ms", 0.0),
        },
        "remaining_risks": [
            f"{k}: {v}"
            for k, v in risk_assessment.get("factors", {}).items()
            if isinstance(v, (int, float)) and v >= 0.4
        ],
        "why_candidate_recommended": (
            f"Candidate {cand.get('candidate_code', 'N/A')} passed independent verification "
            f"with rank score {cand.get('rank_score', 'N/A')}."
            if cand.get("eligible")
            else "No candidate satisfied all mandatory eligibility criteria."
        ),
        "recommended_developer_action": (
            "Review side-by-side diff and verification evidence, then Approve or Reject."
            if cand.get("eligible")
            else "Do not deploy; inspect failed verification checks and investigate manually."
        ),
        "risk_assessment": risk_assessment,
    }
