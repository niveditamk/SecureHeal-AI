"""Functional and regression tests for the Python FastAPI demonstration application."""

from __future__ import annotations

from fastapi.testclient import TestClient

try:
    from app.main import app
except ImportError:
    from target_services.python_fastapi.app.main import app


def test_health_endpoint():
    with TestClient(app) as client:
        resp = client.get("/health")
        assert resp.status_code == 200
        data = resp.json()
        assert data["status"] == "ok"
        assert data["db_connected"] is True


def test_benign_user_search_works():
    with TestClient(app) as client:
        resp = client.post("/api/users/search", json={"query": "alice", "field": "username"})
        assert resp.status_code == 200
        data = resp.json()
        assert "results" in data
        assert any(u["username"] == "alice" for u in data["results"])


def test_metrics_endpoint():
    with TestClient(app) as client:
        resp = client.get("/metrics")
        assert resp.status_code == 200
        data = resp.json()
        assert "request_count" in data
        assert "error_rate" in data
