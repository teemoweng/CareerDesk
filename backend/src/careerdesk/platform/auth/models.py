"""Internal authentication identities and issued-session values."""

from dataclasses import dataclass
from datetime import datetime
from typing import Literal


SessionKind = Literal["owner", "guest"]


@dataclass(frozen=True, slots=True)
class SessionPrincipal:
    """A server-resolved identity that the browser cannot declare."""

    user_id: str
    kind: SessionKind
    session_id: str


@dataclass(frozen=True, slots=True)
class IssuedSession:
    """The one-time opaque token plus its non-secret principal metadata."""

    token: str
    principal: SessionPrincipal
    expires_time: datetime
