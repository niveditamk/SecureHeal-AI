"""Command-line utilities for VS Code integrated terminals and live telemetry streaming."""

from __future__ import annotations

import argparse
import asyncio
import json
import sqlite3
import time
from pathlib import Path

from secureheal.config import settings


def cmd_logs(component: str, follow: bool) -> None:
    """Display structured JSONL logs for agents or system components."""
    log_dir = Path(settings.RUNTIME_DATA_DIR) / "logs"
    target = log_dir / ("agents.jsonl" if component == "agents" else "system.jsonl")
    log_dir.mkdir(parents=True, exist_ok=True)
    print(f"[SecureHeal CLI] Watching component='{component}' log at {target}")

    seen_lines = 0
    while True:
        if target.exists():
            lines = target.read_text(encoding="utf-8", errors="replace").splitlines()
            for raw in lines[seen_lines:]:
                try:
                    entry = json.loads(raw)
                    ts = entry.get("timestamp", "")[:19]
                    lvl = entry.get("level", "INFO")
                    name = entry.get("logger", "")
                    msg = entry.get("message", "")
                    print(f"{ts} | {lvl:<7} | {name} | {msg}", flush=True)
                except Exception:
                    print(raw, flush=True)
            seen_lines = len(lines)
        elif seen_lines == 0:
            print("Waiting for runtime events...", flush=True)
            seen_lines = -1

        if not follow:
            break
        time.sleep(2.0)


def cmd_monitor(follow: bool) -> None:
    """Collect and display live CPU, RAM, response time, error rate, and incidents."""
    from secureheal.db.session import init_db
    from secureheal.monitoring.service import monitoring_manager, seed_default_applications

    async def _run() -> None:
        await init_db()
        await seed_default_applications()
        from sqlalchemy import select

        from secureheal.db.models import Application
        from secureheal.db.session import async_session_factory

        while True:
            async with async_session_factory() as session:
                apps = list((await session.execute(select(Application))).scalars().all())
            for app in apps:
                if app.is_monitoring or app.local_project_id == "python-fastapi-demo":
                    m = await monitoring_manager.collect_once(app.id)
                    ts = str(m.get("recorded_at", ""))[:19]
                    print(
                        f"{ts} | {m.get('application_name')} | status={m.get('status')} | "
                        f"cpu={m.get('cpu_percent')}% | ram={m.get('memory_percent')}% | "
                        f"latency={m.get('response_time_ms')}ms | req={m.get('request_count')} | "
                        f"err={m.get('exception_count')} ({float(m.get('error_rate', 0.0)):.1%})"
                        + (
                            f" | INCIDENT={m.get('created_incident_code')}"
                            if m.get("created_incident_code")
                            else ""
                        ),
                        flush=True,
                    )
            if not follow:
                break
            await asyncio.sleep(settings.MONITORING_INTERVAL_SECONDS)

    asyncio.run(_run())


def cmd_twin_status(follow: bool) -> None:
    """Display Docker/Isolated Replica status and recent verification records."""
    from secureheal.twin.manager import is_docker_daemon_available

    while True:
        docker_ok = is_docker_daemon_available()
        mode = (
            "Docker Container Mode (READY)"
            if docker_ok
            else (
                "Docker Daemon Unavailable "
                "(BLOCKED for Docker; Isolated Test Replica Fallback Active)"
            )
        )
        print(f"[Digital Twin] {time.strftime('%Y-%m-%d %H:%M:%S')} | Mode: {mode}", flush=True)
        db_path = Path(settings.SQLITE_FALLBACK_PATH)
        if db_path.exists():
            try:
                conn = sqlite3.connect(str(db_path))
                rows = conn.execute(
                    "SELECT twin_code, isolation_mode, status, cpu_baseline, cpu_repaired, "
                    "latency_baseline_ms, latency_repaired_ms "
                    "FROM digital_twins ORDER BY created_at DESC LIMIT 5"
                ).fetchall()
                for r in rows:
                    print(
                        f"  {r[0]} | mode={r[1]} | status={r[2]} "
                        f"| cpu={r[3]}->{r[4]} | lat_ms={r[5]}->{r[6]}",
                        flush=True,
                    )
                conn.close()
            except Exception:
                pass
        if not follow:
            break
        time.sleep(5.0)


def cmd_status() -> None:
    """Print sanitized environment and configuration health."""
    info = settings.validate_environment()
    print(json.dumps(info, indent=2))


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(
        prog="secureheal.cli", description="SecureHeal-AI Terminal CLI"
    )
    sub = parser.add_subparsers(dest="command", required=True)

    p_logs = sub.add_parser("logs", help="Stream component logs")
    p_logs.add_argument("--component", default="agents")
    p_logs.add_argument("--follow", action="store_true")

    p_mon = sub.add_parser("monitor", help="Display live monitoring measurements")
    p_mon.add_argument("--follow", action="store_true")

    p_twin = sub.add_parser("twin-status", help="Display Digital Twin & replica status")
    p_twin.add_argument("--follow", action="store_true")

    sub.add_parser("status", help="Show sanitized environment check")

    args = parser.parse_args(argv)
    try:
        if args.command == "logs":
            cmd_logs(args.component, args.follow)
        elif args.command == "monitor":
            cmd_monitor(args.follow)
        elif args.command == "twin-status":
            cmd_twin_status(args.follow)
        elif args.command == "status":
            cmd_status()
    except KeyboardInterrupt:
        print("\nStopped.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
