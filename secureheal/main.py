"""FastAPI application entry point for SecureHeal-AI."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from prometheus_client import CONTENT_TYPE_LATEST, generate_latest

import secureheal.db.session as db_session
from secureheal.auth.seed import seed_default_users_and_models
from secureheal.config import settings
from secureheal.core.logging_config import configure_logging
from secureheal.db.session import check_db_health, dispose_db, init_db
from secureheal.knowledge.retrieval import knowledge_base
from secureheal.monitoring.service import monitoring_manager, seed_default_applications

configure_logging()
logger = logging.getLogger("secureheal")


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Graceful startup and shutdown lifecycle."""
    logger.info("SecureHeal-AI starting up …")
    settings.ensure_runtime_dirs()
    await init_db()
    async with db_session.async_session_factory() as session:
        await seed_default_users_and_models(session)
        await session.commit()
    await seed_default_applications()
    knowledge_base.initialize(persist_directory=f"{settings.RUNTIME_DATA_DIR}/chroma_data")
    await monitoring_manager.start_all_enabled()
    logger.info("SecureHeal-AI ready.")
    yield
    logger.info("SecureHeal-AI shutting down …")
    await monitoring_manager.stop_all()
    await dispose_db()


app = FastAPI(
    title="SecureHeal-AI",
    description=(
        "An Explainable Multi-Agent AI Framework for Causal Root Cause Analysis, "
        "Security-Constrained Automated Program Repair and Human-Verified Self-Healing "
        "of Cloud-Native Applications."
    ),
    version=settings.APP_VERSION,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health", tags=["system"])
async def health():
    """Liveness health-check endpoint."""
    return {
        "status": "healthy",
        "version": settings.APP_VERSION,
        "environment": settings.ENVIRONMENT,
    }


@app.get("/ready", tags=["system"])
async def ready():
    """Readiness probe verifying database connectivity and configuration."""
    db_status = await check_db_health()
    env_status = settings.validate_environment()
    is_ready = bool(db_status.get("connected"))
    return {
        "ready": is_ready,
        "database": db_status,
        "ai_provider": env_status["ai_provider"],
        "external_prod_deploy_disabled": env_status["external_prod_deploy_disabled"],
    }


@app.get("/metrics", tags=["observability"])
async def prometheus_metrics():
    """Expose Prometheus runtime metrics."""
    return PlainTextResponse(
        content=generate_latest().decode("utf-8"), media_type=CONTENT_TYPE_LATEST
    )


from secureheal.api.routes import router as api_router  # noqa: E402

app.include_router(api_router)
