"""Application registration, live monitoring, notifications, audit, settings, and SSE routes."""

from __future__ import annotations

import asyncio
import json
from typing import Any

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from secureheal.auth.dependencies import get_current_user, require_roles
from secureheal.auth.security import decode_access_token
from secureheal.config import settings
from secureheal.core.events import event_bus
from secureheal.core.logging_config import get_recent_logs
from secureheal.db import session as db_session
from secureheal.db.models import (
    Application,
    ApplicationEnvironment,
    ModelConfiguration,
    MonitoringMetric,
    Notification,
    User,
)
from secureheal.db.repository import SecureHealRepository
from secureheal.db.session import backup_sqlite_database, get_session
from secureheal.monitoring.service import monitoring_manager

apps_router = APIRouter(prefix="/api/applications", tags=["applications"])
monitoring_router = APIRouter(prefix="/api/monitoring", tags=["monitoring"])
notifications_router = APIRouter(prefix="/api/notifications", tags=["notifications"])
audit_router = APIRouter(prefix="/api/audit", tags=["audit"])
settings_router = APIRouter(prefix="/api/settings", tags=["settings"])
events_router = APIRouter(prefix="/api/events", tags=["events"])


class ApplicationCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=150)
    description: str = ""
    language: str = "python"
    framework: str = "fastapi"
    local_project_id: str = Field(min_length=2, max_length=150)
    source_path: str
    environment: str = "local_demo"
    current_version: str = "1.0.0"
    health_check_url: str = "http://127.0.0.1:8080/health"
    health_check_config: dict[str, Any] = Field(default_factory=lambda: {"timeout_seconds": 3.0})
    monitoring_config: dict[str, Any] = Field(
        default_factory=lambda: {"interval_seconds": 5, "auto_incident": True}
    )
    status: str = "registered"


class FaultTriggerRequest(BaseModel):
    fault_type: str = "db_failure"
    details: dict[str, Any] = Field(default_factory=dict)


class ModelConfigRequest(BaseModel):
    name: str
    provider: str
    model_name: str
    base_url: str = ""
    temperature: float = 0.1
    timeout_seconds: int = 60
    is_default: bool = False
    is_enabled: bool = True


def _app_dict(a: Application) -> dict[str, Any]:
    return {
        "id": a.id,
        "name": a.name,
        "description": a.description,
        "language": a.language,
        "framework": a.framework,
        "local_project_id": a.local_project_id,
        "source_path": a.source_path,
        "environment": a.environment,
        "current_version": a.current_version,
        "health_check_url": a.health_check_url,
        "health_check_config": a.health_check_config,
        "monitoring_config": a.monitoring_config,
        "status": a.status,
        "is_monitoring": a.is_monitoring,
        "created_at": a.created_at.isoformat() if a.created_at else None,
        "updated_at": a.updated_at.isoformat() if a.updated_at else None,
    }


@apps_router.get("")
async def list_applications(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    apps = await SecureHealRepository(session).list_applications()
    return {"applications": [_app_dict(a) for a in apps], "total": len(apps)}


@apps_router.post("", status_code=201)
async def register_application(
    req: ApplicationCreateRequest,
    current_user: User = Depends(require_roles("Administrator", "Developer")),
    session: AsyncSession = Depends(get_session),
):
    repo = SecureHealRepository(session)
    if await repo.get_application(req.local_project_id) or await repo.get_application(req.name):
        raise HTTPException(
            status_code=409, detail="Application name or project ID already registered"
        )
    app = Application(
        name=req.name,
        description=req.description,
        language=req.language,
        framework=req.framework,
        local_project_id=req.local_project_id,
        source_path=req.source_path,
        environment=req.environment,
        current_version=req.current_version,
        health_check_url=req.health_check_url,
        health_check_config=req.health_check_config,
        monitoring_config=req.monitoring_config,
        status=req.status,
        is_monitoring=False,
    )
    session.add(app)
    await session.flush()
    await repo.record_audit(
        action="application.registered",
        resource_type="application",
        resource_id=app.id,
        actor_id=current_user.id,
        actor_username=current_user.username,
        actor_role=current_user.role,
    )
    await session.commit()
    return {"application": _app_dict(app)}


@apps_router.get("/{app_id}")
async def get_application(
    app_id: str,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    app = await SecureHealRepository(session).get_application(app_id)
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    envs = list(
        (
            await session.execute(
                select(ApplicationEnvironment).where(
                    ApplicationEnvironment.application_id == app.id
                )
            )
        )
        .scalars()
        .all()
    )
    return {
        "application": _app_dict(app),
        "environments": [
            {"id": e.id, "name": e.name, "base_url": e.base_url, "port": e.port, "status": e.status}
            for e in envs
        ],
    }


@apps_router.post("/{app_id}/monitoring/start")
async def start_app_monitoring(
    app_id: str,
    current_user: User = Depends(require_roles("Administrator", "Developer")),
    session: AsyncSession = Depends(get_session),
):
    app = await SecureHealRepository(session).get_application(app_id)
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    await monitoring_manager.start_monitoring(app.id)
    return {"status": "monitoring_started", "application_id": app.id}


@apps_router.post("/{app_id}/monitoring/stop")
async def stop_app_monitoring(
    app_id: str,
    current_user: User = Depends(require_roles("Administrator", "Developer")),
    session: AsyncSession = Depends(get_session),
):
    app = await SecureHealRepository(session).get_application(app_id)
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    await monitoring_manager.stop_monitoring(app.id)
    return {"status": "monitoring_stopped", "application_id": app.id}


@apps_router.post("/{app_id}/fault/inject")
async def trigger_controlled_fault(
    app_id: str,
    req: FaultTriggerRequest,
    current_user: User = Depends(require_roles("Administrator", "Developer", "Researcher")),
    session: AsyncSession = Depends(get_session),
):
    """Trigger an authorized synthetic fault on the local demo application."""
    app = await SecureHealRepository(session).get_application(app_id)
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    base_url = app.health_check_url.rsplit("/health", 1)[0]
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(
                f"{base_url}/internal/fault/inject",
                json={"fault_type": req.fault_type, "details": req.details},
            )
            resp.raise_for_status()
            fault_res = resp.json()
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Demo app fault injection failed: {exc}")

    probe = await monitoring_manager.collect_once(app.id)
    return {"fault": fault_res, "monitoring_probe": probe}


@apps_router.post("/{app_id}/fault/clear")
async def clear_controlled_fault(
    app_id: str,
    current_user: User = Depends(require_roles("Administrator", "Developer", "Researcher")),
    session: AsyncSession = Depends(get_session),
):
    app = await SecureHealRepository(session).get_application(app_id)
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    base_url = app.health_check_url.rsplit("/health", 1)[0]
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.post(f"{base_url}/internal/fault/clear")
            resp.raise_for_status()
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Demo app fault clear failed: {exc}")
    probe = await monitoring_manager.collect_once(app.id)
    return {"status": "cleared", "monitoring_probe": probe}


@monitoring_router.get("/metrics")
async def list_monitoring_metrics(
    application_id: str | None = None,
    limit: int = Query(default=50, ge=1, le=500),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    stmt = select(MonitoringMetric).order_by(desc(MonitoringMetric.recorded_at)).limit(limit)
    if application_id:
        stmt = stmt.where(MonitoringMetric.application_id == application_id)
    rows = list((await session.execute(stmt)).scalars().all())
    return {
        "metrics": [
            {
                "id": m.id,
                "application_id": m.application_id,
                "cpu_percent": m.cpu_percent,
                "memory_mb": m.memory_mb,
                "memory_percent": m.memory_percent,
                "response_time_ms": m.response_time_ms,
                "request_count": m.request_count,
                "exception_count": m.exception_count,
                "error_rate": m.error_rate,
                "db_connected": m.db_connected,
                "status": m.status,
                "details": m.details,
                "recorded_at": m.recorded_at.isoformat() if m.recorded_at else None,
            }
            for m in rows
        ]
    }


@monitoring_router.post("/probe/{app_id}")
async def probe_now(
    app_id: str,
    current_user: User = Depends(require_roles("Administrator", "Developer", "Researcher")),
    session: AsyncSession = Depends(get_session),
):
    app = await SecureHealRepository(session).get_application(app_id)
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")
    data = await monitoring_manager.collect_once(app.id)
    return {"probe": data}


@monitoring_router.get("/logs")
async def live_logs(
    component: str = "all",
    limit: int = Query(default=100, ge=1, le=500),
    current_user: User = Depends(get_current_user),
):
    return {"logs": get_recent_logs(component=component, limit=limit)}


@notifications_router.get("")
async def list_notifications(
    unread_only: bool = False,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    stmt = select(Notification).order_by(desc(Notification.created_at)).limit(100)
    if unread_only:
        stmt = stmt.where(Notification.is_read.is_(False))
    rows = list((await session.execute(stmt)).scalars().all())
    return {
        "notifications": [
            {
                "id": n.id,
                "incident_id": n.incident_id,
                "severity": n.severity,
                "title": n.title,
                "message": n.message,
                "category": n.category,
                "is_read": n.is_read,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in rows
        ]
    }


@notifications_router.post("/{notif_id}/read")
async def mark_notification_read(
    notif_id: str,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    n = await session.get(Notification, notif_id)
    if not n:
        raise HTTPException(status_code=404, detail="Notification not found")
    n.is_read = True
    await session.commit()
    return {"status": "read", "id": notif_id}


@audit_router.get("")
async def list_audit_entries(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    incident_id: str | None = None,
    action: str | None = None,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    rows, total = await SecureHealRepository(session).list_audit_logs(
        page=page, page_size=page_size, incident_id=incident_id, action=action
    )
    return {
        "items": [
            {
                "id": r.id,
                "actor_username": r.actor_username,
                "actor_role": r.actor_role,
                "action": r.action,
                "resource_type": r.resource_type,
                "resource_id": r.resource_id,
                "incident_id": r.incident_id,
                "details": r.details,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@audit_router.get("/{incident_id}")
async def get_incident_audit(
    incident_id: str,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    repo = SecureHealRepository(session)
    inc = await repo.get_incident_by_id_or_code(incident_id)
    if not inc:
        raise HTTPException(status_code=404, detail="Incident not found")
    rows, total = await repo.list_audit_logs(page=1, page_size=200, incident_id=inc.id)
    return {
        "incident_id": inc.incident_code,
        "total": total,
        "audit_logs": [
            {
                "id": r.id,
                "actor": r.actor_username,
                "role": r.actor_role,
                "action": r.action,
                "details": r.details,
                "timestamp": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ],
    }


@settings_router.get("")
async def get_settings_info(
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    models = list((await session.execute(select(ModelConfiguration))).scalars().all())
    return {
        "environment": settings.validate_environment(),
        "weights": {
            "functional": settings.WEIGHT_FUNCTIONAL,
            "regression": settings.WEIGHT_REGRESSION,
            "security": settings.WEIGHT_SECURITY,
            "performance": settings.WEIGHT_PERFORMANCE,
            "maintainability": settings.WEIGHT_MAINTAINABILITY,
        },
        "model_configurations": [
            {
                "id": m.id,
                "name": m.name,
                "provider": m.provider,
                "model_name": m.model_name,
                "base_url": m.base_url,
                "temperature": m.temperature,
                "timeout_seconds": m.timeout_seconds,
                "is_default": m.is_default,
                "is_enabled": m.is_enabled,
            }
            for m in models
        ],
    }


@settings_router.post("/models")
async def upsert_model_config(
    req: ModelConfigRequest,
    current_user: User = Depends(require_roles("Administrator")),
    session: AsyncSession = Depends(get_session),
):
    existing = (
        await session.execute(select(ModelConfiguration).where(ModelConfiguration.name == req.name))
    ).scalar_one_or_none()
    if existing:
        existing.provider = req.provider
        existing.model_name = req.model_name
        existing.base_url = req.base_url
        existing.temperature = req.temperature
        existing.timeout_seconds = req.timeout_seconds
        existing.is_default = req.is_default
        existing.is_enabled = req.is_enabled
        cfg = existing
    else:
        cfg = ModelConfiguration(**req.model_dump())
        session.add(cfg)
    await session.commit()
    return {"status": "saved", "name": cfg.name}


@settings_router.post("/backup")
async def trigger_db_backup(
    current_user: User = Depends(require_roles("Administrator")),
    session: AsyncSession = Depends(get_session),
):
    path = backup_sqlite_database()
    await SecureHealRepository(session).record_audit(
        action="database.backup",
        resource_type="database",
        actor_id=current_user.id,
        actor_username=current_user.username,
        actor_role=current_user.role,
        details={"backup_path": path or "postgresql_external"},
    )
    await session.commit()
    return {"status": "backup_created" if path else "not_applicable", "backup_path": path}


@events_router.get("/recent")
async def get_recent_events(
    limit: int = Query(default=50, ge=1, le=200),
    current_user: User = Depends(get_current_user),
):
    return {"events": event_bus.get_recent(limit=limit)}


@events_router.get("")
async def sse_stream(
    request: Request,
    last_event_id: int | None = Query(default=None),
    token: str | None = Query(default=None, include_in_schema=False),
):
    # Authenticate and release the database session BEFORE opening the infinite SSE stream
    auth_header = request.headers.get("Authorization", "")
    raw_token = auth_header[7:].strip() if auth_header.startswith("Bearer ") else token
    if not raw_token:
        raise HTTPException(status_code=401, detail="Authentication required")
    try:
        payload = decode_access_token(raw_token)
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired authentication token")
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(status_code=401, detail="Invalid token subject")

    async with db_session.async_session_factory() as session:
        user = (await session.execute(select(User).where(User.id == user_id))).scalar_one_or_none()
        if not user or not user.is_active:
            raise HTTPException(status_code=401, detail="User account not found or inactive")
        username = user.username

    header_id = request.headers.get("Last-Event-ID")
    resolved_last = int(header_id) if header_id and header_id.isdigit() else last_event_id

    async def _gen():
        yield f"event: connected\ndata: {json.dumps({'user': username})}\n\n"
        async for evt in event_bus.subscribe(last_event_id=resolved_last):
            if await request.is_disconnected():
                break
            yield evt.to_sse()
            await asyncio.sleep(0)

    return StreamingResponse(
        _gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "Connection": "keep-alive"},
    )
