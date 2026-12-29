"""Real-time application monitoring engine using psutil and live HTTP health/metrics probes.

Measures actual host/process CPU, RAM, response latency, request/exception counters,
error rates, and database connectivity. Automatically creates deduplicated, redacted
incidents when configured failure conditions are detected.
"""

from __future__ import annotations

import asyncio
import logging
import shutil
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
import psutil
from sqlalchemy import select

import secureheal.db.session as db_session
from secureheal.config import PROJECT_ROOT, settings
from secureheal.core.events import event_bus
from secureheal.core.redaction import redact_data
from secureheal.db.models import (
    Application,
    ApplicationEnvironment,
    Evidence,
    MonitoringMetric,
)
from secureheal.db.repository import SecureHealRepository

logger = logging.getLogger("secureheal.monitoring")


async def seed_default_applications() -> None:
    """Register the authorized local demonstration applications if not already present."""
    demo_src = PROJECT_ROOT / "target_services" / "python_fastapi"
    demo_ws = Path(settings.DEMO_WORKSPACE_DIR) / "python_fastapi"
    if demo_src.exists() and not demo_ws.exists():
        shutil.copytree(demo_src, demo_ws, ignore=shutil.ignore_patterns("__pycache__", "*.db"))

    async with db_session.async_session_factory() as session:
        existing = (
            await session.execute(
                select(Application).where(Application.local_project_id == "python-fastapi-demo")
            )
        ).scalar_one_or_none()

        if not existing:
            app_py = Application(
                name="python-fastapi-target",
                description=(
                    "Authorized local FastAPI demonstration service with controlled "
                    "synthetic CWE and reliability scenarios."
                ),
                language="python",
                framework="fastapi",
                local_project_id="python-fastapi-demo",
                source_path=str(demo_ws if demo_ws.exists() else demo_src),
                environment="local_demo",
                current_version="1.0.0",
                health_check_url=f"http://127.0.0.1:{settings.DEMO_APP_PORT}/health",
                health_check_config={"timeout_seconds": 3.0, "expected_status": 200},
                monitoring_config={
                    "interval_seconds": settings.MONITORING_INTERVAL_SECONDS,
                    "auto_incident": True,
                },
                status="registered",
                is_monitoring=True,
            )
            session.add(app_py)
            await session.flush()
            session.add(
                ApplicationEnvironment(
                    application_id=app_py.id,
                    name="local_demo",
                    base_url=f"http://127.0.0.1:{settings.DEMO_APP_PORT}",
                    port=settings.DEMO_APP_PORT,
                    start_command=(
                        "python -m uvicorn target_services.python_fastapi.app.main:app "
                        f"--host 127.0.0.1 --port {settings.DEMO_APP_PORT}"
                    ),
                    working_dir=str(PROJECT_ROOT),
                    status="configured",
                )
            )

        java_src = PROJECT_ROOT / "target_services" / "java_spring_boot"
        existing_java = (
            await session.execute(
                select(Application).where(Application.local_project_id == "java-spring-demo")
            )
        ).scalar_one_or_none()
        if not existing_java and java_src.exists():
            app_java = Application(
                name="java-spring-target",
                description="Authorized local Java Spring Boot demonstration service.",
                language="java",
                framework="spring-boot",
                local_project_id="java-spring-demo",
                source_path=str(java_src),
                environment="local_demo",
                current_version="1.0.0",
                health_check_url="http://127.0.0.1:9002/actuator/health",
                health_check_config={"timeout_seconds": 3.0, "expected_status": 200},
                monitoring_config={"interval_seconds": 10, "auto_incident": False},
                status="registered",
                is_monitoring=False,
            )
            session.add(app_java)
        await session.commit()


class MonitoringManager:
    """Background monitor polling registered applications and generating real telemetry."""

    def __init__(self) -> None:
        self._tasks: dict[str, asyncio.Task[None]] = {}
        self._running = False

    async def start_all_enabled(self) -> None:
        """Start monitoring loops for all applications marked is_monitoring=True."""
        self._running = True
        async with db_session.async_session_factory() as session:
            apps = list(
                (
                    await session.execute(
                        select(Application).where(Application.is_monitoring.is_(True))
                    )
                )
                .scalars()
                .all()
            )
        for app in apps:
            await self.start_monitoring(app.id)

    async def stop_all(self) -> None:
        self._running = False
        for app_id in list(self._tasks.keys()):
            await self.stop_monitoring(app_id)

    async def start_monitoring(self, application_id: str) -> None:
        if application_id in self._tasks and not self._tasks[application_id].done():
            return
        async with db_session.async_session_factory() as session:
            app = await session.get(Application, application_id)
            if app:
                app.is_monitoring = True
                await session.commit()
        self._tasks[application_id] = asyncio.create_task(self._monitor_loop(application_id))
        logger.info("Started live monitoring for application %s", application_id)

    async def stop_monitoring(self, application_id: str) -> None:
        task = self._tasks.pop(application_id, None)
        if task and not task.done():
            task.cancel()
            try:
                await task
            except asyncio.CancelledError:
                pass
        async with db_session.async_session_factory() as session:
            app = await session.get(Application, application_id)
            if app:
                app.is_monitoring = False
                await session.commit()
        logger.info("Stopped live monitoring for application %s", application_id)

    async def _monitor_loop(self, application_id: str) -> None:
        while self._running:
            interval = settings.MONITORING_INTERVAL_SECONDS
            try:
                async with db_session.async_session_factory() as session:
                    app = await session.get(Application, application_id)
                    if not app or not app.is_monitoring:
                        break
                    interval = int(
                        app.monitoring_config.get(
                            "interval_seconds", settings.MONITORING_INTERVAL_SECONDS
                        )
                    )
                await self.collect_once(application_id)
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.warning("Monitoring probe error for %s: %s", application_id, exc)
            await asyncio.sleep(max(2, interval))

    async def collect_once(self, application_id: str) -> dict[str, Any]:
        """Collect one real measurement sample from host + application endpoints."""
        async with db_session.async_session_factory() as session:
            app = await session.get(Application, application_id)
            if not app:
                return {"error": "Application not found"}

            # Real host CPU & RAM measurement via psutil
            cpu_percent = float(psutil.cpu_percent(interval=0.05))
            mem = psutil.virtual_memory()
            memory_percent = float(mem.percent)
            memory_mb = round(mem.used / (1024 * 1024), 2)

            # Live HTTP health & /metrics probe
            base_url = app.health_check_url.rsplit("/health", 1)[0]
            metrics_url = f"{base_url}/metrics"
            timeout = float(app.health_check_config.get("timeout_seconds", 3.0))

            response_time_ms = 0.0
            status = "healthy"
            db_connected = True
            request_count = 0
            exception_count = 0
            error_rate = 0.0
            probe_details: dict[str, Any] = {}
            failure_reason: str | None = None
            classification = "performance_degradation"

            t0 = time.perf_counter()
            try:
                async with httpx.AsyncClient(timeout=timeout) as client:
                    health_resp = await client.get(app.health_check_url)
                    response_time_ms = round((time.perf_counter() - t0) * 1000, 2)
                    health_json = {}
                    try:
                        health_json = health_resp.json()
                    except Exception:
                        pass
                    probe_details["health_status_code"] = health_resp.status_code
                    probe_details["health_body"] = redact_data(health_json)

                    if health_resp.status_code >= 500 or health_json.get("status") == "unhealthy":
                        status = "unhealthy"
                        db_connected = bool(health_json.get("db_connected", False))
                        failure_reason = (
                            health_json.get("error")
                            or f"Health check returned HTTP {health_resp.status_code}"
                        )
                        classification = (
                            "database_connection_failure"
                            if not db_connected
                            else "application_failure"
                        )
                    elif response_time_ms > settings.LATENCY_ALERT_THRESHOLD_MS:
                        status = "degraded"
                        failure_reason = f"High response latency: {response_time_ms} ms"
                        classification = "api_timeout"

                    try:
                        m_resp = await client.get(metrics_url)
                        if m_resp.status_code == 200:
                            m_data = m_resp.json()
                            request_count = int(m_data.get("request_count", 0))
                            exception_count = int(m_data.get("exception_count", 0))
                            error_rate = float(m_data.get("error_rate", 0.0))
                            probe_details["active_fault"] = m_data.get("active_fault")
                            if (
                                error_rate > settings.ERROR_RATE_ALERT_THRESHOLD
                                and exception_count >= 2
                            ):
                                status = "degraded" if status == "healthy" else status
                                failure_reason = (
                                    failure_reason
                                    or f"Elevated error rate: {error_rate:.1%} "
                                    f"({exception_count} exceptions)"
                                )
                                classification = m_data.get("active_fault") or "exception_spike"
                    except Exception:
                        pass

            except Exception as exc:
                response_time_ms = round((time.perf_counter() - t0) * 1000, 2)
                status = "unreachable"
                db_connected = False
                failure_reason = f"Health endpoint unreachable: {type(exc).__name__}: {exc}"
                classification = "startup_failure"
                probe_details["error"] = str(exc)

            if (
                cpu_percent > settings.CPU_ALERT_THRESHOLD
                or memory_percent > settings.MEMORY_ALERT_THRESHOLD
            ):
                status = "degraded" if status == "healthy" else status
                failure_reason = (
                    failure_reason
                    or f"Resource exhaustion (CPU {cpu_percent}%, RAM {memory_percent}%)"
                )
                classification = "resource_exhaustion"

            metric = MonitoringMetric(
                application_id=app.id,
                cpu_percent=cpu_percent,
                memory_mb=memory_mb,
                memory_percent=memory_percent,
                response_time_ms=response_time_ms,
                request_count=request_count,
                exception_count=exception_count,
                error_rate=error_rate,
                db_connected=db_connected,
                status=status,
                details=redact_data(probe_details),
            )
            session.add(metric)
            app.status = status
            await session.flush()

            payload = {
                "application_id": app.id,
                "application_name": app.name,
                "cpu_percent": cpu_percent,
                "memory_mb": memory_mb,
                "memory_percent": memory_percent,
                "response_time_ms": response_time_ms,
                "request_count": request_count,
                "exception_count": exception_count,
                "error_rate": error_rate,
                "db_connected": db_connected,
                "status": status,
                "recorded_at": datetime.now(timezone.utc).isoformat(),
            }
            event_bus.publish("monitoring.metric", payload)

            # Auto-create deduplicated incident if failure detected and auto_incident enabled
            created_incident_code: str | None = None
            auto_inc = bool(app.monitoring_config.get("auto_incident", True))
            if failure_reason and status in ("unhealthy", "degraded") and auto_inc:
                repo = SecureHealRepository(session)
                dedup_key = f"{app.id}:{classification}"
                open_inc = await repo.find_open_incident_by_dedup(dedup_key)
                if not open_inc:
                    code = f"INC-{uuid.uuid4().hex[:6].upper()}"
                    inc = await repo.create_incident(
                        incident_code=code,
                        application_id=app.id,
                        service_name=app.name,
                        language=app.language,
                        classification=classification,
                        severity="critical" if status == "unhealthy" else "high",
                        status="detected",
                        title=f"Auto-detected {classification} on {app.name}",
                        description=failure_reason,
                        dedup_key=dedup_key,
                        application_version=app.current_version,
                    )
                    ev = Evidence(
                        incident_id=inc.id,
                        source="api_event",
                        evidence_type="monitoring_alert",
                        severity=inc.severity,
                        content=redact_data(
                            {
                                "failure_reason": failure_reason,
                                "telemetry": payload,
                                "probe": probe_details,
                            }
                        ),
                        redacted=True,
                    )
                    session.add(ev)
                    await repo.create_notification(
                        title=f"Incident {code} Created",
                        message=f"{app.name}: {failure_reason}",
                        severity=inc.severity,
                        category="incident",
                        incident_id=inc.id,
                    )
                    event_bus.publish(
                        "incident.created",
                        {
                            "incident_id": inc.id,
                            "incident_code": code,
                            "service_name": app.name,
                            "classification": classification,
                            "severity": inc.severity,
                        },
                        dedup_key=f"inc:{dedup_key}",
                    )
                    created_incident_code = code

            await session.commit()
            payload["created_incident_code"] = created_incident_code
            return payload


monitoring_manager = MonitoringManager()
