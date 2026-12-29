"""Database engine, session factory, Postgres->SQLite fallback, and backup helpers."""

from __future__ import annotations

import logging
import shutil
from datetime import datetime, timezone
from pathlib import Path
from typing import AsyncGenerator

from sqlalchemy import text
from sqlalchemy.ext.asyncio import (
    AsyncEngine,
    AsyncSession,
    async_sessionmaker,
    create_async_engine,
)

from secureheal.config import settings
from secureheal.db.models import Base

logger = logging.getLogger("secureheal.db")


def _build_engine(db_url: str) -> AsyncEngine:
    kwargs: dict = {"echo": False, "future": True}
    if db_url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
    return create_async_engine(db_url, **kwargs)


settings.ensure_runtime_dirs()
active_database_url: str = settings.DATABASE_URL
engine: AsyncEngine = _build_engine(active_database_url)
async_session_factory: async_sessionmaker[AsyncSession] = async_sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)


def reconfigure_engine(db_url: str) -> None:
    """Switch active SQLAlchemy engine and session factory (used for fallback & tests)."""
    global active_database_url, engine, async_session_factory
    active_database_url = db_url
    engine = _build_engine(db_url)
    async_session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)


async def init_db() -> str:
    """Initialize database connectivity, falling back to SQLite if Postgres is unavailable."""
    global engine, async_session_factory, active_database_url
    settings.ensure_runtime_dirs()
    try:
        async with engine.begin() as conn:
            await conn.execute(text("SELECT 1"))
            await conn.run_sync(Base.metadata.create_all)
        logger.info(
            "Database initialized successfully (%s)",
            "sqlite" if active_database_url.startswith("sqlite") else "postgresql",
        )
        return active_database_url
    except Exception as exc:
        if settings.DATABASE_FALLBACK_SQLITE and not active_database_url.startswith("sqlite"):
            logger.warning(
                "Primary database unreachable (%s); falling back to local SQLite at %s",
                type(exc).__name__,
                settings.SQLITE_FALLBACK_PATH,
            )
            await engine.dispose()
            sqlite_url = f"sqlite+aiosqlite:///{Path(settings.SQLITE_FALLBACK_PATH).as_posix()}"
            reconfigure_engine(sqlite_url)
            async with engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
            logger.info("SQLite fallback database initialized at %s", settings.SQLITE_FALLBACK_PATH)
            return active_database_url
        raise


async def check_db_health() -> dict[str, str | bool]:
    """Verify live database connectivity."""
    try:
        async with async_session_factory() as session:
            await session.execute(text("SELECT 1"))
        return {
            "connected": True,
            "backend": "sqlite" if active_database_url.startswith("sqlite") else "postgresql",
        }
    except Exception as exc:
        return {"connected": False, "backend": "unknown", "error": str(exc)}


async def dispose_db() -> None:
    """Dispose active database connections cleanly."""
    await engine.dispose()


async def get_session() -> AsyncGenerator[AsyncSession, None]:
    """Yield an async database session."""
    async with async_session_factory() as session:
        yield session


def backup_sqlite_database() -> str | None:
    """Create a timestamped backup copy of the active SQLite database file."""
    if not active_database_url.startswith("sqlite"):
        return None
    db_path_str = active_database_url.split("///", 1)[-1]
    db_path = Path(db_path_str)
    if not db_path.exists():
        return None
    backup_dir = Path(settings.RUNTIME_DATA_DIR) / "backups"
    backup_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now(timezone.utc).strftime("%Y%m%d_%H%M%S")
    dest = backup_dir / f"secureheal_backup_{ts}.db"
    shutil.copy2(db_path, dest)
    logger.info("Database backup created at %s", dest)
    return str(dest)
