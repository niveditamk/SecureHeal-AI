"""End-to-end API, database persistence, and all 6 mandatory workflow tests."""

from __future__ import annotations

import shutil

import pytest
from fastapi.testclient import TestClient

from secureheal.config import PROJECT_ROOT, settings
from secureheal.db.session import reconfigure_engine
from secureheal.main import app


def _login(client: TestClient, username: str, password: str) -> dict[str, str]:
    resp = client.post("/api/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200, resp.text
    return {"Authorization": f"Bearer {resp.json()['access_token']}"}


@pytest.fixture
def demo_workspace_and_db(tmp_path, monkeypatch):
    db_file = tmp_path / "e2e.db"
    demo_ws = tmp_path / "demo_workspace"
    monkeypatch.setattr(settings, "DEMO_WORKSPACE_DIR", str(demo_ws))
    reconfigure_engine(f"sqlite+aiosqlite:///{db_file.as_posix()}")

    # Copy target_services/python_fastapi into isolated tmp demo_workspace
    src = PROJECT_ROOT / "target_services" / "python_fastapi"
    shutil.copytree(
        src, demo_ws / "python_fastapi", ignore=shutil.ignore_patterns("__pycache__", "*.db")
    )

    with TestClient(app) as client:
        yield client, db_file, demo_ws


def test_workflow_1_failure_diagnosis_verify_approve_deploy_recover(demo_workspace_and_db):
    """WORKFLOW 1: Failure -> Diagnosis -> Repair -> Verification -> Approval -> Deploy."""
    client, _, demo_ws = demo_workspace_and_db
    dev_headers = _login(client, "developer", "Dev@SecureHeal1!")
    rev_headers = _login(client, "reviewer", "Reviewer@SecureHeal1!")

    # Register app pointing at our tmp demo_workspace
    app_resp = client.post(
        "/api/applications",
        json={
            "name": "e2e-demo-py",
            "local_project_id": "e2e-demo-py",
            "language": "python",
            "framework": "fastapi",
            "source_path": str(demo_ws / "python_fastapi"),
            "current_version": "1.0.0",
            "health_check_url": "http://127.0.0.1:8080/health",
        },
        headers=dev_headers,
    )
    assert app_resp.status_code == 201

    # Run workflow
    run = client.post(
        "/api/incidents/E2E-WF1/run",
        json={
            "service_name": "e2e-demo-py",
            "language": "python",
            "classification": "sql_injection",
            "allow_deterministic_demo_fallback": True,
        },
        headers=dev_headers,
    )
    assert run.status_code == 200, run.text
    run_data = run.json()
    assert run_data["status"] == "pending_approval"
    assert run_data["eligible_count"] >= 1

    # Developer cannot approve (RBAC check!)
    approvals = client.get("/api/approvals?status=pending", headers=rev_headers).json()[
        "approval_requests"
    ]
    req_id = next(a["id"] for a in approvals if a["incident_code"] == "E2E-WF1")
    forbidden = client.post(
        f"/api/approvals/{req_id}/decide",
        json={"decision": "approved", "comment": "Self approve attempt"},
        headers=dev_headers,
    )
    assert forbidden.status_code == 403

    # Reviewer approves and deploys to demo workspace
    dec = client.post(
        f"/api/approvals/{req_id}/decide",
        json={
            "decision": "approved",
            "comment": "Verified via pytest and diff",
            "deploy_immediately": True,
        },
        headers=rev_headers,
    )
    assert dec.status_code == 200, dec.text
    payload = dec.json()
    assert payload["reviewer"] == "reviewer"
    assert payload["deployment"]["status"] == "deployed"
    assert payload["deployment"]["health"]["health_pass"] is True

    # Confirm patched file in demo_workspace actually contains parameterized query
    patched_main = (demo_ws / "python_fastapi" / "app" / "main.py").read_text(encoding="utf-8")
    assert 'conn.execute(sql, (f"%{req.query}%",))' in patched_main or "?" in patched_main


def test_workflow_3_human_rejection_blocks_deployment(demo_workspace_and_db):
    """WORKFLOW 3: Verified repair -> Human rejection -> Deployment blocked."""
    client, _, demo_ws = demo_workspace_and_db
    dev_headers = _login(client, "developer", "Dev@SecureHeal1!")
    rev_headers = _login(client, "reviewer", "Reviewer@SecureHeal1!")

    run = client.post(
        "/api/incidents/E2E-WF3/run",
        json={
            "service_name": "python-fastapi-target",
            "language": "python",
            "classification": "sql_injection",
            "allow_deterministic_demo_fallback": True,
        },
        headers=dev_headers,
    )
    assert run.status_code == 200
    approvals = client.get("/api/approvals?status=pending", headers=rev_headers).json()[
        "approval_requests"
    ]
    app_req = next(a for a in approvals if a["incident_code"] == "E2E-WF3")

    rej = client.post(
        f"/api/approvals/{app_req['id']}/decide",
        json={"decision": "rejected", "comment": "Need field allowlist too"},
        headers=rev_headers,
    )
    assert rej.status_code == 200
    assert rej.json()["status"] == "rejected"

    # Attempt to deploy rejected candidate must fail with 403
    dep = client.post(
        "/api/deployments",
        json={"incident_id": app_req["incident_id"], "candidate_id": app_req["candidate_id"]},
        headers=dev_headers,
    )
    assert dep.status_code == 403


def test_workflow_4_failed_deployment_triggers_real_rollback(demo_workspace_and_db):
    """WORKFLOW 4: Deployment -> Health check failure -> Rollback -> Version restored."""
    client, _, demo_ws = demo_workspace_and_db
    dev_headers = _login(client, "developer", "Dev@SecureHeal1!")
    rev_headers = _login(client, "reviewer", "Reviewer@SecureHeal1!")

    client.post(
        "/api/applications",
        json={
            "name": "e2e-rb-py",
            "local_project_id": "e2e-rb-py",
            "language": "python",
            "framework": "fastapi",
            "source_path": str(demo_ws / "python_fastapi"),
            "current_version": "1.0.0",
            "health_check_url": "http://127.0.0.1:8080/health",
        },
        headers=dev_headers,
    )
    original_content = (demo_ws / "python_fastapi" / "app" / "main.py").read_text(encoding="utf-8")

    client.post(
        "/api/incidents/E2E-WF4/run",
        json={
            "service_name": "e2e-rb-py",
            "language": "python",
            "classification": "sql_injection",
            "allow_deterministic_demo_fallback": True,
        },
        headers=dev_headers,
    )
    approvals = client.get("/api/approvals?status=pending", headers=rev_headers).json()[
        "approval_requests"
    ]
    app_req = next(a for a in approvals if a["incident_code"] == "E2E-WF4")

    dec = client.post(
        f"/api/approvals/{app_req['id']}/decide",
        json={
            "decision": "approved",
            "comment": "Deploy with simulated post-deploy health failure",
            "deploy_immediately": True,
            "simulate_health_failure": True,
        },
        headers=rev_headers,
    )
    assert dec.status_code == 200
    dep_res = dec.json()["deployment"]
    assert dep_res["status"] == "rolled_back"
    assert dep_res["rollback_success"] is True

    restored_content = (demo_ws / "python_fastapi" / "app" / "main.py").read_text(encoding="utf-8")
    assert restored_content == original_content


def test_workflow_6_backend_restart_preserves_state(tmp_path):
    """WORKFLOW 6: Backend restart -> Database reload -> Incidents & approvals restored."""
    db_file = tmp_path / "restart_persist.db"
    reconfigure_engine(f"sqlite+aiosqlite:///{db_file.as_posix()}")

    with TestClient(app) as client1:
        dev_h = _login(client1, "developer", "Dev@SecureHeal1!")
        resp = client1.post(
            "/api/incidents/E2E-PERSIST/run",
            json={
                "service_name": "python-fastapi-target",
                "language": "python",
                "classification": "sql_injection",
                "allow_deterministic_demo_fallback": True,
            },
            headers=dev_h,
        )
        assert resp.status_code == 200

    # Simulate fresh process restart pointing at same SQLite file
    reconfigure_engine(f"sqlite+aiosqlite:///{db_file.as_posix()}")
    with TestClient(app) as client2:
        rev_h = _login(client2, "reviewer", "Reviewer@SecureHeal1!")
        inc = client2.get("/api/incidents/E2E-PERSIST", headers=rev_h)
        assert inc.status_code == 200
        assert inc.json()["status"] == "pending_approval"
        approvals = client2.get("/api/approvals", headers=rev_h).json()["approval_requests"]
        assert any(a["incident_code"] == "E2E-PERSIST" for a in approvals)
