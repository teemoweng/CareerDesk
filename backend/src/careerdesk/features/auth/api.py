"""Browser-facing application authentication endpoints."""

from __future__ import annotations

import hmac
from typing import Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from ...auth import current_user_id
from ...core.config import get_settings
from ...platform.http.problem_details import problem_response
from .guest_cleanup import purge_guest_workspace
from ...platform.auth.login_throttle import LoginThrottle
from ...platform.auth.models import SessionPrincipal
from ...platform.auth.session_gateway import SESSION_COOKIE_NAME


router = APIRouter(prefix="/api/auth", tags=["auth"])


class LoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    username: str = Field(min_length=1, max_length=200)
    password: str = Field(min_length=1, max_length=1_000)


class AuthSessionResponse(BaseModel):
    authenticated: bool
    kind: Literal["owner", "guest"] | None = None
    cleanup: Literal["purged", "pending"] | None = None


def _principal(request: Request) -> SessionPrincipal | None:
    value = getattr(request.state, "auth_principal", None)
    return value if isinstance(value, SessionPrincipal) else None


def _embedded_enabled(request: Request) -> bool:
    return bool(getattr(request.app.state, "embedded_session_enabled", False))


def _client_key(request: Request) -> str:
    return request.client.host if request.client is not None else "unknown"


@router.get("/session", response_model=AuthSessionResponse, response_model_exclude_none=True)
def session(request: Request) -> AuthSessionResponse:
    principal = _principal(request)
    if principal is not None:
        return AuthSessionResponse(authenticated=True, kind=principal.kind)
    if _embedded_enabled(request):
        return AuthSessionResponse(authenticated=False)
    try:
        current_user_id(
            remote_user=request.headers.get("Remote-User"),
            gateway_secret=request.headers.get("X-Gateway-Auth"),
        )
    except HTTPException:
        return AuthSessionResponse(authenticated=False)
    return AuthSessionResponse(authenticated=True, kind="owner")


@router.post("/login", response_model=AuthSessionResponse, response_model_exclude_none=True)
def login(payload: LoginRequest, request: Request) -> JSONResponse:
    settings = get_settings()
    store = getattr(request.app.state, "auth_session_store", None)
    throttle: LoginThrottle | None = getattr(request.app.state, "login_throttle", None)
    if not _embedded_enabled(request) or store is None or throttle is None:
        return problem_response(
            request.scope,
            status_code=404,
            detail="application login is not enabled",
            code="application_login_disabled",
        )

    key = _client_key(request)
    if not throttle.allows(key):
        return problem_response(
            request.scope,
            status_code=429,
            detail="登录尝试过于频繁，请稍后再试。",
            code="login_throttled",
        )
    expected_username = settings.embedded_gateway_username or ""
    expected_password = (
        settings.embedded_gateway_password.get_secret_value()
        if settings.embedded_gateway_password is not None
        else ""
    )
    accepted = (
        hmac.compare_digest(payload.username.encode("utf-8"), expected_username.encode("utf-8"))
        and hmac.compare_digest(payload.password.encode("utf-8"), expected_password.encode("utf-8"))
    )
    if not accepted:
        throttle.record_failure(key)
        return problem_response(
            request.scope,
            status_code=401,
            detail="用户名或密码不正确。",
            code="invalid_credentials",
        )

    throttle.clear(key)
    issued = store.issue_owner(expected_username)
    response = JSONResponse(
        AuthSessionResponse(authenticated=True, kind="owner").model_dump(exclude_none=True),
    )
    response.set_cookie(
        SESSION_COOKIE_NAME,
        issued.token,
        path="/",
        secure=settings.runtime_mode == "server",
        httponly=True,
        samesite="lax",
    )
    return response


@router.post("/guest", response_model=AuthSessionResponse, response_model_exclude_none=True)
def enter_guest(request: Request) -> JSONResponse:
    settings = get_settings()
    store = getattr(request.app.state, "auth_session_store", None)
    if not _embedded_enabled(request) or store is None:
        return problem_response(
            request.scope,
            status_code=404,
            detail="guest mode is not enabled",
            code="guest_mode_disabled",
        )
    issued = store.issue_guest()
    response = JSONResponse(
        AuthSessionResponse(authenticated=True, kind="guest").model_dump(exclude_none=True),
    )
    response.set_cookie(
        SESSION_COOKIE_NAME,
        issued.token,
        path="/",
        secure=settings.runtime_mode == "server",
        httponly=True,
        samesite="lax",
    )
    return response


@router.post("/logout", response_model=AuthSessionResponse)
def logout(request: Request) -> JSONResponse:
    principal = _principal(request)
    store = getattr(request.app.state, "auth_session_store", None)
    if principal is None or store is None:
        return problem_response(
            request.scope,
            status_code=401,
            detail="authentication required",
            code="authentication_required",
        )
    token = request.cookies.get(SESSION_COOKIE_NAME, "")
    cleanup: Literal["purged", "pending"] | None = None
    if principal.kind == "guest":
        result = purge_guest_workspace(
            db_path=get_settings().db_path,
            data_dir=get_settings().data_dir,
            auth_store=store,
            user_id=principal.user_id,
        )
        cleanup = result.status
    else:
        store.revoke(token)
    response = JSONResponse(
        AuthSessionResponse(authenticated=False, cleanup=cleanup).model_dump(
            exclude_none=principal.kind == "guest"
        ),
    )
    response.delete_cookie(
        SESSION_COOKIE_NAME,
        path="/",
        secure=get_settings().runtime_mode == "server",
        httponly=True,
        samesite="lax",
    )
    return response
