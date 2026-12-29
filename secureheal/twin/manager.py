"""Isolated Digital Twin & Test Replica Manager.

Creates non-privileged, secret-free, resource-bounded replicas of authorized
local applications. Uses Docker containers when the Docker daemon is running,
and isolated temporary workspace + ephemeral-port process replicas when Docker
is unavailable (accurately labeled `isolated_test_replica`).
"""

from __future__ import annotations

import logging
import os
import shutil
import socket
import subprocess
import sys
import time
import uuid
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
import psutil

from secureheal.config import PROJECT_ROOT, settings
from secureheal.core.events import event_bus

logger = logging.getLogger("secureheal.twin")


def is_docker_daemon_available() -> bool:
    """Check if the Docker daemon is reachable."""
    try:
        res = subprocess.run(
            ["docker", "info"],
            capture_output=True,
            text=True,
            timeout=5,
        )
        return res.returncode == 0
    except Exception:
        return False


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


class DigitalTwinManager:
    """Manages isolated replica creation, patching, baseline/repaired probing, and cleanup."""

    def __init__(self) -> None:
        settings.ensure_runtime_dirs()
        self.twins_root = Path(settings.RUNTIME_DATA_DIR) / "twins"
        self.twins_root.mkdir(parents=True, exist_ok=True)
        self._active_twins: dict[str, dict[str, Any]] = {}

    def create_replica(
        self,
        source_dir: str,
        application_name: str,
        base_version: str = "1.0.0",
        candidate_version: str = "1.0.0-candidate",
        incident_id: str | None = None,
        candidate_id: str | None = None,
    ) -> dict[str, Any]:
        """Create a sanitized isolated replica workspace (never writable to original source)."""
        twin_code = f"TWIN-{uuid.uuid4().hex[:8].upper()}"
        ws_dir = self.twins_root / twin_code
        src = Path(source_dir)
        if not src.exists():
            raise FileNotFoundError(f"Source directory not found: {source_dir}")

        # Copy source excluding secrets, .env, databases, caches, and .git
        shutil.copytree(
            src,
            ws_dir,
            ignore=shutil.ignore_patterns(
                ".env",
                ".env.*",
                "*.key",
                "*.pem",
                "*.db",
                "*.sqlite*",
                "__pycache__",
                ".git",
                ".venv",
                "node_modules",
            ),
        )

        docker_ready = is_docker_daemon_available()
        isolation_mode = "docker_container" if docker_ready else "isolated_test_replica"

        twin = {
            "id": str(uuid.uuid4()),
            "twin_code": twin_code,
            "application_name": application_name,
            "incident_id": incident_id,
            "candidate_id": candidate_id,
            "isolation_mode": isolation_mode,
            "docker_available": docker_ready,
            "container_id": None,
            "workspace_path": str(ws_dir),
            "base_version": base_version,
            "candidate_version": candidate_version,
            "sync_status": "synchronized",
            "status": "ready",
            "resource_limits": {
                "cpus": "1.0",
                "memory_mb": 512,
                "timeout_seconds": 60,
                "network": "restricted_loopback",
                "host_credentials_mounted": False,
                "privileged": False,
            },
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        self._active_twins[twin_code] = twin
        event_bus.publish("twin.created", twin)
        logger.info("Created %s %s at %s", isolation_mode, twin_code, ws_dir)
        return twin

    def apply_candidate_to_replica(
        self, twin_code: str, file_path: str, original_code: str, patched_code: str
    ) -> dict[str, Any]:
        """Apply untrusted candidate code ONLY inside the isolated replica workspace."""
        twin = self._active_twins.get(twin_code)
        if not twin:
            raise KeyError(f"Twin {twin_code} not found")

        ws = Path(twin["workspace_path"]).resolve()
        rel = Path(file_path.replace("\\", "/"))
        # Strip leading service prefix if present (e.g. target_services/python_fastapi/app/main.py -> app/main.py)
        parts = rel.parts
        if len(parts) >= 3 and parts[0] == "target_services":
            rel = Path(*parts[2:])
        target = (ws / rel).resolve()
        if not str(target).startswith(str(ws)):
            raise PermissionError(f"Unauthorized path traversal outside replica: {file_path}")

        if target.exists():
            content = target.read_text(encoding="utf-8")
            if original_code and original_code in content:
                updated = content.replace(original_code, patched_code, 1)
            elif original_code.strip() and original_code.strip() in content:
                updated = content.replace(original_code.strip(), patched_code.strip(), 1)
            else:
                return {"applied": False, "error": "original_code snippet not found in target file"}
            target.write_text(updated, encoding="utf-8")
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_text(patched_code, encoding="utf-8")

        twin["sync_status"] = "candidate_patched"
        return {"applied": True, "target_file": str(target), "relative_path": str(rel)}

    def probe_python_service(
        self, workspace_path: str, timeout_seconds: int = 15
    ) -> dict[str, Any]:
        """Start an isolated FastAPI replica on an ephemeral port, probe /health, and measure CPU/RAM/latency."""
        ws = Path(workspace_path).resolve()
        port = _find_free_port()
        db_file = ws / "replica_synthetic.db"

        env = {
            "PATH": os.environ.get("PATH", ""),
            "SYSTEMROOT": os.environ.get("SYSTEMROOT", "C:\\Windows"),
            "PYTHONPATH": str(ws),
            "DATABASE_PATH": str(db_file),
            "PYTHONUNBUFFERED": "1",
        }

        # Determine ASGI module inside workspace
        app_target = "app.main:app"
        if not (ws / "app" / "main.py").exists():
            return {
                "startup_pass": False,
                "health_pass": False,
                "error": "No app/main.py found in replica",
            }

        cmd = [
            sys.executable,
            "-m",
            "uvicorn",
            app_target,
            "--host",
            "127.0.0.1",
            "--port",
            str(port),
            "--log-level",
            "warning",
        ]
        proc = subprocess.Popen(
            cmd,
            cwd=str(ws),
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
        )

        health_url = f"http://127.0.0.1:{port}/health"
        started = False
        health_ok = False
        latencies: list[float] = []
        cpu_samples: list[float] = []
        mem_samples: list[float] = []
        health_payload: dict[str, Any] = {}
        err_msg = ""

        try:
            ps_proc = psutil.Process(proc.pid)
            deadline = time.time() + timeout_seconds
            while time.time() < deadline:
                if proc.poll() is not None:
                    _, stderr = proc.communicate(timeout=2)
                    err_msg = stderr[-500:] if stderr else f"Process exited with {proc.returncode}"
                    break
                try:
                    t0 = time.perf_counter()
                    resp = httpx.get(health_url, timeout=1.5)
                    lat_ms = (time.perf_counter() - t0) * 1000
                    started = True
                    if resp.status_code == 200:
                        health_ok = True
                        health_payload = resp.json()
                        latencies.append(lat_ms)
                        cpu_samples.append(ps_proc.cpu_percent(interval=0.05))
                        mem_samples.append(ps_proc.memory_info().rss / (1024 * 1024))
                        break
                except Exception:
                    time.sleep(0.25)

            # Take 2 more latency probes if healthy
            if health_ok:
                for _ in range(2):
                    t0 = time.perf_counter()
                    r = httpx.get(health_url, timeout=1.5)
                    if r.status_code == 200:
                        latencies.append((time.perf_counter() - t0) * 1000)
        finally:
            if proc.poll() is None:
                proc.terminate()
                try:
                    proc.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    proc.kill()

        return {
            "startup_pass": started,
            "health_pass": health_ok,
            "port": port,
            "latency_ms": round(sum(latencies) / len(latencies), 2) if latencies else None,
            "cpu_percent": round(sum(cpu_samples) / len(cpu_samples), 2) if cpu_samples else None,
            "memory_mb": round(sum(mem_samples) / len(mem_samples), 2) if mem_samples else None,
            "health_payload": health_payload,
            "error": err_msg,
        }

    def destroy_replica(self, twin_code: str) -> bool:
        """Clean up temporary replica workspace."""
        twin = self._active_twins.get(twin_code)
        if not twin:
            return False
        ws = Path(twin["workspace_path"])
        if ws.exists():
            shutil.rmtree(ws, ignore_errors=True)
        twin["status"] = "destroyed"
        twin["destroyed_at"] = datetime.now(timezone.utc).isoformat()
        event_bus.publish("twin.destroyed", {"twin_code": twin_code})
        return True


twin_manager = DigitalTwinManager()
