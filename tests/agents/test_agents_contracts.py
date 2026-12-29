"""Agent contract, redaction, ProviderUnavailable, and Workflow 2 retry tests."""

from __future__ import annotations

import pytest

from secureheal.agents.repair_generation import RepairGenerationAgent
from secureheal.agents.threat_detection import ThreatDetectionAgent
from secureheal.config import settings
from secureheal.core.redaction import redact_data
from secureheal.orchestrator.graph import should_continue_after_verification


def test_secret_redaction_strips_keys_and_passwords():
    sample = {
        "api_key": "sk-proj-secret1234567890",
        "log": (
            "Connecting to postgresql://admin:SuperPass123@localhost:5432/db "
            "with Bearer eyJhbGciOiJIUzI1NiJ9.abc.def"
        ),
    }
    cleaned = redact_data(sample)
    assert "sk-proj-secret1234567890" not in str(cleaned)
    assert "SuperPass123" not in str(cleaned)
    assert "eyJhbGciOiJIUzI1NiJ9" not in str(cleaned)


@pytest.mark.asyncio
async def test_threat_agent_reports_unavailable_when_no_provider(monkeypatch):
    monkeypatch.setattr(settings, "GOOGLE_API_KEY", "")
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "")
    monkeypatch.setattr(settings, "MODEL_NAME", "gemini-2.0-flash")
    agent = ThreatDetectionAgent()
    res = await agent.execute(
        {
            "incident_id": "INC-NO-AI",
            "service_name": "demo",
            "language": "python",
            "evidence": [
                {"source": "log", "type": "sql_error", "content": {"raw_line": "SQL syntax error"}}
            ],
        }
    )
    assert res["threat_report"] is None
    assert "No AI provider" in (res.get("error") or "")
    assert res["workflow_log"][-1]["status"] == "UNAVAILABLE"


@pytest.mark.asyncio
async def test_workflow_2_retry_counter_increments_and_stops_at_limit(monkeypatch):
    """WORKFLOW 2: Verification failure increments retry_count and stops at MAX_RETRIES."""
    monkeypatch.setattr(settings, "GOOGLE_API_KEY", "")
    monkeypatch.setattr(settings, "OPENAI_API_KEY", "")
    agent = RepairGenerationAgent()
    res = await agent.execute(
        {
            "incident_id": "INC-RETRY",
            "root_cause": {"hypothesis": "SQLi"},
            "context_map": {"affected_files": []},
            "verification_results": [{"status": "FAILED", "functional_pass": False}],
            "retry_count": 1,
            "current_phase": "patch_verification",
        }
    )
    assert res["retry_count"] == 2
    assert (
        should_continue_after_verification(
            {
                "verification_results": [
                    {"functional_pass": False, "security_pass": False, "regression_pass": False}
                ],
                "retry_count": settings.MAX_RETRIES,
            }
        )
        == "end"
    )
