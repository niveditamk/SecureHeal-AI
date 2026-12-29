"""Centralized configuration and environment validation for SecureHeal-AI."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from pydantic import Field
from pydantic_settings import BaseSettings

PROJECT_ROOT = Path(__file__).resolve().parents[1]


class Settings(BaseSettings):
    """Global application settings loaded from .env or environment variables."""

    # --- Application ---
    APP_NAME: str = "SecureHeal-AI"
    APP_VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"
    RUNTIME_DATA_DIR: str = str(PROJECT_ROOT / "runtime_data")
    DEMO_WORKSPACE_DIR: str = str(PROJECT_ROOT / "runtime_data" / "demo_workspace")

    # --- AI Providers ---
    OPENAI_API_KEY: str = ""
    OPENAI_BASE_URL: str = ""
    GOOGLE_API_KEY: str = ""
    OLLAMA_BASE_URL: str = "http://localhost:11434"
    MODEL_NAME: str = "gemini-2.0-flash"
    AI_TIMEOUT_SECONDS: int = 60
    AI_MAX_RETRIES: int = 2

    # --- Database ---
    DATABASE_URL: str = f"sqlite+aiosqlite:///{(PROJECT_ROOT / 'runtime_data' / 'secureheal.db').as_posix()}"
    DATABASE_FALLBACK_SQLITE: bool = True
    SQLITE_FALLBACK_PATH: str = str(PROJECT_ROOT / "runtime_data" / "secureheal.db")

    # --- Authentication & Security ---
    JWT_SECRET_KEY: str = "secureheal-local-dev-jwt-secret-change-in-prod"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 480
    ALLOW_SELF_REGISTRATION: bool = True

    # --- Security Tools ---
    SEMGREP_RULES: str = "auto"
    ZAP_API_URL: str = "http://localhost:8080"

    # --- Telemetry & Monitoring ---
    OTEL_EXPORTER_OTLP_ENDPOINT: str = "http://localhost:4317"
    MONITORING_INTERVAL_SECONDS: int = 5
    CPU_ALERT_THRESHOLD: float = 90.0
    MEMORY_ALERT_THRESHOLD: float = 90.0
    LATENCY_ALERT_THRESHOLD_MS: float = 2000.0
    ERROR_RATE_ALERT_THRESHOLD: float = 0.15

    # --- Pipeline & Repair Governance ---
    MAX_RETRIES: int = 3
    PATCH_TIMEOUT_SECONDS: int = 300
    ALLOW_EXTERNAL_PRODUCTION_DEPLOY: bool = False

    # --- Candidate Ranking Weights (must sum to 1.0) ---
    WEIGHT_FUNCTIONAL: float = 0.30
    WEIGHT_REGRESSION: float = 0.25
    WEIGHT_SECURITY: float = 0.20
    WEIGHT_PERFORMANCE: float = 0.15
    WEIGHT_MAINTAINABILITY: float = 0.10

    # --- URLs & Ports ---
    SECUREHEAL_API_URL: str = "http://127.0.0.1:8000"
    FRONTEND_URL: str = "http://127.0.0.1:5173"
    DEMO_APP_PORT: int = 8080

    # --- CORS ---
    CORS_ORIGINS: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
            "http://localhost:8501",
            "http://127.0.0.1:8501",
            "http://localhost:3000",
        ]
    )

    model_config = {
        "env_file": str(PROJECT_ROOT / ".env"),
        "env_file_encoding": "utf-8",
        "extra": "ignore",
    }

    def ensure_runtime_dirs(self) -> None:
        """Create required local runtime directories safely."""
        for d in (
            Path(self.RUNTIME_DATA_DIR),
            Path(self.RUNTIME_DATA_DIR) / "logs",
            Path(self.RUNTIME_DATA_DIR) / "backups",
            Path(self.RUNTIME_DATA_DIR) / "snapshots",
            Path(self.RUNTIME_DATA_DIR) / "twins",
            Path(self.RUNTIME_DATA_DIR) / "exports",
            Path(self.DEMO_WORKSPACE_DIR),
        ):
            d.mkdir(parents=True, exist_ok=True)

    def ai_provider_status(self) -> dict[str, Any]:
        """Report configured AI providers without exposing secret values."""
        has_google = bool(
            self.GOOGLE_API_KEY and "your-google-api-key" not in self.GOOGLE_API_KEY
        )
        has_openai = bool(
            self.OPENAI_API_KEY and "your-openai-key" not in self.OPENAI_API_KEY
        )
        active_provider = None
        if has_google and self.MODEL_NAME.startswith("gemini"):
            active_provider = "google_gemini"
        elif has_openai:
            active_provider = "openai_compatible"
        elif self.MODEL_NAME.startswith("ollama/"):
            active_provider = "ollama"
        return {
            "active_provider": active_provider,
            "model_name": self.MODEL_NAME,
            "google_configured": has_google,
            "openai_configured": has_openai,
            "ollama_url": self.OLLAMA_BASE_URL,
            "available": active_provider is not None,
        }

    def validate_environment(self) -> dict[str, Any]:
        """Return non-secret environment health diagnostics."""
        self.ensure_runtime_dirs()
        weights_sum = round(
            self.WEIGHT_FUNCTIONAL
            + self.WEIGHT_REGRESSION
            + self.WEIGHT_SECURITY
            + self.WEIGHT_PERFORMANCE
            + self.WEIGHT_MAINTAINABILITY,
            4,
        )
        return {
            "app": self.APP_NAME,
            "version": self.APP_VERSION,
            "environment": self.ENVIRONMENT,
            "database_backend": "postgresql" if "postgresql" in self.DATABASE_URL else "sqlite",
            "sqlite_fallback_enabled": self.DATABASE_FALLBACK_SQLITE,
            "ai_provider": self.ai_provider_status(),
            "external_prod_deploy_disabled": not self.ALLOW_EXTERNAL_PRODUCTION_DEPLOY,
            "weights_valid": abs(weights_sum - 1.0) < 1e-3,
            "runtime_dir_exists": os.path.isdir(self.RUNTIME_DATA_DIR),
        }


settings = Settings()
