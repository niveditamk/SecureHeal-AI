"""Base class and typed contracts for all six SecureHeal-AI agents."""

from __future__ import annotations

import asyncio
import json
import logging
import re
import time
from abc import ABC, abstractmethod
from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, Field

from secureheal.config import settings
from secureheal.core.events import event_bus
from secureheal.core.redaction import redact_data
from secureheal.orchestrator.state import SecureHealState

logger = logging.getLogger("secureheal.agents")


class ProviderUnavailableError(RuntimeError):
    """Raised when no configured AI provider is available (never silently faked)."""


class AgentExecutionRecord(BaseModel):
    """Typed execution telemetry and decision record returned by every agent."""

    agent_name: str
    role: str
    status: str  # COMPLETED | FAILED | SKIPPED | UNAVAILABLE | TIMEOUT
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())
    duration_ms: float = 0.0
    retry_count: int = 0
    evidence_refs: list[str] = Field(default_factory=list)
    decision_summary: str = ""
    error: str | None = None


def parse_json_payload(raw_text: str) -> Any:
    """Extract JSON object/array from LLM response, stripping optional markdown fences."""
    cleaned = raw_text.strip()
    fence = re.search(r"```(?:json)?\s*([\s\S]*?)```", cleaned, re.IGNORECASE)
    if fence:
        cleaned = fence.group(1).strip()
    return json.loads(cleaned)


class BaseAgent(ABC):
    """Base agent providing redacted LLM access, timeouts, bounded retries, and audit events."""

    name: str = "base_agent"
    role: str = "Base Agent"

    def get_llm(self, temperature: float = 0.1) -> Any:
        """Return a configured LangChain chat model or raise ProviderUnavailableError."""
        model_name = settings.MODEL_NAME
        status = settings.ai_provider_status()

        if not status["available"]:
            raise ProviderUnavailableError(
                "No AI provider API key or local Ollama model configured. "
                "Set GOOGLE_API_KEY, OPENAI_API_KEY, or MODEL_NAME=ollama/<model> in .env"
            )

        if status["active_provider"] == "google_gemini":
            from langchain_google_genai import ChatGoogleGenerativeAI

            return ChatGoogleGenerativeAI(
                model=model_name,
                google_api_key=settings.GOOGLE_API_KEY,
                temperature=temperature,
            )

        if status["active_provider"] == "openai_compatible":
            from langchain_openai import ChatOpenAI

            kwargs: dict[str, Any] = {
                "model": model_name if not model_name.startswith("gemini") else "gpt-4o-mini",
                "api_key": settings.OPENAI_API_KEY,
                "temperature=temperature": None,
            }
            kwargs.pop("temperature=temperature")
            kwargs["temperature"] = temperature
            if settings.OPENAI_BASE_URL:
                kwargs["base_url"] = settings.OPENAI_BASE_URL
            return ChatOpenAI(**kwargs)

        # Ollama via OpenAI-compatible local endpoint
        from langchain_openai import ChatOpenAI
        from pydantic import SecretStr

        ollama_model = model_name.split("/", 1)[-1]
        return ChatOpenAI(
            model=ollama_model,
            api_key=SecretStr("ollama"),
            base_url=f"{settings.OLLAMA_BASE_URL.rstrip('/')}/v1",
            temperature=temperature,
        )

    async def invoke_llm_json(
        self,
        messages: list[Any],
        temperature: float = 0.1,
        max_retries: int | None = None,
    ) -> tuple[Any, int]:
        """Invoke LLM with timeout and bounded retries, redacting sensitive content."""
        retries = settings.AI_MAX_RETRIES if max_retries is None else max_retries
        llm = self.get_llm(temperature=temperature)
        last_err: Exception | None = None

        # Redact message contents before sending to external provider
        for msg in messages:
            if hasattr(msg, "content") and isinstance(msg.content, str):
                msg.content = redact_data(msg.content)

        for attempt in range(retries + 1):
            try:
                response = await asyncio.wait_for(
                    llm.ainvoke(messages),
                    timeout=settings.AI_TIMEOUT_SECONDS,
                )
                return parse_json_payload(str(response.content)), attempt
            except (asyncio.TimeoutError, json.JSONDecodeError, Exception) as exc:
                last_err = exc
                logger.warning(
                    "[%s] Attempt %d/%d failed: %s", self.name, attempt + 1, retries + 1, exc
                )
                if attempt < retries:
                    await asyncio.sleep(0.5 * (attempt + 1))

        raise RuntimeError(f"Agent {self.name} failed after {retries + 1} attempts: {last_err}")

    def log_action(
        self,
        state: SecureHealState,
        action: str,
        details: dict | None = None,
        status: str = "COMPLETED",
        duration_ms: float = 0.0,
        evidence_refs: list[str] | None = None,
    ) -> list[dict]:
        """Append a structured, redacted audit entry and emit an SSE event."""
        safe_details = redact_data(details or {})
        entry = {
            "phase": state.get("current_phase", self.name),
            "agent": self.name,
            "role": self.role,
            "status": status,
            "action": action,
            "details": safe_details,
            "evidence_refs": evidence_refs or [],
            "duration_ms": duration_ms,
            "timestamp": datetime.now(timezone.utc).isoformat(),
        }
        log = list(state.get("workflow_log", []))
        log.append(entry)
        logger.info(
            "[%s] (%s, %.1fms) %s — %s", self.name, status, duration_ms, action, safe_details
        )
        event_bus.publish(
            "agent.activity",
            {
                "incident_id": state.get("incident_id"),
                **entry,
            },
        )
        return log

    def start_timer(self) -> float:
        event_bus.publish(
            "agent.started",
            {
                "incident_id": None,
                "agent": self.name,
                "role": self.role,
                "timestamp": datetime.now(timezone.utc).isoformat(),
            },
        )
        return time.perf_counter()

    @abstractmethod
    async def execute(self, state: SecureHealState) -> dict:
        """Run the agent's logic and return typed state updates."""
        ...
