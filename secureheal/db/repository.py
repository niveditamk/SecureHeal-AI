"""Repository abstraction layer with pagination, filtering, search, and audit trails."""

from __future__ import annotations

import hashlib
import uuid
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import desc, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from secureheal.core.redaction import redact_data
from secureheal.db.models import (
    AgentExecution,
    Application,
    ApplicationEnvironment,
    Approval,
    ApprovalRequest,
    AuditLog,
    Deployment,
    DeveloperFeedback,
    DigitalTwin,
    Evidence,
    ExperimentRun,
    Incident,
    KnowledgeMemory,
    MonitoringMetric,
    Notification,
    RecoveryHistory,
    RepairCandidate,
    RollbackPoint,
    RootCause,
    User,
    VerificationResult,
    WorkflowExecution,
)


def compute_code_hash(code: str) -> str:
    """Compute SHA-256 hash used to bind approvals to exact reviewed candidate code."""
    return hashlib.sha256(code.encode("utf-8")).hexdigest()


class SecureHealRepository:
    """Async repository encapsulating queries, pagination, search, and transactions."""

    def __init__(self, session: AsyncSession) -> None:
        self.session = session

    # --- Audit & Notifications ---

    async def record_audit(
        self,
        action: str,
        resource_type: str,
        resource_id: str = "",
        actor_username: str = "system",
        actor_role: str = "system",
        actor_id: str | None = None,
        incident_id: str | None = None,
        details: dict[str, Any] | None = None,
        ip_address: str = "",
    ) -> AuditLog:
        entry = AuditLog(
            actor_id=actor_id,
            actor_username=actor_username,
            actor_role=actor_role,
            action=action,
            resource_type=resource_type,
            resource_id=resource_id,
            incident_id=incident_id,
            details=redact_data(details or {}),
            ip_address=ip_address,
        )
        self.session.add(entry)
        await self.session.flush()
        return entry

    async def create_notification(
        self,
        title: str,
        message: str,
        severity: str = "info",
        category: str = "system",
        incident_id: str | None = None,
        user_id: str | None = None,
    ) -> Notification:
        notif = Notification(
            user_id=user_id,
            incident_id=incident_id,
            severity=severity,
            title=title,
            message=redact_data(message),
            category=category,
        )
        self.session.add(notif)
        await self.session.flush()
        return notif

    # --- Incidents ---

    async def list_incidents(
        self,
        page: int = 1,
        page_size: int = 20,
        status: str | None = None,
        severity: str | None = None,
        language: str | None = None,
        search: str | None = None,
    ) -> tuple[list[Incident], int]:
        stmt = select(Incident)
        count_stmt = select(func.count(Incident.id))

        filters = []
        if status:
            filters.append(Incident.status == status)
        if severity:
            filters.append(Incident.severity == severity)
        if language:
            filters.append(Incident.language == language)
        if search:
            like = f"%{search}%"
            filters.append(
                or_(
                    Incident.incident_code.ilike(like),
                    Incident.service_name.ilike(like),
                    Incident.classification.ilike(like),
                    Incident.title.ilike(like),
                )
            )

        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)

        total = (await self.session.execute(count_stmt)).scalar_one()
        stmt = stmt.order_by(desc(Incident.created_at)).offset((page - 1) * page_size).limit(page_size)
        rows = list((await self.session.execute(stmt)).scalars().all())
        return rows, int(total)

    async def get_incident_by_id_or_code(self, key: str) -> Incident | None:
        stmt = select(Incident).where(or_(Incident.id == key, Incident.incident_code == key))
        return (await self.session.execute(stmt)).scalar_one_or_none()

    async def find_open_incident_by_dedup(self, dedup_key: str) -> Incident | None:
        stmt = select(Incident).where(
            Incident.dedup_key == dedup_key,
            Incident.status.notin_(["deployed", "resolved", "rejected", "closed"]),
        )
        return (await self.session.execute(stmt)).scalar_one_or_none()

    async def create_incident(
        self,
        incident_code: str,
        service_name: str,
        language: str,
        classification: str,
        severity: str = "medium",
        status: str = "detected",
        title: str = "",
        description: str = "",
        application_id: str | None = None,
        dedup_key: str | None = None,
        application_version: str = "1.0.0",
    ) -> Incident:
        inc = Incident(
            incident_code=incident_code,
            application_id=application_id,
            service_name=service_name,
            language=language,
            classification=classification,
            title=title or f"{classification} on {service_name}",
            description=redact_data(description),
            severity=severity,
            status=status,
            dedup_key=dedup_key,
            application_version=application_version,
        )
        self.session.add(inc)
        await self.session.flush()
        return inc

    async def add_evidence_items(
        self, incident_id: str, items: list[dict[str, Any]]
    ) -> list[Evidence]:
        created: list[Evidence] = []
        for item in items:
            ev = Evidence(
                incident_id=incident_id,
                source=str(item.get("source", "log")),
                evidence_type=str(item.get("type", "event")),
                severity=str(item.get("severity") or "info"),
                content=redact_data(item.get("content", item)),
                redacted=True,
            )
            self.session.add(ev)
            created.append(ev)
        await self.session.flush()
        return created

    async def record_agent_execution(
        self,
        incident_id: str,
        agent_name: str,
        role: str,
        status: str,
        input_summary: dict[str, Any] | None = None,
        output_summary: dict[str, Any] | None = None,
        decision_summary: str = "",
        evidence_refs: list[str] | None = None,
        error_message: str | None = None,
        retry_count: int = 0,
        duration_ms: float = 0.0,
        workflow_execution_id: str | None = None,
    ) -> AgentExecution:
        rec = AgentExecution(
            incident_id=incident_id,
            workflow_execution_id=workflow_execution_id,
            agent_name=agent_name,
            role=role,
            status=status,
            input_summary=redact_data(input_summary or {}),
            output_summary=redact_data(output_summary or {}),
            decision_summary=redact_data(decision_summary),
            evidence_refs=evidence_refs or [],
            error_message=error_message,
            retry_count=retry_count,
            duration_ms=duration_ms,
            completed_at=datetime.now(timezone.utc),
        )
        self.session.add(rec)
        await self.session.flush()
        return rec

    async def save_candidate(
        self,
        incident_id: str,
        file_path: str,
        original_code: str,
        patched_code: str,
        diff: str,
        explanation: str = "",
        expected_outcome: str = "",
        assumptions: list[str] | None = None,
        constraints_satisfied: list[str] | None = None,
        required_tests: list[str] | None = None,
        model_identifier: str = "deterministic",
        application_version: str = "1.0.0",
        affected_files: list[str] | None = None,
        rank_score: float = 0.0,
        rank_breakdown: dict[str, Any] | None = None,
        eligible: bool = False,
        status: str = "generated",
    ) -> RepairCandidate:
        cand = RepairCandidate(
            candidate_code=f"CAND-{uuid.uuid4().hex[:8].upper()}",
            incident_id=incident_id,
            application_version=application_version,
            affected_files=affected_files or [file_path],
            file_path=file_path,
            original_code=original_code,
            patched_code=patched_code,
            diff=diff,
            explanation=explanation,
            expected_outcome=expected_outcome,
            assumptions=assumptions or [],
            constraints_satisfied=constraints_satisfied or [],
            required_tests=required_tests or [],
            model_identifier=model_identifier,
            code_hash=compute_code_hash(patched_code),
            rank_score=rank_score,
            rank_breakdown=rank_breakdown or {},
            eligible=eligible,
            status=status,
        )
        self.session.add(cand)
        await self.session.flush()
        return cand

    async def list_audit_logs(
        self,
        page: int = 1,
        page_size: int = 50,
        incident_id: str | None = None,
        action: str | None = None,
    ) -> tuple[list[AuditLog], int]:
        stmt = select(AuditLog)
        count_stmt = select(func.count(AuditLog.id))
        filters = []
        if incident_id:
            filters.append(AuditLog.incident_id == incident_id)
        if action:
            filters.append(AuditLog.action.ilike(f"%{action}%"))
        if filters:
            stmt = stmt.where(*filters)
            count_stmt = count_stmt.where(*filters)
        total = (await self.session.execute(count_stmt)).scalar_one()
        stmt = stmt.order_by(desc(AuditLog.created_at)).offset((page - 1) * page_size).limit(page_size)
        rows = list((await self.session.execute(stmt)).scalars().all())
        return rows, int(total)

    async def list_applications(self) -> list[Application]:
        stmt = select(Application).order_by(desc(Application.created_at))
        return list((await self.session.execute(stmt)).scalars().all())

    async def get_application(self, app_id: str) -> Application | None:
        stmt = select(Application).where(
            or_(Application.id == app_id, Application.local_project_id == app_id, Application.name == app_id)
        )
        return (await self.session.execute(stmt)).scalar_one_or_none()
