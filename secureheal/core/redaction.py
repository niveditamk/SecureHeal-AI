"""Sensitive credential and secret redaction utilities.

Applied before persisting evidence/telemetry or sending context to AI providers.
"""

from __future__ import annotations

import re
from typing import Any

_REDACTION_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (
        re.compile(
            r"-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----.*?-----END [A-Z0-9 ]*PRIVATE KEY-----",
            re.DOTALL,
        ),
        "[REDACTED_PRIVATE_KEY]",
    ),
    (re.compile(r"\bsk-[A-Za-z0-9_\-]{12,}\b"), "[REDACTED_OPENAI_KEY]"),
    (re.compile(r"\bAIza[0-9A-Za-z\-_]{20,}\b"), "[REDACTED_GOOGLE_KEY]"),
    (re.compile(r"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b"), "[REDACTED_GITHUB_TOKEN]"),
    (re.compile(r"\bAKIA[0-9A-Z]{16}\b"), "[REDACTED_AWS_KEY]"),
    (re.compile(r"(?i)(Bearer\s+)[A-Za-z0-9\-._~+/]+=*"), r"\1[REDACTED_TOKEN]"),
    (
        re.compile(
            r"(?i)((?:password|passwd|pwd|secret|api_key|apikey|token|jwt_secret)\s*[:=]\s*[\"']?)([^\"'\s,;]{3,})([\"']?)"
        ),
        r"\1[REDACTED]\3",
    ),
    (
        re.compile(r"(?i)(postgresql(?:\+\w+)?://[^:\s/]+:)([^@\s/]+)(@)"),
        r"\1[REDACTED]\3",
    ),
]

_SENSITIVE_KEY_NAMES = {
    "password",
    "passwd",
    "password_hash",
    "secret",
    "api_key",
    "apikey",
    "api_secret",
    "access_token",
    "refresh_token",
    "token",
    "authorization",
    "private_key",
    "db_password",
    "google_api_key",
    "openai_api_key",
    "jwt_secret_key",
}


def redact_text(text: str) -> str:
    """Redact credentials, tokens, and secrets from arbitrary text."""
    if not text:
        return text
    cleaned = text
    for pattern, replacement in _REDACTION_PATTERNS:
        cleaned = pattern.sub(replacement, cleaned)
    return cleaned


def redact_data(obj: Any) -> Any:
    """Recursively redact sensitive keys and secret patterns in dicts/lists/strings."""
    if isinstance(obj, str):
        return redact_text(obj)
    if isinstance(obj, list):
        return [redact_data(item) for item in obj]
    if isinstance(obj, tuple):
        return tuple(redact_data(item) for item in obj)
    if isinstance(obj, dict):
        sanitized: dict[Any, Any] = {}
        for k, v in obj.items():
            key_lower = str(k).lower()
            if key_lower in _SENSITIVE_KEY_NAMES and v not in (None, ""):
                sanitized[k] = "[REDACTED]"
            else:
                sanitized[k] = redact_data(v)
        return sanitized
    return obj
