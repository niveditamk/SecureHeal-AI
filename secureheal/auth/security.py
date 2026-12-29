"""Password hashing, JWT creation/verification, and token revocation registry."""

from __future__ import annotations

import hashlib
import secrets
from datetime import datetime, timedelta, timezone
from typing import Any

import bcrypt
import jwt

from secureheal.config import settings

VALID_ROLES = (
    "Administrator",
    "Developer",
    "Reviewer",
    "Researcher",
    "Read-only Viewer",
)

# In-memory revoked token JTIs (cleared on restart; short-lived tokens also expire)
_REVOKED_TOKENS: set[str] = set()


def hash_password(plain_password: str) -> str:
    """Hash a plaintext password using bcrypt."""
    salt = bcrypt.gensalt(rounds=12)
    return bcrypt.hashpw(plain_password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Verify a plaintext password against a stored bcrypt hash."""
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            password_hash.encode("utf-8"),
        )
    except Exception:
        return False


def create_access_token(
    user_id: str,
    username: str,
    role: str,
    expires_delta: timedelta | None = None,
) -> tuple[str, datetime]:
    """Create a signed JWT access token with unique jti and expiration."""
    now = datetime.now(timezone.utc)
    expire = now + (expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES))
    jti = secrets.token_hex(16)
    payload: dict[str, Any] = {
        "sub": user_id,
        "username": username,
        "role": role,
        "jti": jti,
        "iat": int(now.timestamp()),
        "exp": int(expire.timestamp()),
    }
    token = jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)
    return token, expire


def decode_access_token(token: str) -> dict[str, Any]:
    """Decode and validate a JWT access token; raise jwt.InvalidTokenError on failure."""
    payload = jwt.decode(
        token,
        settings.JWT_SECRET_KEY,
        algorithms=[settings.JWT_ALGORITHM],
    )
    jti = payload.get("jti")
    if jti and jti in _REVOKED_TOKENS:
        raise jwt.InvalidTokenError("Token has been revoked")
    return payload


def revoke_token(token: str) -> None:
    """Revoke a JWT token by its jti."""
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
            options={"verify_exp": False},
        )
        if jti := payload.get("jti"):
            _REVOKED_TOKENS.add(jti)
    except jwt.InvalidTokenError:
        pass


def generate_reset_token() -> tuple[str, str]:
    """Generate a one-time password recovery token and its SHA-256 hash."""
    raw = secrets.token_urlsafe(24)
    hashed = hashlib.sha256(raw.encode("utf-8")).hexdigest()
    return raw, hashed


def hash_reset_token(raw_token: str) -> str:
    return hashlib.sha256(raw_token.encode("utf-8")).hexdigest()
