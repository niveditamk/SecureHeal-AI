"""Alembic migration environment configured for SecureHeal-AI ORM models."""

from __future__ import annotations

from logging.config import fileConfig

from alembic import context
from sqlalchemy import engine_from_config, pool

from secureheal.config import settings
from secureheal.db.models import Base

config = context.config

if config.config_file_name is not None:
    fileConfig(config.config_file_name)

target_metadata = Base.metadata


def _sync_url() -> str:
    from pathlib import Path
    from sqlalchemy import create_engine, text

    url = settings.DATABASE_URL
    if "+aiosqlite" in url:
        return url.replace("+aiosqlite", "")
    if "+asyncpg" in url:
        pg_url = url.replace("+asyncpg", "+psycopg2")
        if settings.DATABASE_FALLBACK_SQLITE:
            try:
                eng = create_engine(pg_url, connect_args={"connect_timeout": 2})
                with eng.connect() as conn:
                    conn.execute(text("SELECT 1"))
                eng.dispose()
                return pg_url
            except Exception:
                return f"sqlite:///{Path(settings.SQLITE_FALLBACK_PATH).as_posix()}"
        return pg_url
    return url


def run_migrations_offline() -> None:
    url = config.get_main_option("sqlalchemy.url") or _sync_url()
    context.configure(
        url=url,
        target_metadata=target_metadata,
        literal_binds=True,
        dialect_opts={"paramstyle": "named"},
    )
    with context.begin_transaction():
        context.run_migrations()


def run_migrations_online() -> None:
    settings.ensure_runtime_dirs()
    cfg = config.get_section(config.config_ini_section, {})
    cfg["sqlalchemy.url"] = _sync_url()

    connectable = engine_from_config(
        cfg,
        prefix="sqlalchemy.",
        poolclass=pool.NullPool,
    )
    with connectable.connect() as connection:
        context.configure(connection=connection, target_metadata=target_metadata)
        with context.begin_transaction():
            context.run_migrations()


if context.is_offline_mode():
    run_migrations_offline()
else:
    run_migrations_online()
