"""Optional single-container login gateway for small private deployments."""

from __future__ import annotations

import base64
import binascii
import hmac

from starlette.responses import PlainTextResponse
from starlette.types import ASGIApp, Receive, Scope, Send


_AUTHORIZATION = b"authorization"
_REMOTE_USER = b"remote-user"
_GATEWAY_AUTH = b"x-gateway-auth"


class EmbeddedBasicAuthGatewayMiddleware:
    """Authenticate a browser and replace all client-supplied identity headers.

    This is the in-process equivalent of the external trusted gateway documented by
    ``careerdesk.auth``. It is intended for a private, single-user deployment; health checks
    remain public and reveal only the fixed ``ok`` response.
    """

    def __init__(
        self,
        app: ASGIApp,
        *,
        username: str,
        password: str,
        gateway_secret: str,
    ) -> None:
        self.app = app
        self.username = username.encode("utf-8")
        self.password = password.encode("utf-8")
        self.remote_user = username.encode("utf-8")
        self.gateway_secret = gateway_secret.encode("utf-8")

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope.get("type") != "http" or scope.get("path") == "/healthz":
            await self.app(scope, receive, send)
            return

        headers = list(scope.get("headers", ()))
        authorization = [value for name, value in headers if name.lower() == _AUTHORIZATION]
        credentials = self._credentials(authorization)
        if credentials is None:
            response = PlainTextResponse(
                "Authentication required",
                status_code=401,
                headers={
                    "WWW-Authenticate": 'Basic realm="CareerDesk", charset="UTF-8"',
                    "Cache-Control": "no-store",
                },
            )
            await response(scope, receive, send)
            return

        supplied_username, supplied_password = credentials
        if not (
            hmac.compare_digest(supplied_username, self.username)
            and hmac.compare_digest(supplied_password, self.password)
        ):
            response = PlainTextResponse(
                "Authentication required",
                status_code=401,
                headers={
                    "WWW-Authenticate": 'Basic realm="CareerDesk", charset="UTF-8"',
                    "Cache-Control": "no-store",
                },
            )
            await response(scope, receive, send)
            return

        # Never forward browser-controlled identity or gateway headers. The authenticated
        # username and deployment secret are the only values the application may trust.
        trusted_headers = [
            (name, value)
            for name, value in headers
            if name.lower() not in {_AUTHORIZATION, _REMOTE_USER, _GATEWAY_AUTH}
        ]
        trusted_headers.extend(
            [
                (_REMOTE_USER, self.remote_user),
                (_GATEWAY_AUTH, self.gateway_secret),
            ]
        )
        trusted_scope = dict(scope)
        trusted_scope["headers"] = trusted_headers
        await self.app(trusted_scope, receive, send)

    @staticmethod
    def _credentials(values: list[bytes]) -> tuple[bytes, bytes] | None:
        if len(values) != 1:
            return None
        scheme, separator, token = values[0].partition(b" ")
        if not separator or scheme.lower() != b"basic" or not token:
            return None
        try:
            decoded = base64.b64decode(token, validate=True)
        except (binascii.Error, ValueError):
            return None
        username, separator, password = decoded.partition(b":")
        if not separator:
            return None
        return username, password


__all__ = ["EmbeddedBasicAuthGatewayMiddleware"]
