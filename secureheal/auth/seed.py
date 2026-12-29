"""Seed default local demo users and default model configurations safely."""

from __future__ import annotations

import logging

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from secureheal.auth.security import hash_password
from secureheal.config import settings
from secureheal.db.models import ModelConfiguration, User

logger = logging.getLogger("secureheal.auth.seed")

DEFAULT_USERS = [
    (
        "admin",
        "admin@secureheal.local",
        "System Administrator",
        "Administrator",
        "Admin@SecureHeal1!",
    ),
    ("developer", "dev@secureheal.local", "Lead Developer", "Developer", "Dev@SecureHeal1!"),
    (
        "reviewer",
        "reviewer@secureheal.local",
        "Security Reviewer",
        "Reviewer",
        "Reviewer@SecureHeal1!",
    ),
    (
        "researcher",
        "researcher@secureheal.local",
        "Research Scientist",
        "Researcher",
        "Research@SecureHeal1!",
    ),
    (
        "viewer",
        "viewer@secureheal.local",
        "Read-Only Auditor",
        "Read-only Viewer",
        "Viewer@SecureHeal1!",
    ),
]


async def seed_default_users_and_models(session: AsyncSession) -> None:
    """Create initial role accounts and model config if database is empty."""
    user_count = (await session.execute(select(func.count(User.id)))).scalar_one()
    if user_count == 0:
        for username, email, full_name, role, pwd in DEFAULT_USERS:
            session.add(
                User(
                    username=username,
                    email=email,
                    full_name=full_name,
                    password_hash=hash_password(pwd),
                    role=role,
                    is_active=True,
                )
            )
        await session.flush()
        logger.info("Seeded %d default RBAC user accounts.", len(DEFAULT_USERS))

    model_count = (await session.execute(select(func.count(ModelConfiguration.id)))).scalar_one()
    if model_count == 0:
        session.add_all(
            [
                ModelConfiguration(
                    name="gemini-default",
                    provider="google_gemini",
                    model_name=settings.MODEL_NAME,
                    temperature=0.1,
                    timeout_seconds=settings.AI_TIMEOUT_SECONDS,
                    is_default=True,
                    is_enabled=True,
                ),
                ModelConfiguration(
                    name="openai-compatible",
                    provider="openai_compatible",
                    model_name="gpt-4o-mini",
                    base_url=settings.OPENAI_BASE_URL or "https://api.openai.com/v1",
                    temperature=0.1,
                    timeout_seconds=settings.AI_TIMEOUT_SECONDS,
                    is_default=False,
                    is_enabled=True,
                ),
                ModelConfiguration(
                    name="ollama-local",
                    provider="ollama",
                    model_name="ollama/qwen2.5-coder:7b",
                    base_url=settings.OLLAMA_BASE_URL,
                    temperature=0.1,
                    timeout_seconds=settings.AI_TIMEOUT_SECONDS,
                    is_default=False,
                    is_enabled=True,
                ),
            ]
        )
        await session.flush()
