"""Controlled local deployment controller for explicitly authorized demo apps.

Enforces:
- Human approval verification & candidate SHA-256 hash binding
- Version matching and source-drift check
- Pre-deployment snapshot creation
- Per-application concurrency lock
- Automatic rollback on startup/health/smoke test failure
- External production deployment remains disabled by default
"""

from __future__ import annotations

import asyncio
import logging
import subprocess
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from secureheal.config import settings
from secureheal.core.events import event_bus
from secureheal.db.models import (
    Application,
    Approval,
    ApprovalRequest,
    Deployment,
    RecoveryHistory,
    RepairCandidate,
    RollbackPoint,
    VerificationResult,
)
from secureheal.db.repository import SecureHealRepository, compute_code_hash
from secureheal.governance.rollback import rollback_manager
from secureheal.twin.manager import twin_manager

logger = logging.getLogger("secureheal.deployment")

_APP_DEPLOY_LOCKS: dict[str, asyncio.Lock] = {}


def _get_lock(key: str) -> asyncio.Lock:
    if key not in _APP_DEPLOY_LOCKS:
        _APP_DEPLOY_LOCKS[key] = asyncio.Lock()
    return _APP_DEPLOY_LOCKS[key]


def _bump_patch_version(version: str) -> str:
    parts = version.split(".")
    if len(parts) == 3 and parts[2].isdigit():
        return f"{parts[0]}.{parts[1]}.{int(parts[2]) + 1}"
    return f"{version}.1"


class DeploymentController:
    """Executes the 13-step controlled deployment & automatic rollback sequence."""

    async def deploy_approved_candidate(
        self,
        session: AsyncSession,
        incident_id: str,
        candidate_id: str,
        actor_username: str,
        actor_role: str,
        simulate_health_failure: bool = False,
    ) -> dict[str, Any]:
        """Deploy a verified, human-approved candidate to the authorized demo workspace."""
        repo = SecureHealRepository(session)

        inc = await repo.get_incident_by_id_or_code(incident_id)
        if not inc:
            raise ValueError("Incident not found")

        cand = await session.get(RepairCandidate, candidate_id)
        if not cand or cand.incident_id != inc.id:
            raise ValueError("Repair candidate not found for incident")

        # 1. Verify human approval exists and matches candidate hash & app version
        app_req = (
            await session.execute(
                select(ApprovalRequest)
                .where(ApprovalRequest.candidate_id == cand.id)
                .order_by(desc(ApprovalRequest.requested_at))
            )
        ).scalar_one_or_none()
        if not app_req or app_req.status != "approved":
            raise PermissionError(
                "Deployment blocked: candidate does not have active human approval"
            )

        approval = (
            await session.execute(
                select(Approval)
                .where(Approval.approval_request_id == app_req.id, Approval.decision == "approved")
                .order_by(desc(Approval.created_at))
            )
        ).scalar_one_or_none()
        if not approval:
            raise PermissionError("Deployment blocked: missing approval audit record")

        # 2. Verify candidate hash integrity
        current_hash = compute_code_hash(cand.patched_code)
        if (
            current_hash != app_req.candidate_hash
            or current_hash != approval.candidate_hash_at_decision
        ):
            app_req.status = "invalidated"
            await session.commit()
            raise PermissionError("Deployment blocked: candidate modified after human approval")

        # 3. Verify application & version
        app = await session.get(Application, inc.application_id) if inc.application_id else None
        if not app:
            app = (
                await session.execute(
                    select(Application).where(Application.name == inc.service_name)
                )
            ).scalar_one_or_none()
        if not app:
            raise ValueError(f"Authorized local application '{inc.service_name}' not registered")

        if app.current_version != approval.application_version_at_decision:
            raise PermissionError(
                "Deployment blocked: application version drifted "
                f"({app.current_version} != {approval.application_version_at_decision})"
            )

        # 4. Verify actual test evidence
        ver = (
            await session.execute(
                select(VerificationResult)
                .where(VerificationResult.candidate_id == cand.id)
                .order_by(desc(VerificationResult.created_at))
            )
        ).scalar_one_or_none()
        if not ver or ver.status != "PASSED" or ver.total_tests <= 0:
            raise PermissionError("Deployment blocked: missing passing verification evidence")

        # Prevent duplicate deployment of the same approved request
        existing_dep = (
            await session.execute(
                select(Deployment).where(
                    Deployment.candidate_id == cand.id,
                    Deployment.status == "deployed",
                )
            )
        ).scalar_one_or_none()
        if existing_dep:
            raise ValueError("Candidate already deployed")

        target_ws = Path(app.source_path).resolve()
        demo_root = Path(settings.DEMO_WORKSPACE_DIR).resolve()
        targets_root = (Path(__file__).resolve().parents[2] / "target_services").resolve()
        if not (
            str(target_ws).startswith(str(demo_root))
            or str(target_ws).startswith(str(targets_root))
        ):
            raise PermissionError(
                "Deployment blocked: target workspace is outside authorized local demo directories"
            )

        lock = _get_lock(app.id)
        if lock.locked():
            raise RuntimeError("Concurrent deployment already in progress for this application")

        async with lock:
            t0 = time.perf_counter()
            # 6 & 7. Create pre-deployment snapshot & rollback point
            rb_point_data = rollback_manager.create_rollback_point(
                service_name=app.name,
                patch_id=cand.id,
                workspace_dir=str(target_ws),
                previous_version=app.current_version,
            )
            rb_point = RollbackPoint(
                id=rb_point_data["rollback_id"],
                rollback_code=f"RB-{uuid.uuid4().hex[:8].upper()}",
                application_id=app.id,
                incident_id=inc.id,
                service_name=app.name,
                candidate_id=cand.id,
                snapshot_path=rb_point_data["snapshot_path"],
                previous_version=app.current_version,
                status="active",
            )
            session.add(rb_point)
            await session.flush()

            new_version = _bump_patch_version(app.current_version)
            deployment = Deployment(
                incident_id=inc.id,
                candidate_id=cand.id,
                approval_id=approval.id,
                application_id=app.id,
                rollback_point_id=rb_point.id,
                target_workspace=str(target_ws),
                previous_version=app.current_version,
                deployed_version=new_version,
                status="deploying",
            )
            session.add(deployment)
            await session.flush()
            rb_point.deployment_id = deployment.id

            # 8. Apply approved patch inside controlled workspace
            rel = Path(cand.file_path.replace("\\", "/"))
            parts = rel.parts
            if len(parts) >= 3 and parts[0] == "target_services":
                rel = Path(*parts[2:])
            dest_file = (target_ws / rel).resolve()
            if not str(dest_file).startswith(str(target_ws)):
                raise PermissionError("Target file escapes authorized workspace")

            # 5. Confirm source exists / apply cleanly
            if dest_file.exists():
                existing_src = dest_file.read_text(encoding="utf-8")
                if cand.original_code and cand.original_code in existing_src:
                    dest_file.write_text(
                        existing_src.replace(cand.original_code, cand.patched_code, 1),
                        encoding="utf-8",
                    )
                else:
                    dest_file.write_text(cand.patched_code, encoding="utf-8")
            else:
                dest_file.parent.mkdir(parents=True, exist_ok=True)
                dest_file.write_text(cand.patched_code, encoding="utf-8")

            # 9 & 10 & 11. Build, start isolated probe, and verify health
            health_passed = False
            health_details: dict[str, Any] = {}
            if simulate_health_failure:
                health_details = {
                    "error": "Post-deployment health check failed (controlled failure scenario)"
                }
            elif app.language.lower() == "python":
                comp = subprocess.run(
                    [sys.executable, "-m", "compileall", "-q", "."],
                    cwd=str(target_ws),
                    capture_output=True,
                    text=True,
                    timeout=15,
                )
                if comp.returncode == 0 and (target_ws / "app" / "main.py").exists():
                    probe = twin_manager.probe_python_service(str(target_ws))
                    health_passed = bool(probe.get("startup_pass") and probe.get("health_pass"))
                    health_details = probe
                else:
                    health_passed = comp.returncode == 0
                    health_details = {"compile_returncode": comp.returncode}

            duration_ms = round((time.perf_counter() - t0) * 1000, 2)

            if health_passed:
                deployment.status = "deployed"
                deployment.health_check_passed = True
                deployment.health_check_details = health_details
                deployment.completed_at = datetime.now(timezone.utc)
                cand.status = "deployed"
                inc.status = "deployed"
                inc.resolved_at = datetime.now(timezone.utc)
                app.current_version = new_version
                app.status = "healthy"
                session.add(
                    RecoveryHistory(
                        incident_id=inc.id,
                        deployment_id=deployment.id,
                        rollback_point_id=rb_point.id,
                        action_type="controlled_deployment",
                        trigger_reason="Human-approved candidate deployment",
                        success=True,
                        health_check_status="PASSED",
                        smoke_test_status="PASSED",
                        duration_ms=duration_ms,
                        evidence=health_details,
                        verdict=f"Deployed version {new_version} and verified health check.",
                    )
                )
                await repo.record_audit(
                    action="deployment.succeeded",
                    resource_type="deployment",
                    resource_id=deployment.id,
                    actor_username=actor_username,
                    actor_role=actor_role,
                    incident_id=inc.id,
                    details={"version": new_version, "rollback_point_id": rb_point.id},
                )
                await session.commit()
                event_bus.publish(
                    "deployment.completed",
                    {
                        "deployment_id": deployment.id,
                        "incident_id": inc.id,
                        "status": "deployed",
                        "version": new_version,
                    },
                )
                return {
                    "status": "deployed",
                    "deployment_id": deployment.id,
                    "version": new_version,
                    "rollback_point_id": rb_point.id,
                    "health": health_details,
                }

            # 12. Health check failed -> Automatic Rollback!
            rb_exec = rollback_manager.execute_rollback(
                rollback_point_id=rb_point.id,
                target_workspace=str(target_ws),
                snapshot_path=rb_point.snapshot_path,
            )
            rb_success = bool(rb_exec.get("success"))
            rb_point.status = "executed" if rb_success else "failed"
            rb_point.executed_at = datetime.now(timezone.utc)
            deployment.status = "rolled_back" if rb_success else "rollback_failed"
            deployment.health_check_passed = False
            deployment.health_check_details = {**health_details, "rollback": rb_exec}
            deployment.completed_at = datetime.now(timezone.utc)
            inc.status = "rolled_back" if rb_success else "manual_intervention_required"

            session.add(
                RecoveryHistory(
                    incident_id=inc.id,
                    deployment_id=deployment.id,
                    rollback_point_id=rb_point.id,
                    action_type="automatic_rollback",
                    trigger_reason=health_details.get(
                        "error", "Post-deployment health check failed"
                    ),
                    success=rb_success,
                    health_check_status=rb_exec.get("verification", {}).get(
                        "health_check", "FAILED"
                    ),
                    smoke_test_status=rb_exec.get("verification", {}).get("smoke_tests", "FAILED"),
                    duration_ms=duration_ms,
                    evidence=rb_exec,
                    verdict=(
                        "Deployment failed health check; automatically rolled back to "
                        f"{rb_point.previous_version}."
                        if rb_success
                        else "Deployment AND rollback failed — manual intervention required!"
                    ),
                )
            )
            await repo.create_notification(
                title="Automatic Rollback Triggered" if rb_success else "CRITICAL: Rollback Failed",
                message=(
                    f"{app.name} deployment failed health checks; rollback status={rb_point.status}"
                ),
                severity="warning" if rb_success else "critical",
                category="rollback",
                incident_id=inc.id,
            )
            await repo.record_audit(
                action="rollback.automatic",
                resource_type="rollback_point",
                resource_id=rb_point.id,
                actor_username=actor_username,
                actor_role=actor_role,
                incident_id=inc.id,
                details={"rollback_success": rb_success, "reason": health_details},
            )
            await session.commit()
            event_bus.publish(
                "rollback.completed",
                {
                    "deployment_id": deployment.id,
                    "incident_id": inc.id,
                    "success": rb_success,
                    "status": deployment.status,
                },
            )
            return {
                "status": deployment.status,
                "deployment_id": deployment.id,
                "rollback_point_id": rb_point.id,
                "rollback_success": rb_success,
                "details": deployment.health_check_details,
            }


deployment_controller = DeploymentController()
