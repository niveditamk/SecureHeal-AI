"""Repairs, candidates, digital twins, verification, approvals, deployment & experiment routes."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel, Field
from sqlalchemy import desc, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from secureheal.auth.dependencies import get_current_user, require_roles
from secureheal.core.events import event_bus
from secureheal.db.models import (
    Application,
    Approval,
    ApprovalRequest,
    Deployment,
    DeveloperFeedback,
    DigitalTwin,
    Incident,
    RecoveryHistory,
    RepairCandidate,
    RollbackPoint,
    User,
    VerificationResult,
)
from secureheal.db.repository import SecureHealRepository, compute_code_hash
from secureheal.db.session import get_session
from secureheal.deployment.controller import deployment_controller
from secureheal.experiments.runner import experiment_engine
from secureheal.governance.rollback import rollback_manager
from secureheal.knowledge.retrieval import knowledge_base
from secureheal.twin.manager import is_docker_daemon_available
from secureheal.verification.runner import verification_runner

repairs_router = APIRouter(prefix="/api/repairs", tags=["repairs"])
candidates_router = APIRouter(prefix="/api/candidates", tags=["candidates"])
twins_router = APIRouter(prefix="/api/digital-twins", tags=["digital-twins"])
verification_router = APIRouter(prefix="/api/verification", tags=["verification"])
approvals_router = APIRouter(prefix="/api/approvals", tags=["approvals"])
deployments_router = APIRouter(prefix="/api/deployments", tags=["deployments"])
rollback_router = APIRouter(prefix="/api/rollback", tags=["rollback"])
recovery_router = APIRouter(prefix="/api/recovery", tags=["recovery"])
metrics_router = APIRouter(prefix="/api/metrics", tags=["metrics"])
experiments_router = APIRouter(prefix="/api/experiments", tags=["experiments"])


class ApprovalDecisionBody(BaseModel):
    decision: str = "approved"  # approved | rejected | modification_requested | retest_requested
    comment: str = ""
    deploy_immediately: bool = False
    simulate_health_failure: bool = False


class DeployRequestBody(BaseModel):
    incident_id: str
    candidate_id: str
    simulate_health_failure: bool = False


class ManualRollbackBody(BaseModel):
    rollback_point_id: str
    reason: str = "Authorized manual rollback request"


class ExperimentRunBody(BaseModel):
    scenario_ids: list[str] | None = None
    baselines: list[str] | None = None
    repetitions: int = Field(default=1, ge=1, le=10)


def _cand_dict(c: RepairCandidate) -> dict[str, Any]:
    return {
        "id": c.id,
        "candidate_code": c.candidate_code,
        "incident_id": c.incident_id,
        "application_version": c.application_version,
        "affected_files": c.affected_files,
        "file_path": c.file_path,
        "original_code": c.original_code,
        "patched_code": c.patched_code,
        "diff": c.diff,
        "explanation": c.explanation,
        "expected_outcome": c.expected_outcome,
        "assumptions": c.assumptions,
        "constraints_satisfied": c.constraints_satisfied,
        "required_tests": c.required_tests,
        "model_identifier": c.model_identifier,
        "code_hash": c.code_hash,
        "rank_score": c.rank_score,
        "rank_breakdown": c.rank_breakdown,
        "eligible": c.eligible,
        "status": c.status,
        "created_at": c.created_at.isoformat() if c.created_at else None,
    }


@repairs_router.get("")
@candidates_router.get("")
async def list_candidates(
    incident_id: str | None = None,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    stmt = (
        select(RepairCandidate)
        .order_by(desc(RepairCandidate.rank_score), desc(RepairCandidate.created_at))
        .limit(200)
    )
    if incident_id:
        inc = await SecureHealRepository(session).get_incident_by_id_or_code(incident_id)
        if inc:
            stmt = stmt.where(RepairCandidate.incident_id == inc.id)
    rows = list((await session.execute(stmt)).scalars().all())
    return {"candidates": [_cand_dict(c) for c in rows], "total": len(rows)}


@candidates_router.get("/compare/{incident_key}")
async def compare_candidates(
    incident_key: str,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    inc = await SecureHealRepository(session).get_incident_by_id_or_code(incident_key)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")
    cands = list(
        (
            await session.execute(
                select(RepairCandidate)
                .where(RepairCandidate.incident_id == inc.id)
                .order_by(desc(RepairCandidate.rank_score))
            )
        )
        .scalars()
        .all()
    )
    vers = list(
        (
            await session.execute(
                select(VerificationResult).where(VerificationResult.incident_id == inc.id)
            )
        )
        .scalars()
        .all()
    )
    ver_map = {v.candidate_id: v for v in vers}
    comparison = []
    for c in cands:
        v = ver_map.get(c.id)
        comparison.append(
            {
                **_cand_dict(c),
                "verification": {
                    "status": v.status,
                    "total_tests": v.total_tests,
                    "passed_tests": v.passed_tests,
                    "failed_tests": v.failed_tests,
                    "duration_ms": v.duration_ms,
                    "functional_pass": v.functional_pass,
                    "security_pass": v.security_pass,
                    "regression_pass": v.regression_pass,
                }
                if v
                else None,
            }
        )
    return {"incident_id": inc.incident_code, "candidates": comparison}


@twins_router.get("")
async def list_digital_twins(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    rows = list(
        (
            await session.execute(
                select(DigitalTwin).order_by(desc(DigitalTwin.created_at)).limit(100)
            )
        )
        .scalars()
        .all()
    )
    return {
        "docker_available": is_docker_daemon_available(),
        "twins": [
            {
                "id": t.id,
                "twin_code": t.twin_code,
                "incident_id": t.incident_id,
                "candidate_id": t.candidate_id,
                "isolation_mode": t.isolation_mode,
                "workspace_path": t.workspace_path,
                "base_version": t.base_version,
                "candidate_version": t.candidate_version,
                "sync_status": t.sync_status,
                "status": t.status,
                "cpu_baseline": t.cpu_baseline,
                "cpu_repaired": t.cpu_repaired,
                "memory_baseline_mb": t.memory_baseline_mb,
                "memory_repaired_mb": t.memory_repaired_mb,
                "latency_baseline_ms": t.latency_baseline_ms,
                "latency_repaired_ms": t.latency_repaired_ms,
                "resource_limits": t.resource_limits,
                "created_at": t.created_at.isoformat() if t.created_at else None,
            }
            for t in rows
        ],
    }


@verification_router.get("")
async def list_verification_results(
    incident_id: str | None = None,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    stmt = select(VerificationResult).order_by(desc(VerificationResult.created_at)).limit(100)
    if incident_id:
        inc = await SecureHealRepository(session).get_incident_by_id_or_code(incident_id)
        if inc:
            stmt = stmt.where(VerificationResult.incident_id == inc.id)
    rows = list((await session.execute(stmt)).scalars().all())
    return {
        "results": [
            {
                "id": v.id,
                "candidate_id": v.candidate_id,
                "incident_id": v.incident_id,
                "status": v.status,
                "functional_pass": v.functional_pass,
                "security_pass": v.security_pass,
                "regression_pass": v.regression_pass,
                "policy_pass": v.policy_pass,
                "build_pass": v.build_pass,
                "syntax_pass": v.syntax_pass,
                "startup_pass": v.startup_pass,
                "health_pass": v.health_pass,
                "api_contract_pass": v.api_contract_pass,
                "total_tests": v.total_tests,
                "passed_tests": v.passed_tests,
                "failed_tests": v.failed_tests,
                "skipped_tests": v.skipped_tests,
                "duration_ms": v.duration_ms,
                "exit_status": v.exit_status,
                "environment_version": v.environment_version,
                "sanitized_output": v.sanitized_output,
                "error_messages": v.error_messages,
                "stage_details": v.stage_details,
                "created_at": v.created_at.isoformat() if v.created_at else None,
            }
            for v in rows
        ]
    }


@verification_router.post("/{candidate_id}/run")
async def rerun_verification(
    candidate_id: str,
    current_user: User = Depends(require_roles("Administrator", "Developer", "Reviewer")),
    session: AsyncSession = Depends(get_session),
):
    cand = await session.get(RepairCandidate, candidate_id)
    if not cand:
        raise HTTPException(status_code=404, detail="Candidate not found")
    inc = await session.get(Incident, cand.incident_id)
    app = await session.get(Application, inc.application_id) if inc and inc.application_id else None
    source_dir = app.source_path if app else "./target_services/python_fastapi"
    ver = verification_runner.verify_candidate(
        candidate=_cand_dict(cand),
        source_dir=source_dir,
        language=inc.language if inc else "python",
        application_name=inc.service_name if inc else "python-fastapi-target",
    )
    vr = VerificationResult(
        candidate_id=cand.id,
        incident_id=cand.incident_id,
        status=ver["status"],
        functional_pass=ver["functional_pass"],
        security_pass=ver["security_pass"],
        regression_pass=ver["regression_pass"],
        policy_pass=ver["policy_pass"],
        build_pass=ver["build_pass"],
        syntax_pass=ver["syntax_pass"],
        startup_pass=ver["startup_pass"],
        health_pass=ver["health_pass"],
        api_contract_pass=ver["api_contract_pass"],
        total_tests=ver["total_tests"],
        passed_tests=ver["passed_tests"],
        failed_tests=ver["failed_tests"],
        skipped_tests=ver["skipped_tests"],
        duration_ms=ver["duration_ms"],
        exit_status=ver["exit_status"],
        environment_version=ver["environment_version"],
        sanitized_output=ver["sanitized_output"],
        error_messages=ver["error_messages"],
        stage_details=ver["stage_details"],
    )
    session.add(vr)
    cand.eligible = ver["status"] == "PASSED"
    cand.status = "verified" if cand.eligible else "failed"
    await session.commit()
    return {"verification": ver, "verification_id": vr.id}


@approvals_router.get("")
async def list_approval_requests(
    status: str | None = None,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    stmt = select(ApprovalRequest).order_by(desc(ApprovalRequest.requested_at)).limit(100)
    if status:
        stmt = stmt.where(ApprovalRequest.status == status)
    reqs = list((await session.execute(stmt)).scalars().all())
    items = []
    for r in reqs:
        inc = await session.get(Incident, r.incident_id)
        cand = await session.get(RepairCandidate, r.candidate_id)
        ver = (
            await session.execute(
                select(VerificationResult)
                .where(VerificationResult.candidate_id == r.candidate_id)
                .order_by(desc(VerificationResult.created_at))
            )
        ).scalar_one_or_none()
        items.append(
            {
                "id": r.id,
                "incident_id": r.incident_id,
                "incident_code": inc.incident_code if inc else "",
                "service_name": inc.service_name if inc else "",
                "candidate_id": r.candidate_id,
                "candidate": _cand_dict(cand) if cand else None,
                "verification": {
                    "status": ver.status,
                    "total_tests": ver.total_tests,
                    "passed_tests": ver.passed_tests,
                    "failed_tests": ver.failed_tests,
                    "duration_ms": ver.duration_ms,
                    "functional_pass": ver.functional_pass,
                    "security_pass": ver.security_pass,
                    "regression_pass": ver.regression_pass,
                }
                if ver
                else None,
                "application_version": r.application_version,
                "candidate_hash": r.candidate_hash,
                "risk_level": r.risk_level,
                "risk_score": r.risk_score,
                "risk_factors": r.risk_factors,
                "xai_report": r.xai_report,
                "rollback_plan": r.rollback_plan,
                "status": r.status,
                "requested_at": r.requested_at.isoformat() if r.requested_at else None,
            }
        )
    return {"approval_requests": items, "total": len(items)}


@approvals_router.post("/{approval_request_id}/decide")
async def decide_approval(
    approval_request_id: str,
    body: ApprovalDecisionBody,
    current_user: User = Depends(require_roles("Administrator", "Reviewer")),
    session: AsyncSession = Depends(get_session),
):
    """Authenticated human approval/rejection/modification/retest decision."""
    repo = SecureHealRepository(session)
    app_req = await session.get(ApprovalRequest, approval_request_id)
    if not app_req:
        raise HTTPException(status_code=404, detail="Approval request not found")

    cand = await session.get(RepairCandidate, app_req.candidate_id)
    inc = await session.get(Incident, app_req.incident_id)
    if not cand or not inc:
        raise HTTPException(status_code=404, detail="Linked candidate or incident missing")

    if body.decision == "approved":
        if not cand.eligible:
            raise HTTPException(
                status_code=400, detail="Cannot approve an ineligible/unverified candidate"
            )
        if compute_code_hash(cand.patched_code) != app_req.candidate_hash:
            app_req.status = "invalidated"
            await session.commit()
            raise HTTPException(
                status_code=409, detail="Candidate code hash changed after review package creation"
            )

    dec_record = Approval(
        approval_request_id=app_req.id,
        candidate_id=cand.id,
        incident_id=inc.id,
        reviewer_id=current_user.id,
        reviewer_username=current_user.username,  # Always from authenticated backend session!
        decision=body.decision,
        comment=body.comment,
        candidate_hash_at_decision=cand.code_hash,
        application_version_at_decision=app_req.application_version,
    )
    session.add(dec_record)

    if body.decision == "approved":
        app_req.status = "approved"
        cand.status = "approved"
        inc.status = "approved"
        knowledge_base.add_security_knowledge(
            [
                {
                    "id": f"verified_{inc.incident_code}_{cand.candidate_code}",
                    "content": (
                        f"Verified fix for {inc.classification} ({inc.language}): "
                        f"{cand.explanation}\nDiff:\n{cand.diff}"
                    ),
                    "metadata": {
                        "cwe_id": inc.classification,
                        "language": inc.language,
                        "source_incident_id": inc.incident_code,
                    },
                }
            ]
        )
    elif body.decision == "rejected":
        app_req.status = "rejected"
        cand.status = "rejected"
        inc.status = "rejected"
        knowledge_base.store_rejected_solution(
            f"rejected_{inc.incident_code}_{cand.candidate_code}",
            f"Rejected patch for {inc.classification}: {body.comment}\nDiff:\n{cand.diff}",
            {
                "cwe_id": inc.classification,
                "language": inc.language,
                "source_incident_id": inc.incident_code,
            },
        )
        session.add(
            DeveloperFeedback(
                incident_id=inc.id,
                candidate_id=cand.id,
                user_id=current_user.id,
                username=current_user.username,
                feedback_type="rejection",
                comment=body.comment or "Rejected by reviewer",
            )
        )
    elif body.decision == "modification_requested":
        app_req.status = "modification_requested"
        inc.status = "modification_requested"
        session.add(
            DeveloperFeedback(
                incident_id=inc.id,
                candidate_id=cand.id,
                user_id=current_user.id,
                username=current_user.username,
                feedback_type="modification_request",
                comment=body.comment or "Modification requested",
            )
        )
    elif body.decision == "retest_requested":
        app_req.status = "retest_requested"

    await repo.record_audit(
        action=f"approval.{body.decision}",
        resource_type="approval_request",
        resource_id=app_req.id,
        actor_id=current_user.id,
        actor_username=current_user.username,
        actor_role=current_user.role,
        incident_id=inc.id,
        details={"candidate_id": cand.id, "comment": body.comment},
    )
    await session.commit()
    event_bus.publish(
        "approval.decided",
        {
            "approval_request_id": app_req.id,
            "incident_id": inc.id,
            "decision": body.decision,
            "reviewer": current_user.username,
        },
    )

    deploy_res = None
    if body.decision == "approved" and body.deploy_immediately:
        deploy_res = await deployment_controller.deploy_approved_candidate(
            session=session,
            incident_id=inc.id,
            candidate_id=cand.id,
            actor_username=current_user.username,
            actor_role=current_user.role,
            simulate_health_failure=body.simulate_health_failure,
        )

    return {
        "status": app_req.status,
        "approval_id": dec_record.id,
        "reviewer": current_user.username,
        "deployment": deploy_res,
    }


@deployments_router.get("")
async def list_deployments(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    rows = list(
        (await session.execute(select(Deployment).order_by(desc(Deployment.started_at)).limit(100)))
        .scalars()
        .all()
    )
    return {
        "deployments": [
            {
                "id": d.id,
                "incident_id": d.incident_id,
                "candidate_id": d.candidate_id,
                "rollback_point_id": d.rollback_point_id,
                "previous_version": d.previous_version,
                "deployed_version": d.deployed_version,
                "status": d.status,
                "health_check_passed": d.health_check_passed,
                "health_check_details": d.health_check_details,
                "started_at": d.started_at.isoformat() if d.started_at else None,
                "completed_at": d.completed_at.isoformat() if d.completed_at else None,
            }
            for d in rows
        ]
    }


@deployments_router.post("")
async def trigger_deployment(
    req: DeployRequestBody,
    current_user: User = Depends(require_roles("Administrator", "Developer", "Reviewer")),
    session: AsyncSession = Depends(get_session),
):
    try:
        return await deployment_controller.deploy_approved_candidate(
            session=session,
            incident_id=req.incident_id,
            candidate_id=req.candidate_id,
            actor_username=current_user.username,
            actor_role=current_user.role,
            simulate_health_failure=req.simulate_health_failure,
        )
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))


@rollback_router.get("")
async def list_rollback_points(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    rows = list(
        (
            await session.execute(
                select(RollbackPoint).order_by(desc(RollbackPoint.created_at)).limit(100)
            )
        )
        .scalars()
        .all()
    )
    return {
        "rollback_points": [
            {
                "id": r.id,
                "rollback_code": r.rollback_code,
                "service_name": r.service_name,
                "incident_id": r.incident_id,
                "deployment_id": r.deployment_id,
                "previous_version": r.previous_version,
                "snapshot_path": r.snapshot_path,
                "status": r.status,
                "created_at": r.created_at.isoformat() if r.created_at else None,
                "executed_at": r.executed_at.isoformat() if r.executed_at else None,
            }
            for r in rows
        ]
    }


@rollback_router.post("/execute")
async def manual_rollback(
    req: ManualRollbackBody,
    current_user: User = Depends(require_roles("Administrator", "Developer", "Reviewer")),
    session: AsyncSession = Depends(get_session),
):
    rb = await session.get(RollbackPoint, req.rollback_point_id)
    if not rb:
        raise HTTPException(status_code=404, detail="Rollback point not found")
    app = await session.get(Application, rb.application_id) if rb.application_id else None
    target_ws = app.source_path if app else None
    res = rollback_manager.execute_rollback(
        rollback_point_id=rb.id,
        target_workspace=target_ws,
        snapshot_path=rb.snapshot_path,
    )
    rb.status = "executed" if res.get("success") else "failed"
    rb.executed_at = datetime.now(timezone.utc)
    if app and res.get("success"):
        app.current_version = rb.previous_version
        app.status = "healthy"
    if rb.incident_id:
        inc = await session.get(Incident, rb.incident_id)
        if inc:
            inc.status = "rolled_back" if res.get("success") else "manual_intervention_required"
        session.add(
            RecoveryHistory(
                incident_id=rb.incident_id,
                deployment_id=rb.deployment_id,
                rollback_point_id=rb.id,
                action_type="manual_rollback",
                trigger_reason=req.reason,
                success=bool(res.get("success")),
                health_check_status=res.get("verification", {}).get("health_check", "NOT_EXECUTED"),
                smoke_test_status=res.get("verification", {}).get("smoke_tests", "NOT_EXECUTED"),
                duration_ms=float(res.get("duration_ms", 0.0)),
                evidence=res,
                verdict="Manual rollback executed"
                if res.get("success")
                else "Manual rollback failed",
            )
        )
    await SecureHealRepository(session).record_audit(
        action="rollback.manual",
        resource_type="rollback_point",
        resource_id=rb.id,
        actor_id=current_user.id,
        actor_username=current_user.username,
        actor_role=current_user.role,
        incident_id=rb.incident_id,
        details={"reason": req.reason, "success": res.get("success")},
    )
    await session.commit()
    return res


@recovery_router.get("")
async def list_recovery_history(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    rows = list(
        (
            await session.execute(
                select(RecoveryHistory).order_by(desc(RecoveryHistory.created_at)).limit(100)
            )
        )
        .scalars()
        .all()
    )
    return {
        "recovery_history": [
            {
                "id": r.id,
                "incident_id": r.incident_id,
                "deployment_id": r.deployment_id,
                "rollback_point_id": r.rollback_point_id,
                "action_type": r.action_type,
                "trigger_reason": r.trigger_reason,
                "success": r.success,
                "health_check_status": r.health_check_status,
                "smoke_test_status": r.smoke_test_status,
                "duration_ms": r.duration_ms,
                "verdict": r.verdict,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


@metrics_router.get("")
async def get_dashboard_metrics(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    """Return real database-backed operational KPIs (never fabricated)."""
    apps = list((await session.execute(select(Application))).scalars().all())
    incidents = list((await session.execute(select(Incident))).scalars().all())
    pending_apps = (
        await session.execute(
            select(func.count(ApprovalRequest.id)).where(ApprovalRequest.status == "pending")
        )
    ).scalar_one()
    deployments = list((await session.execute(select(Deployment))).scalars().all())
    rollbacks = (
        await session.execute(
            select(func.count(RollbackPoint.id)).where(RollbackPoint.status == "executed")
        )
    ).scalar_one()
    recoveries = list((await session.execute(select(RecoveryHistory))).scalars().all())

    successful_repairs = sum(1 for d in deployments if d.status == "deployed")
    failed_repairs = sum(
        1 for d in deployments if d.status in ("rolled_back", "rollback_failed", "failed")
    )
    avg_rec_ms = (
        round(sum(r.duration_ms for r in recoveries) / len(recoveries), 2) if recoveries else None
    )

    return {
        "registered_applications": len(apps),
        "healthy_applications": sum(1 for a in apps if a.status == "healthy"),
        "total_incidents": len(incidents),
        "active_incidents": sum(
            1 for i in incidents if i.status not in ("deployed", "resolved", "rejected", "closed")
        ),
        "critical_incidents": sum(
            1
            for i in incidents
            if i.severity == "critical" and i.status not in ("deployed", "resolved", "closed")
        ),
        "pending_approvals": int(pending_apps),
        "successful_repairs": successful_repairs,
        "failed_repairs": failed_repairs,
        "average_recovery_ms": avg_rec_ms,
        "rollback_count": int(rollbacks),
        "verified_repair_success_rate": (
            round(successful_repairs / len(deployments), 4) if deployments else None
        ),
    }


@experiments_router.get("/scenarios")
async def get_experiment_scenarios(current_user: User = Depends(get_current_user)):
    return {"scenarios": experiment_engine.list_scenarios()}


@experiments_router.post("/run")
async def run_research_experiments(
    req: ExperimentRunBody,
    current_user: User = Depends(require_roles("Administrator", "Researcher", "Developer")),
    session: AsyncSession = Depends(get_session),
):
    return await experiment_engine.run_experiment_suite(
        session=session,
        scenario_ids=req.scenario_ids,
        baselines=req.baselines,
        repetitions=req.repetitions,
    )


@experiments_router.get("/export")
async def export_research_experiments(
    fmt: str = Query(default="json"),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    content = await experiment_engine.export_runs(session, fmt=fmt)
    media = "text/csv" if fmt.lower() == "csv" else "application/json"
    return PlainTextResponse(content=content, media_type=media)
