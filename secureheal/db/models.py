"""SQLAlchemy ORM models for all 25 SecureHeal-AI persistence tables.

Uses portable types (String(36) UUIDs, JSON, String enums) so the exact
same schema runs seamlessly on both PostgreSQL and SQLite.
"""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


class Base(DeclarativeBase):
    """Base class for all SecureHeal-AI ORM models."""


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _new_id() -> str:
    return str(uuid.uuid4())


# 01. users
class User(Base):
    """Platform user account with role-based access control."""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    username: Mapped[str] = mapped_column(String(100), unique=True, nullable=False, index=True)
    email: Mapped[str] = mapped_column(String(255), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(255), default="")
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    role: Mapped[str] = mapped_column(
        String(50), nullable=False, default="Read-only Viewer", index=True
    )
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    reset_token_hash: Mapped[str | None] = mapped_column(String(255), nullable=True)
    reset_token_expires: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )

    approvals: Mapped[list[Approval]] = relationship(back_populates="reviewer")
    feedback_items: Mapped[list[DeveloperFeedback]] = relationship(back_populates="user")
    notifications: Mapped[list[Notification]] = relationship(back_populates="user")


# 02. applications
class Application(Base):
    """Registered local demonstration application monitored by SecureHeal-AI."""

    __tablename__ = "applications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    name: Mapped[str] = mapped_column(String(150), unique=True, nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, default="")
    language: Mapped[str] = mapped_column(String(30), nullable=False, default="python")
    framework: Mapped[str] = mapped_column(String(80), nullable=False, default="fastapi")
    local_project_id: Mapped[str] = mapped_column(String(150), unique=True, nullable=False)
    source_path: Mapped[str] = mapped_column(String(500), nullable=False)
    environment: Mapped[str] = mapped_column(String(50), nullable=False, default="local_demo")
    current_version: Mapped[str] = mapped_column(String(50), nullable=False, default="1.0.0")
    health_check_url: Mapped[str] = mapped_column(
        String(500), nullable=False, default="http://127.0.0.1:8080/health"
    )
    health_check_config: Mapped[dict] = mapped_column(JSON, default=dict)
    monitoring_config: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(
        String(40), nullable=False, default="registered", index=True
    )
    is_monitoring: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )

    environments: Mapped[list[ApplicationEnvironment]] = relationship(
        back_populates="application", cascade="all, delete-orphan"
    )
    incidents: Mapped[list[Incident]] = relationship(back_populates="application")
    dependencies: Mapped[list[Dependency]] = relationship(back_populates="application")
    monitoring_metrics: Mapped[list[MonitoringMetric]] = relationship(
        back_populates="application", cascade="all, delete-orphan"
    )


# 03. application_environments
class ApplicationEnvironment(Base):
    """Runtime environment details for a registered application."""

    __tablename__ = "application_environments"
    __table_args__ = (UniqueConstraint("application_id", "name", name="uq_app_env_name"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    application_id: Mapped[str] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(80), nullable=False, default="local")
    base_url: Mapped[str] = mapped_column(
        String(500), nullable=False, default="http://127.0.0.1:8080"
    )
    port: Mapped[int] = mapped_column(Integer, nullable=False, default=8080)
    start_command: Mapped[str] = mapped_column(Text, default="")
    working_dir: Mapped[str] = mapped_column(String(500), default="")
    env_vars_masked: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(40), default="stopped")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    application: Mapped[Application] = relationship(back_populates="environments")


# 04. incidents
class Incident(Base):
    """Security or reliability incident under investigation."""

    __tablename__ = "incidents"
    __table_args__ = (Index("ix_incidents_status_severity", "status", "severity"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    incident_code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    application_id: Mapped[str | None] = mapped_column(
        ForeignKey("applications.id", ondelete="SET NULL"), nullable=True, index=True
    )
    service_name: Mapped[str] = mapped_column(String(255), nullable=False, index=True)
    language: Mapped[str] = mapped_column(String(30), nullable=False, default="python")
    classification: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(300), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    severity: Mapped[str] = mapped_column(String(30), nullable=False, default="medium", index=True)
    status: Mapped[str] = mapped_column(String(50), nullable=False, default="detected", index=True)
    dedup_key: Mapped[str | None] = mapped_column(String(255), nullable=True, index=True)
    application_version: Mapped[str] = mapped_column(String(50), default="1.0.0")
    xai_report: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    application: Mapped[Application | None] = relationship(back_populates="incidents")
    evidence_items: Mapped[list[Evidence]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )
    agent_executions: Mapped[list[AgentExecution]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )
    root_causes: Mapped[list[RootCause]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )
    repair_candidates: Mapped[list[RepairCandidate]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )
    verification_results: Mapped[list[VerificationResult]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )
    approval_requests: Mapped[list[ApprovalRequest]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )
    deployments: Mapped[list[Deployment]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )
    workflow_executions: Mapped[list[WorkflowExecution]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )
    recovery_events: Mapped[list[RecoveryHistory]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )
    feedback_items: Mapped[list[DeveloperFeedback]] = relationship(
        back_populates="incident", cascade="all, delete-orphan"
    )


# 05. evidence
class Evidence(Base):
    """Redacted telemetry, log, scan, trace, or source-code evidence item."""

    __tablename__ = "evidence"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    incident_id: Mapped[str] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    source: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    evidence_type: Mapped[str] = mapped_column(String(100), nullable=False)
    severity: Mapped[str] = mapped_column(String(30), default="info")
    content: Mapped[dict] = mapped_column(JSON, nullable=False)
    redacted: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )

    incident: Mapped[Incident] = relationship(back_populates="evidence_items")


# 06. agent_executions
class AgentExecution(Base):
    """Per-agent execution trace, duration, status, and evidence references."""

    __tablename__ = "agent_executions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    incident_id: Mapped[str] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    workflow_execution_id: Mapped[str | None] = mapped_column(
        ForeignKey("workflow_executions.id", ondelete="SET NULL"), nullable=True, index=True
    )
    agent_name: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(120), nullable=False)
    status: Mapped[str] = mapped_column(String(40), nullable=False, default="pending", index=True)
    input_summary: Mapped[dict] = mapped_column(JSON, default=dict)
    output_summary: Mapped[dict] = mapped_column(JSON, default=dict)
    decision_summary: Mapped[str] = mapped_column(Text, default="")
    evidence_refs: Mapped[list] = mapped_column(JSON, default=list)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    retry_count: Mapped[int] = mapped_column(Integer, default=0)
    duration_ms: Mapped[float] = mapped_column(Float, default=0.0)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    incident: Mapped[Incident] = relationship(back_populates="agent_executions")


# 07. root_causes
class RootCause(Base):
    """Causal root-cause analysis record distinguishing evidence from inference."""

    __tablename__ = "root_causes"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    incident_id: Mapped[str] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    hypothesis: Mapped[str] = mapped_column(Text, nullable=False)
    causal_chain: Mapped[list] = mapped_column(JSON, default=list)
    affected_component: Mapped[dict] = mapped_column(JSON, default=dict)
    confidence: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    uncertainty_notes: Mapped[str] = mapped_column(Text, default="")
    evidence_ids: Mapped[list] = mapped_column(JSON, default=list)
    alternative_explanations: Mapped[list] = mapped_column(JSON, default=list)
    is_inferred: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    incident: Mapped[Incident] = relationship(back_populates="root_causes")


# 08. dependencies
class Dependency(Base):
    """Application/service dependency metadata and CVE flags."""

    __tablename__ = "dependencies"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    application_id: Mapped[str | None] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE"), nullable=True, index=True
    )
    incident_id: Mapped[str | None] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"), nullable=True, index=True
    )
    name: Mapped[str] = mapped_column(String(150), nullable=False, index=True)
    version: Mapped[str] = mapped_column(String(80), default="unspecified")
    ecosystem: Mapped[str] = mapped_column(String(40), default="python")
    known_cves: Mapped[list] = mapped_column(JSON, default=list)
    risk_level: Mapped[str] = mapped_column(String(30), default="low")
    usage_location: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    application: Mapped[Application | None] = relationship(back_populates="dependencies")


# 09. repair_candidates
class RepairCandidate(Base):
    """Candidate repair patch with ranking, hash binding, and eligibility."""

    __tablename__ = "repair_candidates"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    candidate_code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    incident_id: Mapped[str] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    application_version: Mapped[str] = mapped_column(String(50), default="1.0.0")
    affected_files: Mapped[list] = mapped_column(JSON, default=list)
    file_path: Mapped[str] = mapped_column(String(500), nullable=False)
    original_code: Mapped[str] = mapped_column(Text, nullable=False)
    patched_code: Mapped[str] = mapped_column(Text, nullable=False)
    diff: Mapped[str] = mapped_column(Text, nullable=False)
    explanation: Mapped[str] = mapped_column(Text, default="")
    expected_outcome: Mapped[str] = mapped_column(Text, default="")
    assumptions: Mapped[list] = mapped_column(JSON, default=list)
    constraints_satisfied: Mapped[list] = mapped_column(JSON, default=list)
    required_tests: Mapped[list] = mapped_column(JSON, default=list)
    model_identifier: Mapped[str] = mapped_column(String(120), default="deterministic")
    code_hash: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    rank_score: Mapped[float] = mapped_column(Float, default=0.0)
    rank_breakdown: Mapped[dict] = mapped_column(JSON, default=dict)
    eligible: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="generated", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    incident: Mapped[Incident] = relationship(back_populates="repair_candidates")
    verification_results: Mapped[list[VerificationResult]] = relationship(
        back_populates="candidate", cascade="all, delete-orphan"
    )
    approval_requests: Mapped[list[ApprovalRequest]] = relationship(
        back_populates="candidate", cascade="all, delete-orphan"
    )


# 10. verification_results
class VerificationResult(Base):
    """Evidence-backed 13-stage independent verification result."""

    __tablename__ = "verification_results"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    candidate_id: Mapped[str] = mapped_column(
        ForeignKey("repair_candidates.id", ondelete="CASCADE"), nullable=False, index=True
    )
    incident_id: Mapped[str] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    twin_id: Mapped[str | None] = mapped_column(
        ForeignKey("digital_twins.id", ondelete="SET NULL"), nullable=True
    )
    status: Mapped[str] = mapped_column(String(30), nullable=False, default="PENDING", index=True)
    functional_pass: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    security_pass: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    regression_pass: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    policy_pass: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    build_pass: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    syntax_pass: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    startup_pass: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    health_pass: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    api_contract_pass: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    total_tests: Mapped[int] = mapped_column(Integer, default=0)
    passed_tests: Mapped[int] = mapped_column(Integer, default=0)
    failed_tests: Mapped[int] = mapped_column(Integer, default=0)
    skipped_tests: Mapped[int] = mapped_column(Integer, default=0)
    coverage_pct: Mapped[float | None] = mapped_column(Float, nullable=True)
    duration_ms: Mapped[float] = mapped_column(Float, default=0.0)
    exit_status: Mapped[int] = mapped_column(Integer, default=-1)
    environment_version: Mapped[str] = mapped_column(String(100), default="")
    sanitized_output: Mapped[str] = mapped_column(Text, default="")
    error_messages: Mapped[list] = mapped_column(JSON, default=list)
    stage_details: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    candidate: Mapped[RepairCandidate] = relationship(back_populates="verification_results")
    incident: Mapped[Incident] = relationship(back_populates="verification_results")


# 11. digital_twins
class DigitalTwin(Base):
    """Isolated replica / Docker digital twin metadata and baseline comparison."""

    __tablename__ = "digital_twins"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    twin_code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    application_id: Mapped[str | None] = mapped_column(
        ForeignKey("applications.id", ondelete="SET NULL"), nullable=True
    )
    incident_id: Mapped[str | None] = mapped_column(
        ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True, index=True
    )
    candidate_id: Mapped[str | None] = mapped_column(
        ForeignKey("repair_candidates.id", ondelete="SET NULL"), nullable=True
    )
    isolation_mode: Mapped[str] = mapped_column(String(50), default="isolated_test_replica")
    container_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    workspace_path: Mapped[str] = mapped_column(String(500), default="")
    base_version: Mapped[str] = mapped_column(String(50), default="1.0.0")
    candidate_version: Mapped[str] = mapped_column(String(50), default="1.0.0-candidate")
    sync_status: Mapped[str] = mapped_column(String(40), default="synchronized")
    status: Mapped[str] = mapped_column(String(40), default="initializing", index=True)
    port: Mapped[int | None] = mapped_column(Integer, nullable=True)
    cpu_baseline: Mapped[float | None] = mapped_column(Float, nullable=True)
    cpu_repaired: Mapped[float | None] = mapped_column(Float, nullable=True)
    memory_baseline_mb: Mapped[float | None] = mapped_column(Float, nullable=True)
    memory_repaired_mb: Mapped[float | None] = mapped_column(Float, nullable=True)
    latency_baseline_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    latency_repaired_ms: Mapped[float | None] = mapped_column(Float, nullable=True)
    resource_limits: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    destroyed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


# 12. approval_requests
class ApprovalRequest(Base):
    """Governance approval package bound to an exact verified candidate and version."""

    __tablename__ = "approval_requests"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    incident_id: Mapped[str] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    candidate_id: Mapped[str] = mapped_column(
        ForeignKey("repair_candidates.id", ondelete="CASCADE"), nullable=False, index=True
    )
    application_version: Mapped[str] = mapped_column(String(50), nullable=False)
    candidate_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    risk_level: Mapped[str] = mapped_column(String(30), nullable=False, default="UNKNOWN")
    risk_score: Mapped[float] = mapped_column(Float, default=0.0)
    risk_factors: Mapped[dict] = mapped_column(JSON, default=dict)
    xai_report: Mapped[dict] = mapped_column(JSON, default=dict)
    rollback_plan: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(40), nullable=False, default="pending", index=True)
    requested_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    expires_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    incident: Mapped[Incident] = relationship(back_populates="approval_requests")
    candidate: Mapped[RepairCandidate] = relationship(back_populates="approval_requests")
    approvals: Mapped[list[Approval]] = relationship(
        back_populates="approval_request", cascade="all, delete-orphan"
    )


# 13. approvals
class Approval(Base):
    """Authenticated reviewer decision bound to candidate hash and version."""

    __tablename__ = "approvals"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    approval_request_id: Mapped[str] = mapped_column(
        ForeignKey("approval_requests.id", ondelete="CASCADE"), nullable=False, index=True
    )
    candidate_id: Mapped[str] = mapped_column(
        ForeignKey("repair_candidates.id", ondelete="CASCADE"), nullable=False, index=True
    )
    incident_id: Mapped[str] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    reviewer_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    reviewer_username: Mapped[str] = mapped_column(String(100), nullable=False)
    decision: Mapped[str] = mapped_column(String(40), nullable=False)
    comment: Mapped[str] = mapped_column(Text, default="")
    candidate_hash_at_decision: Mapped[str] = mapped_column(String(64), nullable=False)
    application_version_at_decision: Mapped[str] = mapped_column(String(50), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    approval_request: Mapped[ApprovalRequest] = relationship(back_populates="approvals")
    reviewer: Mapped[User | None] = relationship(back_populates="approvals")


# 14. deployments
class Deployment(Base):
    """Controlled deployment record for an authorized demonstration application."""

    __tablename__ = "deployments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    incident_id: Mapped[str] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    candidate_id: Mapped[str] = mapped_column(
        ForeignKey("repair_candidates.id", ondelete="CASCADE"), nullable=False, index=True
    )
    approval_id: Mapped[str | None] = mapped_column(
        ForeignKey("approvals.id", ondelete="SET NULL"), nullable=True
    )
    application_id: Mapped[str | None] = mapped_column(
        ForeignKey("applications.id", ondelete="SET NULL"), nullable=True
    )
    rollback_point_id: Mapped[str | None] = mapped_column(
        ForeignKey("rollback_points.id", ondelete="SET NULL"), nullable=True
    )
    target_workspace: Mapped[str] = mapped_column(String(500), nullable=False)
    previous_version: Mapped[str] = mapped_column(String(50), default="1.0.0")
    deployed_version: Mapped[str] = mapped_column(String(50), default="1.0.1")
    status: Mapped[str] = mapped_column(String(40), nullable=False, default="pending", index=True)
    health_check_passed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    health_check_details: Mapped[dict] = mapped_column(JSON, default=dict)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    incident: Mapped[Incident] = relationship(back_populates="deployments")


# 15. rollback_points
class RollbackPoint(Base):
    """Pre-deployment snapshot used for actual version restoration."""

    __tablename__ = "rollback_points"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    rollback_code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    application_id: Mapped[str | None] = mapped_column(
        ForeignKey("applications.id", ondelete="SET NULL"), nullable=True
    )
    incident_id: Mapped[str | None] = mapped_column(
        ForeignKey("incidents.id", ondelete="SET NULL"), nullable=True, index=True
    )
    deployment_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    service_name: Mapped[str] = mapped_column(String(255), nullable=False)
    candidate_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    snapshot_path: Mapped[str] = mapped_column(String(500), nullable=False)
    git_commit_before: Mapped[str | None] = mapped_column(String(64), nullable=True)
    previous_version: Mapped[str] = mapped_column(String(50), default="1.0.0")
    status: Mapped[str] = mapped_column(String(40), default="active", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    executed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


# 16. recovery_history
class RecoveryHistory(Base):
    """Post-deployment and rollback verification & recovery outcome history."""

    __tablename__ = "recovery_history"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    incident_id: Mapped[str] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    deployment_id: Mapped[str | None] = mapped_column(
        ForeignKey("deployments.id", ondelete="SET NULL"), nullable=True
    )
    rollback_point_id: Mapped[str | None] = mapped_column(
        ForeignKey("rollback_points.id", ondelete="SET NULL"), nullable=True
    )
    action_type: Mapped[str] = mapped_column(String(50), nullable=False)
    trigger_reason: Mapped[str] = mapped_column(Text, default="")
    success: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    health_check_status: Mapped[str] = mapped_column(String(40), default="NOT_EXECUTED")
    smoke_test_status: Mapped[str] = mapped_column(String(40), default="NOT_EXECUTED")
    duration_ms: Mapped[float] = mapped_column(Float, default=0.0)
    evidence: Mapped[dict] = mapped_column(JSON, default=dict)
    verdict: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    incident: Mapped[Incident] = relationship(back_populates="recovery_events")


# 17. knowledge_memory
class KnowledgeMemory(Base):
    """Persistent redacted RAG memory for verified and rejected incident solutions."""

    __tablename__ = "knowledge_memory"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    memory_key: Mapped[str] = mapped_column(String(128), unique=True, nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    cwe_id: Mapped[str | None] = mapped_column(String(30), nullable=True, index=True)
    language: Mapped[str] = mapped_column(String(30), default="python")
    title: Mapped[str] = mapped_column(String(300), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    redacted: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_verified_solution: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_rejected_solution: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    source_incident_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    metadata_json: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )


# 18. developer_feedback
class DeveloperFeedback(Base):
    """Developer feedback attached to incidents or candidate repairs."""

    __tablename__ = "developer_feedback"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    incident_id: Mapped[str] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    candidate_id: Mapped[str | None] = mapped_column(
        ForeignKey("repair_candidates.id", ondelete="SET NULL"), nullable=True
    )
    user_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    username: Mapped[str] = mapped_column(String(100), nullable=False)
    feedback_type: Mapped[str] = mapped_column(String(50), nullable=False, default="comment")
    comment: Mapped[str] = mapped_column(Text, nullable=False)
    rating: Mapped[int | None] = mapped_column(Integer, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    incident: Mapped[Incident] = relationship(back_populates="feedback_items")
    user: Mapped[User | None] = relationship(back_populates="feedback_items")


# 19. audit_logs
class AuditLog(Base):
    """Immutable audit trail for auth, workflow, approval, deployment, and rollback actions."""

    __tablename__ = "audit_logs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    actor_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    actor_username: Mapped[str] = mapped_column(String(100), nullable=False, default="system")
    actor_role: Mapped[str] = mapped_column(String(50), default="system")
    action: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    resource_type: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    resource_id: Mapped[str] = mapped_column(String(100), default="")
    incident_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    details: Mapped[dict] = mapped_column(JSON, default=dict)
    ip_address: Mapped[str] = mapped_column(String(64), default="")
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )


# 20. evaluation_metrics
class EvaluationMetric(Base):
    """Measured academic & operational evaluation metrics."""

    __tablename__ = "evaluation_metrics"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    experiment_run_id: Mapped[str | None] = mapped_column(
        ForeignKey("experiment_runs.id", ondelete="CASCADE"), nullable=True, index=True
    )
    incident_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    metric_name: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    metric_value: Mapped[float | None] = mapped_column(Float, nullable=True)
    unit: Mapped[str] = mapped_column(String(40), default="ratio")
    is_measured: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    metadata_json: Mapped[dict] = mapped_column(JSON, default=dict)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)

    experiment_run: Mapped[ExperimentRun | None] = relationship(back_populates="metrics")


# 21. workflow_executions
class WorkflowExecution(Base):
    """Durable LangGraph checkpoint and workflow state execution tracking."""

    __tablename__ = "workflow_executions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    incident_id: Mapped[str] = mapped_column(
        ForeignKey("incidents.id", ondelete="CASCADE"), nullable=False, index=True
    )
    thread_id: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    current_node: Mapped[str] = mapped_column(String(80), default="init")
    status: Mapped[str] = mapped_column(String(40), default="running", index=True)
    retry_count: Mapped[int] = mapped_column(Integer, default=0)
    checkpoint_state: Mapped[dict] = mapped_column(JSON, default=dict)
    workflow_log: Mapped[list] = mapped_column(JSON, default=list)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    incident: Mapped[Incident] = relationship(back_populates="workflow_executions")


# 22. notifications
class Notification(Base):
    """Real-time user/system notifications."""

    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    user_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=True, index=True
    )
    incident_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    severity: Mapped[str] = mapped_column(String(30), default="info")
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(60), default="system")
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )

    user: Mapped[User | None] = relationship(back_populates="notifications")


# 23. model_configurations
class ModelConfiguration(Base):
    """Configured LLM provider profiles (without storing plaintext API keys)."""

    __tablename__ = "model_configurations"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False)
    provider: Mapped[str] = mapped_column(String(50), nullable=False)
    model_name: Mapped[str] = mapped_column(String(120), nullable=False)
    base_url: Mapped[str] = mapped_column(String(300), default="")
    temperature: Mapped[float] = mapped_column(Float, default=0.1)
    max_tokens: Mapped[int] = mapped_column(Integer, default=4096)
    timeout_seconds: Mapped[int] = mapped_column(Integer, default=60)
    is_default: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)


# 24. experiment_runs
class ExperimentRun(Base):
    """Reproducible research experiment scenario & baseline execution."""

    __tablename__ = "experiment_runs"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    run_code: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    scenario_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    baseline_type: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    configuration: Mapped[dict] = mapped_column(JSON, default=dict)
    status: Mapped[str] = mapped_column(String(40), default="pending", index=True)
    ground_truth: Mapped[dict] = mapped_column(JSON, default=dict)
    expected_root_cause: Mapped[str] = mapped_column(Text, default="")
    actual_outcome: Mapped[dict] = mapped_column(JSON, default=dict)
    metrics_summary: Mapped[dict] = mapped_column(JSON, default=dict)
    duration_ms: Mapped[float] = mapped_column(Float, default=0.0)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)

    metrics: Mapped[list[EvaluationMetric]] = relationship(
        back_populates="experiment_run", cascade="all, delete-orphan"
    )


# 25. monitoring_metrics
class MonitoringMetric(Base):
    """Time-series telemetry collected from registered applications."""

    __tablename__ = "monitoring_metrics"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_id)
    application_id: Mapped[str] = mapped_column(
        ForeignKey("applications.id", ondelete="CASCADE"), nullable=False, index=True
    )
    cpu_percent: Mapped[float] = mapped_column(Float, default=0.0)
    memory_mb: Mapped[float] = mapped_column(Float, default=0.0)
    memory_percent: Mapped[float] = mapped_column(Float, default=0.0)
    response_time_ms: Mapped[float] = mapped_column(Float, default=0.0)
    request_count: Mapped[int] = mapped_column(Integer, default=0)
    exception_count: Mapped[int] = mapped_column(Integer, default=0)
    error_rate: Mapped[float] = mapped_column(Float, default=0.0)
    db_connected: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    status: Mapped[str] = mapped_column(String(40), default="healthy")
    details: Mapped[dict] = mapped_column(JSON, default=dict)
    recorded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, index=True
    )

    application: Mapped[Application] = relationship(back_populates="monitoring_metrics")


# Backward-compatible aliases for legacy imports
RootCauseHypothesis = RootCause
CandidatePatch = RepairCandidate
ApprovalRecord = Approval
