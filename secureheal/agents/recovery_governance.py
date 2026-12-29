"""Agent 6 — Recovery Governance.

Applies deterministic governance policies, computes configurable risk scores,
builds the 12-question XAI decision report, prepares human approval packages,
and updates the Knowledge Graph.
"""

from __future__ import annotations

import time
from datetime import datetime, timezone

from secureheal.agents.base import BaseAgent
from secureheal.governance.approval import ApprovalGateway
from secureheal.governance.risk_engine import build_xai_report, compute_deterministic_risk
from secureheal.knowledge.graph import knowledge_graph
from secureheal.orchestrator.state import SecureHealState


class RecoveryGovernanceAgent(BaseAgent):
    """Evaluates verified candidates, computes risk, and prepares approval packages."""

    name = "recovery_governance"
    role = "Recovery Governance Agent"

    async def execute(self, state: SecureHealState) -> dict:
        t0 = time.perf_counter()
        patches = state.get("candidate_patches", [])
        verification = state.get("verification_results", [])

        if not patches or not verification:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "approved_patch": None,
                "deployment_status": "rejected",
                "current_phase": "governance_review",
                "workflow_log": self.log_action(
                    state, "No verified patches — cannot proceed", status="FAILED", duration_ms=dur
                ),
            }

        eligible_pairs = [
            (i, p, verification[i] if i < len(verification) else {})
            for i, p in enumerate(patches)
            if p.get("eligible")
            or (
                (verification[i] if i < len(verification) else {}).get("functional_pass")
                and (verification[i] if i < len(verification) else {}).get("security_pass")
                and (verification[i] if i < len(verification) else {}).get("regression_pass")
            )
        ]

        if not eligible_pairs:
            dur = round((time.perf_counter() - t0) * 1000, 2)
            return {
                "approved_patch": None,
                "deployment_status": "developer_investigation_required",
                "current_phase": "governance_review",
                "workflow_log": self.log_action(
                    state,
                    (
                        "No candidates satisfied mandatory verification criteria — "
                        "requesting developer investigation"
                    ),
                    status="FAILED",
                    duration_ms=dur,
                ),
            }

        # Select highest-ranked eligible candidate
        eligible_pairs.sort(key=lambda item: float(item[1].get("rank_score", 0.0)), reverse=True)
        selected_idx, selected_patch, selected_ver = eligible_pairs[0]

        threat = state.get("threat_report") or {}
        rca = state.get("root_cause") or {}
        evidence = state.get("evidence", [])
        ctx = state.get("context_map") or {}

        risk_assessment = compute_deterministic_risk(
            candidate=selected_patch,
            verification=selected_ver,
            evidence_count=len(evidence),
            dependency_impact_count=len(ctx.get("dependency_analysis", [])),
            rollback_available=True,
            root_cause_confidence=rca.get("confidence"),
            severity=str(threat.get("severity", "medium")),
        )

        incident_meta = {
            "incident_id": state.get("incident_id"),
            "service_name": state.get("service_name"),
            "language": state.get("language"),
            "classification": state.get("incident_classification"),
            "severity": threat.get("severity", "medium"),
            "application_version": state.get("application_version", "1.0.0"),
            "created_at": datetime.now(timezone.utc).isoformat(),
        }

        xai_report = build_xai_report(
            incident=incident_meta,
            evidence=evidence,
            threat_report=threat,
            root_cause=rca,
            candidate=selected_patch,
            verification=selected_ver,
            risk_assessment=risk_assessment,
        )

        gateway = ApprovalGateway()
        review_pkg = gateway.prepare_review_package(
            incident_id=str(state.get("incident_id", "")),
            patches=patches,
            verification_results=verification,
        )

        governance_package = {
            "selected_patch_index": selected_idx,
            "risk_summary": {
                "risk_level": risk_assessment["risk_level"].lower(),
                "risk_score": risk_assessment["risk_score"],
                "factors": risk_assessment["factors"],
                "contributions": risk_assessment.get("contributions", {}),
            },
            "xai_report": xai_report,
            "deployment_recommendation": review_pkg["deployment_recommendation"],
            "rollback_plan": review_pkg["rollback_plan"],
            "audit_summary": xai_report["why_candidate_recommended"],
        }

        approved_patch = {
            **selected_patch,
            "governance": governance_package,
            "status": "pending_approval",
            "prepared_at": datetime.now(timezone.utc).isoformat(),
        }

        # Update persistent Knowledge Graph
        try:
            knowledge_graph.record_incident_trace(
                incident_id=str(state.get("incident_id", "")),
                service_name=str(state.get("service_name", "")),
                classification=str(state.get("incident_classification", "")),
                evidence_items=evidence,
                root_cause=rca,
                candidates=patches,
            )
        except Exception:
            pass

        dur = round((time.perf_counter() - t0) * 1000, 2)
        return {
            "approved_patch": approved_patch,
            "deployment_status": "pending_approval",
            "current_phase": "governance_review",
            "workflow_log": self.log_action(
                state,
                "Governance package prepared — awaiting authenticated human approval",
                {
                    "selected_patch_index": selected_idx,
                    "risk_level": risk_assessment["risk_level"],
                    "risk_score": risk_assessment["risk_score"],
                },
                status="COMPLETED",
                duration_ms=dur,
            ),
        }
