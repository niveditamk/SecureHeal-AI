"""Authentication, password management, and RBAC user management routes."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from secureheal.auth.dependencies import get_current_user, require_roles
from secureheal.auth.security import (
    VALID_ROLES,
    create_access_token,
    generate_reset_token,
    hash_password,
    hash_reset_token,
    revoke_token,
    verify_password,
)
from secureheal.config import settings
from secureheal.db.models import User
from secureheal.db.repository import SecureHealRepository
from secureheal.db.session import get_session

auth_router = APIRouter(prefix="/api/auth", tags=["auth"])
users_router = APIRouter(prefix="/api/users", tags=["users"])
_bearer = HTTPBearer(auto_error=False)


class LoginRequest(BaseModel):
    username: str = Field(min_length=2, max_length=100)
    password: str = Field(min_length=4, max_length=128)


class RegisterRequest(BaseModel):
    username: str = Field(min_length=3, max_length=100)
    email: str = Field(min_length=5, max_length=255)
    full_name: str = ""
    password: str = Field(min_length=8, max_length=128)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class PasswordRecoveryRequest(BaseModel):
    email: str


class PasswordResetConfirmRequest(BaseModel):
    email: str
    reset_token: str
    new_password: str = Field(min_length=8, max_length=128)


class AdminCreateUserRequest(BaseModel):
    username: str = Field(min_length=3, max_length=100)
    email: str = Field(min_length=5, max_length=255)
    full_name: str = ""
    role: str = "Read-only Viewer"
    password: str = Field(min_length=8, max_length=128)


class AdminUpdateUserRequest(BaseModel):
    full_name: str | None = None
    role: str | None = None
    is_active: bool | None = None


def _user_dict(u: User) -> dict[str, Any]:
    return {
        "id": u.id,
        "username": u.username,
        "email": u.email,
        "full_name": u.full_name,
        "role": u.role,
        "is_active": u.is_active,
        "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
        "created_at": u.created_at.isoformat() if u.created_at else None,
    }


@auth_router.post("/login")
async def login(
    req: LoginRequest,
    request: Request,
    session: AsyncSession = Depends(get_session),
):
    repo = SecureHealRepository(session)
    stmt = select(User).where(or_(User.username == req.username, User.email == req.username))
    user = (await session.execute(stmt)).scalar_one_or_none()
    ip = request.client.host if request.client else ""

    if not user or not verify_password(req.password, user.password_hash):
        await repo.record_audit(
            action="auth.login_failed",
            resource_type="user",
            resource_id=req.username,
            actor_username=req.username,
            actor_role="anonymous",
            ip_address=ip,
        )
        await session.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username or password"
        )

    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    user.last_login_at = datetime.now(timezone.utc)
    token, exp = create_access_token(user.id, user.username, user.role)
    await repo.record_audit(
        action="auth.login_success",
        resource_type="user",
        resource_id=user.id,
        actor_id=user.id,
        actor_username=user.username,
        actor_role=user.role,
        ip_address=ip,
    )
    await session.commit()
    return {
        "access_token": token,
        "token_type": "bearer",
        "expires_at": exp.isoformat(),
        "user": _user_dict(user),
    }


@auth_router.post("/register", status_code=201)
async def register(
    req: RegisterRequest,
    session: AsyncSession = Depends(get_session),
):
    if not settings.ALLOW_SELF_REGISTRATION:
        raise HTTPException(status_code=403, detail="Self-registration is disabled")
    existing = (
        await session.execute(
            select(User).where(or_(User.username == req.username, User.email == req.email))
        )
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail="Username or email already registered")

    # Controlled registration always assigns least-privilege role
    user = User(
        username=req.username,
        email=req.email,
        full_name=req.full_name,
        password_hash=hash_password(req.password),
        role="Read-only Viewer",
        is_active=True,
    )
    session.add(user)
    await session.flush()
    await SecureHealRepository(session).record_audit(
        action="auth.register",
        resource_type="user",
        resource_id=user.id,
        actor_id=user.id,
        actor_username=user.username,
        actor_role=user.role,
    )
    await session.commit()
    return {"user": _user_dict(user)}


@auth_router.post("/logout")
async def logout(
    credentials: HTTPAuthorizationCredentials | None = Depends(_bearer),
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    if credentials:
        revoke_token(credentials.credentials)
    await SecureHealRepository(session).record_audit(
        action="auth.logout",
        resource_type="user",
        resource_id=current_user.id,
        actor_id=current_user.id,
        actor_username=current_user.username,
        actor_role=current_user.role,
    )
    await session.commit()
    return {"status": "logged_out"}


@auth_router.get("/me")
async def get_profile(current_user: User = Depends(get_current_user)):
    return {"user": _user_dict(current_user)}


@auth_router.post("/change-password")
async def change_password(
    req: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    if not verify_password(req.current_password, current_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")
    current_user.password_hash = hash_password(req.new_password)
    await SecureHealRepository(session).record_audit(
        action="auth.password_changed",
        resource_type="user",
        resource_id=current_user.id,
        actor_id=current_user.id,
        actor_username=current_user.username,
        actor_role=current_user.role,
    )
    await session.commit()
    return {"status": "password_updated"}


@auth_router.post("/recover")
async def request_password_recovery(
    req: PasswordRecoveryRequest,
    session: AsyncSession = Depends(get_session),
):
    user = (await session.execute(select(User).where(User.email == req.email))).scalar_one_or_none()
    if not user:
        return {"status": "if_account_exists_token_issued"}
    raw_token, token_hash = generate_reset_token()
    user.reset_token_hash = token_hash
    user.reset_token_expires = datetime.now(timezone.utc) + timedelta(minutes=30)
    await SecureHealRepository(session).record_audit(
        action="auth.password_recovery_requested",
        resource_type="user",
        resource_id=user.id,
        actor_username=user.username,
        actor_role=user.role,
    )
    await session.commit()
    # Returned only in local development mode when no SMTP server is configured
    return {
        "status": "recovery_token_issued",
        "dev_reset_token": raw_token if settings.ENVIRONMENT == "development" else None,
        "expires_in_minutes": 30,
    }


@auth_router.post("/reset-password")
async def confirm_password_reset(
    req: PasswordResetConfirmRequest,
    session: AsyncSession = Depends(get_session),
):
    user = (await session.execute(select(User).where(User.email == req.email))).scalar_one_or_none()
    if not user or not user.reset_token_hash:
        raise HTTPException(status_code=400, detail="Invalid or expired recovery token")
    exp = user.reset_token_expires
    if exp and exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if not exp or exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=400, detail="Recovery token expired")
    if hash_reset_token(req.reset_token) != user.reset_token_hash:
        raise HTTPException(status_code=400, detail="Invalid recovery token")

    user.password_hash = hash_password(req.new_password)
    user.reset_token_hash = None
    user.reset_token_expires = None
    await SecureHealRepository(session).record_audit(
        action="auth.password_reset",
        resource_type="user",
        resource_id=user.id,
        actor_username=user.username,
        actor_role=user.role,
    )
    await session.commit()
    return {"status": "password_reset_complete"}


@users_router.get("")
async def list_users(
    current_user: User = Depends(
        require_roles("Administrator", "Developer", "Reviewer", "Researcher", "Read-only Viewer")
    ),
    session: AsyncSession = Depends(get_session),
):
    rows = list((await session.execute(select(User).order_by(User.created_at))).scalars().all())
    return {"users": [_user_dict(u) for u in rows], "total": len(rows), "roles": list(VALID_ROLES)}


@users_router.post("", status_code=201)
async def create_user(
    req: AdminCreateUserRequest,
    current_user: User = Depends(require_roles("Administrator")),
    session: AsyncSession = Depends(get_session),
):
    if req.role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role. Allowed: {VALID_ROLES}")
    existing = (
        await session.execute(
            select(User).where(or_(User.username == req.username, User.email == req.email))
        )
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(status_code=409, detail="Username or email already exists")
    u = User(
        username=req.username,
        email=req.email,
        full_name=req.full_name,
        password_hash=hash_password(req.password),
        role=req.role,
        is_active=True,
    )
    session.add(u)
    await session.flush()
    await SecureHealRepository(session).record_audit(
        action="user.created",
        resource_type="user",
        resource_id=u.id,
        actor_id=current_user.id,
        actor_username=current_user.username,
        actor_role=current_user.role,
        details={"role": req.role},
    )
    await session.commit()
    return {"user": _user_dict(u)}


@users_router.patch("/{user_id}")
async def update_user(
    user_id: str,
    req: AdminUpdateUserRequest,
    current_user: User = Depends(require_roles("Administrator")),
    session: AsyncSession = Depends(get_session),
):
    user = await session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if req.role is not None:
        if req.role not in VALID_ROLES:
            raise HTTPException(status_code=400, detail=f"Invalid role. Allowed: {VALID_ROLES}")
        user.role = req.role
    if req.full_name is not None:
        user.full_name = req.full_name
    if req.is_active is not None:
        user.is_active = req.is_active
    await SecureHealRepository(session).record_audit(
        action="user.updated",
        resource_type="user",
        resource_id=user.id,
        actor_id=current_user.id,
        actor_username=current_user.username,
        actor_role=current_user.role,
    )
    await session.commit()
    return {"user": _user_dict(user)}


@users_router.delete("/{user_id}")
async def deactivate_user(
    user_id: str,
    current_user: User = Depends(require_roles("Administrator")),
    session: AsyncSession = Depends(get_session),
):
    user = await session.get(User, user_id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.id == current_user.id:
        raise HTTPException(status_code=400, detail="Cannot deactivate your own account")
    user.is_active = False
    await session.commit()
    return {"status": "deactivated", "user_id": user_id}
