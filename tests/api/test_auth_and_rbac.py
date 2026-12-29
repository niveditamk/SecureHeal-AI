"""Tests for JWT authentication, password management, and 5-role RBAC enforcement."""

from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from secureheal.db.session import reconfigure_engine
from secureheal.main import app


@pytest.fixture
def isolated_client(tmp_path):
    db_file = tmp_path / "auth_test.db"
    reconfigure_engine(f"sqlite+aiosqlite:///{db_file.as_posix()}")
    with TestClient(app) as client:
        yield client


def _login(client: TestClient, username: str, password: str) -> str:
    resp = client.post("/api/auth/login", json={"username": username, "password": password})
    assert resp.status_code == 200, resp.text
    return resp.json()["access_token"]


def test_unauthenticated_routes_return_401(isolated_client: TestClient):
    assert isolated_client.get("/api/incidents").status_code == 401
    assert isolated_client.get("/api/approvals").status_code == 401


def test_login_profile_and_logout(isolated_client: TestClient):
    token = _login(isolated_client, "admin", "Admin@SecureHeal1!")
    headers = {"Authorization": f"Bearer {token}"}
    me = isolated_client.get("/api/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["user"]["role"] == "Administrator"

    assert isolated_client.post("/api/auth/logout", headers=headers).status_code == 200
    # Revoked token must no longer authenticate
    assert isolated_client.get("/api/auth/me", headers=headers).status_code == 401


def test_self_registration_assigns_readonly_viewer_and_blocks_privileged_actions(
    isolated_client: TestClient,
):
    reg = isolated_client.post(
        "/api/auth/register",
        json={
            "username": "newviewer",
            "email": "newviewer@example.com",
            "full_name": "New Viewer",
            "password": "StrongPassword123!",
        },
    )
    assert reg.status_code == 201
    assert reg.json()["user"]["role"] == "Read-only Viewer"

    token = _login(isolated_client, "newviewer", "StrongPassword123!")
    headers = {"Authorization": f"Bearer {token}"}

    # Read-only Viewer cannot create incidents or users
    assert (
        isolated_client.post(
            "/api/incidents", json={"service_name": "x"}, headers=headers
        ).status_code
        == 403
    )
    assert (
        isolated_client.post(
            "/api/users",
            json={
                "username": "u2",
                "email": "u2@x.com",
                "role": "Developer",
                "password": "Password123!",
            },
            headers=headers,
        ).status_code
        == 403
    )


def test_password_recovery_flow(isolated_client: TestClient):
    rec = isolated_client.post("/api/auth/recover", json={"email": "viewer@secureheal.local"})
    assert rec.status_code == 200
    token = rec.json()["dev_reset_token"]
    assert token

    reset = isolated_client.post(
        "/api/auth/reset-password",
        json={
            "email": "viewer@secureheal.local",
            "reset_token": token,
            "new_password": "ViewerNewPass@2026",
        },
    )
    assert reset.status_code == 200
    new_jwt = _login(isolated_client, "viewer", "ViewerNewPass@2026")
    assert new_jwt
