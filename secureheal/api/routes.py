"""Aggregated FastAPI API router for all 26 SecureHeal-AI endpoint groups."""

from __future__ import annotations

from fastapi import APIRouter

from secureheal.api.app_monitoring_routes import (
    apps_router,
    audit_router,
    events_router,
    monitoring_router,
    notifications_router,
    settings_router,
)
from secureheal.api.auth_routes import auth_router, users_router
from secureheal.api.incident_workflow_routes import (
    agents_router,
    evidence_router,
    feedback_router,
    incidents_router,
    kg_router,
    knowledge_router,
    root_causes_router,
    workflows_router,
)
from secureheal.api.repair_governance_routes import (
    approvals_router,
    candidates_router,
    deployments_router,
    experiments_router,
    metrics_router,
    recovery_router,
    repairs_router,
    rollback_router,
    twins_router,
    verification_router,
)

router = APIRouter()

for sub_router in (
    auth_router,
    users_router,
    apps_router,
    monitoring_router,
    incidents_router,
    evidence_router,
    agents_router,
    workflows_router,
    root_causes_router,
    kg_router,
    knowledge_router,
    repairs_router,
    candidates_router,
    twins_router,
    verification_router,
    approvals_router,
    deployments_router,
    rollback_router,
    recovery_router,
    feedback_router,
    metrics_router,
    experiments_router,
    notifications_router,
    audit_router,
    settings_router,
    events_router,
):
    router.include_router(sub_router)
