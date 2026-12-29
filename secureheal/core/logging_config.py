"""Structured logging configuration with secret redaction and component log files."""

from __future__ import annotations

import json
import logging
from collections import deque
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from secureheal.config import settings
from secureheal.core.redaction import redact_text

_LOG_BUFFER: deque[dict[str, Any]] = deque(maxlen=1000)


class RedactingFilter(logging.Filter):
    """Ensure no credentials leak into console or file logs."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = redact_text(record.msg)
        if record.args:
            if isinstance(record.args, tuple):
                record.args = tuple(
                    redact_text(str(a)) if isinstance(a, str) else a for a in record.args
                )
            elif isinstance(record.args, dict):
                record.args = {
                    k: redact_text(v) if isinstance(v, str) else v
                    for k, v in record.args.items()
                }
        return True


class BufferHandler(logging.Handler):
    """Store recent structured log records in memory and JSONL component logs."""

    def __init__(self, log_dir: Path) -> None:
        super().__init__()
        self.log_dir = log_dir
        self.log_dir.mkdir(parents=True, exist_ok=True)
        self.agent_log_file = self.log_dir / "agents.jsonl"
        self.system_log_file = self.log_dir / "system.jsonl"

    def emit(self, record: logging.LogRecord) -> None:
        entry = {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "level": record.levelname,
            "logger": record.name,
            "message": redact_text(record.getMessage()),
        }
        _LOG_BUFFER.append(entry)
        try:
            line = json.dumps(entry, default=str) + "\n"
            with self.system_log_file.open("a", encoding="utf-8") as fh:
                fh.write(line)
            if "agent" in record.name or "orchestrator" in record.name:
                with self.agent_log_file.open("a", encoding="utf-8") as fh:
                    fh.write(line)
        except OSError:
            pass


def configure_logging() -> None:
    """Initialize structured logging across SecureHeal-AI."""
    settings.ensure_runtime_dirs()
    log_dir = Path(settings.RUNTIME_DATA_DIR) / "logs"

    root_logger = logging.getLogger("secureheal")
    if getattr(root_logger, "_secureheal_configured", False):
        return

    level = getattr(logging, settings.LOG_LEVEL.upper(), logging.INFO)
    root_logger.setLevel(level)

    fmt = logging.Formatter(
        "%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )
    redactor = RedactingFilter()

    console = logging.StreamHandler()
    console.setLevel(level)
    console.setFormatter(fmt)
    console.addFilter(redactor)

    buf_handler = BufferHandler(log_dir)
    buf_handler.setLevel(level)
    buf_handler.addFilter(redactor)

    root_logger.addHandler(console)
    root_logger.addHandler(buf_handler)
    root_logger._secureheal_configured = True  # type: ignore[attr-defined]


def get_recent_logs(component: str | None = None, limit: int = 100) -> list[dict[str, Any]]:
    """Return recent structured logs filtered optionally by component name."""
    items = list(_LOG_BUFFER)
    if component and component != "all":
        comp = component.lower()
        items = [i for i in items if comp in i["logger"].lower() or comp in i["message"].lower()]
    return items[-limit:]
