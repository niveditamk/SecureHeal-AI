"""Tests for the offline dashboard store and light-theme configuration."""

from __future__ import annotations

import tomllib
from pathlib import Path

from secureheal.dashboard.offline_store import (
    compute_offline_metrics,
    create_initial_offline_state,
    run_offline_pipeline,
    submit_offline_decision,
)

REPO_ROOT = Path(__file__).resolve().parents[1]


class TestOfflineStore:
    """Verify offline pipeline, approval workflow, and metrics computation."""

    def test_initial_offline_state_has_complete_incidents(self):
        incidents, results = create_initial_offline_state()
        assert set(incidents.keys()) == {"INC-001", "INC-002", "INC-003"}
        assert set(results.keys()) == {"INC-001", "INC-002", "INC-003"}

        for inc_id, result in results.items():
            assert result["incident_id"] == inc_id
            assert result["evidence"]
            assert result["threat_report"] is not None
            assert result["root_cause"] is not None
            assert result["context_map"] is not None
            assert result["candidate_patches"]
            assert result["verification_results"]
            assert result["approved_patch"] is not None
            assert result["workflow_log"]

    def test_run_offline_pipeline_all_classifications(self):
        cases = [
            ("sql_injection", "python", "CWE-89"),
            ("xss", "java", "CWE-79"),
            ("missing_auth", "python", "CWE-862"),
            ("ssrf", "python", "CWE-918"),
            ("path_traversal", "python", "CWE-22"),
            ("command_injection", "python", "CWE-78"),
            ("insecure_deserialization", "python", "CWE-502"),
            ("hardcoded_credentials", "python", "CWE-798"),
        ]
        for idx, (classification, language, expected_cwe) in enumerate(cases):
            inc, res = run_offline_pipeline(
                incident_id=f"demo-{idx}",
                service_name="test-service",
                language=language,
                classification=classification,
            )
            assert inc["status"] == "pending_approval"
            assert res["threat_report"]["cwe_id"] == expected_cwe
            ver = res["verification_results"][0]
            assert ver["functional_pass"] is True
            assert ver["security_pass"] is True
            assert ver["regression_pass"] is True
            assert res["candidate_patches"][0]["diff"]

    def test_submit_offline_decision_updates_status_and_audit(self):
        incidents, results = create_initial_offline_state()
        initial_log_len = len(results["INC-001"]["workflow_log"])

        record = submit_offline_decision(
            incidents,
            results,
            incident_id="INC-001",
            reviewer="alice",
            decision="approved",
            reason="Looks solid",
        )
        assert record["decision"] == "approved"
        assert incidents["INC-001"]["status"] == "approved"
        assert results["INC-001"]["deployment_status"] == "approved"
        assert results["INC-001"]["approved_patch"]["status"] == "approved"
        assert len(results["INC-001"]["workflow_log"]) == initial_log_len + 1

        submit_offline_decision(
            incidents,
            results,
            incident_id="INC-002",
            reviewer="bob",
            decision="rejected",
            reason="Needs stronger validation",
        )
        assert incidents["INC-002"]["status"] == "rejected"
        assert results["INC-002"]["deployment_status"] == "rejected"

    def test_compute_offline_metrics(self):
        incidents, _ = create_initial_offline_state()
        metrics = compute_offline_metrics(incidents)
        assert metrics["total_incidents"] == 3
        assert metrics["completed_investigations"] == 2
        assert metrics["approved_patches"] == 1
        assert 0.0 <= metrics["repair_success_rate"] <= 1.0


class TestDashboardLightTheme:
    """Verify the dashboard is configured for a white/light screen."""

    def test_streamlit_config_is_white_light_theme(self):
        config_path = REPO_ROOT / "secureheal" / "dashboard" / ".streamlit" / "config.toml"
        assert config_path.exists()
        cfg = tomllib.loads(config_path.read_text(encoding="utf-8"))
        assert cfg["theme"]["base"] == "light"
        assert cfg["theme"]["backgroundColor"].upper() == "#FFFFFF"
        assert cfg["theme"]["sidebar"]["backgroundColor"].upper() == "#FFFFFF"

    def test_app_has_no_dark_background_overrides(self):
        app_path = REPO_ROOT / "secureheal" / "dashboard" / "app.py"
        source = app_path.read_text(encoding="utf-8")
        assert "#0e1117" not in source.lower()
        assert "#1a1d23" not in source.lower()
        assert "use_container_width" not in source
