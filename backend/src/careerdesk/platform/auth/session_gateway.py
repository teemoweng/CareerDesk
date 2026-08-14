"""ASGI session gateway for the embedded single-container deployment."""

from __future__ import annotations

from http.cookies import CookieError, SimpleCookie

from starlette.types import ASGIApp, Receive, Scope, Send

from ..http.problem_details import send_problem
from .session_store import AuthSessionStore


SESSION_COOKIE_NAME = "careerdesk_session"

_COOKIE = b"cookie"
_AUTHORIZATION = b"authorization"
_REMOTE_USER = b"remote-user"
_GATEWAY_AUTH = b"x-gateway-auth"
_PUBLIC_AUTH_PATHS = frozenset({"/api/auth/session", "/api/auth/login", "/api/auth/guest"})


def _session_token(headers: list[tuple[bytes, bytes]]) -> str | None:
    values = [value.decode("latin-1") for name, value in headers if name.lower() == _COOKIE]
    if not values:
        return None
    combined = "; ".join(values)
    occurrences = sum(
        1
        for part in combined.split(";")
        if part.strip().partition("=")[0].strip() == SESSION_COOKIE_NAME
    )
    if occurrences != 1:
        return None
    cookie = SimpleCookie()
    try:
        cookie.load(combined)
    except CookieError:
        return None
    morsel = cookie.get(SESSION_COOKIE_NAME)
    return morsel.value if morsel is not None else None


class SessionGatewayMiddleware:
    """Resolve opaque sessions and inject the only trusted identity headers."""

    def __init__(self, app: ASGIApp, *, store: AuthSessionStore, gateway_secret: str) -> None:
        self.app = app
        self.store = store
        self.gateway_secret = gateway_secret.encode("utf-8")

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope.get("type") != "http":
            await self.app(scope, receive, send)
            return

        path = scope.get("path", "")
        method = scope.get("method", "GET").upper()
        headers = list(scope.get("headers", ()))
        principal = self.store.resolve(_session_token(headers) or "")
        is_frontend_read = method in {"GET", "HEAD"} and not (
            path == "/api" or path.startswith("/api/")
        )
        is_public = path == "/healthz" or path in _PUBLIC_AUTH_PATHS or is_frontend_read
        if principal is None and not is_public:
            await send_problem(
                scope,
                receive,
                send,
                status_code=401,
                detail="authentication required",
                code="authentication_required",
            )
            return

        trusted_headers = [
            (name, value)
            for name, value in headers
            if name.lower() not in {_AUTHORIZATION, _REMOTE_USER, _GATEWAY_AUTH}
        ]
        trusted_scope = dict(scope)
        state = dict(scope.get("state") or {})
        if principal is not None:
            state["auth_principal"] = principal
            trusted_headers.extend((
                (_REMOTE_USER, principal.user_id.encode("utf-8")),
                (_GATEWAY_AUTH, self.gateway_secret),
            ))
        trusted_scope["state"] = state
        trusted_scope["headers"] = trusted_headers
        await self.app(trusted_scope, receive, send)


__all__ = ["SESSION_COOKIE_NAME", "SessionGatewayMiddleware"]
