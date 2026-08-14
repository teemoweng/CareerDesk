"""Private SQLite-backed browser sessions independent of the business schema."""

from __future__ import annotations

import hashlib
import secrets
import sqlite3
from contextlib import closing
from datetime import datetime, timedelta, timezone
from pathlib import Path
from uuid import uuid4

from ..storage.private import prepare_private_file
from .models import IssuedSession, SessionPrincipal


AUTH_SCHEMA_VERSION = 1
OWNER_SESSION_RETENTION = timedelta(days=7)

_SCHEMA = """
CREATE TABLE IF NOT EXISTS auth_sessions (
    token_hash TEXT PRIMARY KEY CHECK (length(token_hash) = 64),
    session_id TEXT NOT NULL UNIQUE,
    user_id TEXT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('owner', 'guest')),
    created_time TEXT NOT NULL,
    last_seen_time TEXT NOT NULL,
    expires_time TEXT NOT NULL,
    revoked_time TEXT
) STRICT;
"""


def _utc(value: datetime | None = None) -> datetime:
    current = value or datetime.now(timezone.utc)
    if current.tzinfo is None:
        raise ValueError("session timestamps must be timezone-aware")
    return current.astimezone(timezone.utc)


def _token_hash(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _connect(path: str | Path) -> sqlite3.Connection:
    target = prepare_private_file(path)
    connection = sqlite3.connect(target, timeout=10)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA journal_mode=WAL")
    connection.execute("PRAGMA busy_timeout=10000")
    return connection


def init_auth_db(path: str | Path) -> None:
    """Create or verify the small operational authentication database."""
    with closing(_connect(path)) as connection:
        version = connection.execute("PRAGMA user_version").fetchone()[0]
        if version not in (0, AUTH_SCHEMA_VERSION):
            raise RuntimeError(f"unsupported auth database version: {version}")
        connection.executescript(
            f"BEGIN IMMEDIATE;\n{_SCHEMA}\nPRAGMA user_version = {AUTH_SCHEMA_VERSION};"
        )
        connection.commit()


class AuthSessionStore:
    """Issue, resolve, and revoke opaque sessions without storing bearer tokens."""

    def __init__(self, path: str | Path) -> None:
        self.path = Path(path)

    def issue_owner(self, user_id: str, *, now: datetime | None = None) -> IssuedSession:
        if not user_id:
            raise ValueError("owner user_id must not be empty")
        issued_at = _utc(now)
        expires_at = issued_at + OWNER_SESSION_RETENTION
        token = secrets.token_urlsafe(32)
        principal = SessionPrincipal(
            user_id=user_id,
            kind="owner",
            session_id=str(uuid4()),
        )
        with closing(_connect(self.path)) as connection, connection:
            connection.execute(
                "INSERT INTO auth_sessions "
                "(token_hash, session_id, user_id, kind, created_time, last_seen_time, "
                "expires_time, revoked_time) VALUES (?, ?, ?, 'owner', ?, ?, ?, NULL)",
                (
                    _token_hash(token),
                    principal.session_id,
                    principal.user_id,
                    issued_at.isoformat(),
                    issued_at.isoformat(),
                    expires_at.isoformat(),
                ),
            )
        return IssuedSession(token=token, principal=principal, expires_time=expires_at)

    def resolve(self, token: str, *, now: datetime | None = None) -> SessionPrincipal | None:
        if not token:
            return None
        resolved_at = _utc(now)
        with closing(_connect(self.path)) as connection, connection:
            row = connection.execute(
                "SELECT session_id, user_id, kind, expires_time FROM auth_sessions "
                "WHERE token_hash = ? AND revoked_time IS NULL",
                (_token_hash(token),),
            ).fetchone()
            if row is None or datetime.fromisoformat(row["expires_time"]) <= resolved_at:
                return None
            connection.execute(
                "UPDATE auth_sessions SET last_seen_time = ? WHERE token_hash = ?",
                (resolved_at.isoformat(), _token_hash(token)),
            )
        return SessionPrincipal(
            user_id=row["user_id"],
            kind=row["kind"],
            session_id=row["session_id"],
        )

    def revoke(self, token: str, *, now: datetime | None = None) -> SessionPrincipal | None:
        if not token:
            return None
        revoked_at = _utc(now)
        digest = _token_hash(token)
        with closing(_connect(self.path)) as connection, connection:
            row = connection.execute(
                "SELECT session_id, user_id, kind FROM auth_sessions "
                "WHERE token_hash = ? AND revoked_time IS NULL",
                (digest,),
            ).fetchone()
            if row is None:
                return None
            connection.execute(
                "UPDATE auth_sessions SET revoked_time = ? WHERE token_hash = ?",
                (revoked_at.isoformat(), digest),
            )
        return SessionPrincipal(
            user_id=row["user_id"],
            kind=row["kind"],
            session_id=row["session_id"],
        )
