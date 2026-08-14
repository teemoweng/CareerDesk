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
GUEST_SESSION_RETENTION = timedelta(hours=24)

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

CREATE TABLE IF NOT EXISTS guest_workspaces (
    user_id TEXT PRIMARY KEY CHECK (user_id LIKE 'guest:%'),
    state TEXT NOT NULL CHECK (state IN ('active', 'deleting', 'purge_failed', 'purged')),
    created_time TEXT NOT NULL,
    last_active_time TEXT NOT NULL,
    expires_time TEXT NOT NULL,
    claimed_time TEXT,
    last_error_code TEXT,
    purged_time TEXT,
    retire_time TEXT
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

    def issue_guest(self, *, now: datetime | None = None) -> IssuedSession:
        issued_at = _utc(now)
        expires_at = issued_at + GUEST_SESSION_RETENTION
        token = secrets.token_urlsafe(32)
        principal = SessionPrincipal(
            user_id=f"guest:{uuid4()}",
            kind="guest",
            session_id=str(uuid4()),
        )
        with closing(_connect(self.path)) as connection, connection:
            connection.execute(
                "INSERT INTO guest_workspaces "
                "(user_id, state, created_time, last_active_time, expires_time, "
                "claimed_time, last_error_code, purged_time, retire_time) "
                "VALUES (?, 'active', ?, ?, ?, NULL, NULL, NULL, NULL)",
                (
                    principal.user_id,
                    issued_at.isoformat(),
                    issued_at.isoformat(),
                    expires_at.isoformat(),
                ),
            )
            connection.execute(
                "INSERT INTO auth_sessions "
                "(token_hash, session_id, user_id, kind, created_time, last_seen_time, "
                "expires_time, revoked_time) VALUES (?, ?, ?, 'guest', ?, ?, ?, NULL)",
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
            if row["kind"] == "guest":
                guest = connection.execute(
                    "SELECT state, expires_time FROM guest_workspaces WHERE user_id = ?",
                    (row["user_id"],),
                ).fetchone()
                if (
                    guest is None
                    or guest["state"] != "active"
                    or datetime.fromisoformat(guest["expires_time"]) <= resolved_at
                ):
                    return None
                extended = resolved_at + GUEST_SESSION_RETENTION
                connection.execute(
                    "UPDATE guest_workspaces SET last_active_time = ?, expires_time = ? "
                    "WHERE user_id = ? AND state = 'active'",
                    (resolved_at.isoformat(), extended.isoformat(), row["user_id"]),
                )
                connection.execute(
                    "UPDATE auth_sessions SET expires_time = ? WHERE token_hash = ?",
                    (extended.isoformat(), _token_hash(token)),
                )
            connection.execute(
                "UPDATE auth_sessions SET last_seen_time = ? WHERE token_hash = ?",
                (resolved_at.isoformat(), _token_hash(token)),
            )
        return SessionPrincipal(
            user_id=row["user_id"],
            kind=row["kind"],
            session_id=row["session_id"],
        )

    def claim_guest_for_purge(self, user_id: str, *, now: datetime | None = None) -> bool:
        claimed_at = _utc(now).isoformat()
        with closing(_connect(self.path)) as connection, connection:
            changed = connection.execute(
                "UPDATE guest_workspaces SET state = 'deleting', claimed_time = ?, "
                "last_error_code = NULL WHERE user_id = ? "
                "AND state IN ('active', 'purge_failed')",
                (claimed_at, user_id),
            ).rowcount
            if changed:
                connection.execute(
                    "UPDATE auth_sessions SET revoked_time = COALESCE(revoked_time, ?) "
                    "WHERE user_id = ?",
                    (claimed_at, user_id),
                )
        return changed == 1

    def claim_expired_guests(self, *, now: datetime | None = None, limit: int = 100) -> list[str]:
        if limit < 1 or limit > 1_000:
            raise ValueError("guest cleanup claim limit must be between 1 and 1000")
        claimed_at = _utc(now)
        with closing(_connect(self.path)) as connection, connection:
            rows = connection.execute(
                "SELECT user_id FROM guest_workspaces "
                "WHERE (state = 'active' AND expires_time <= ?) OR state = 'purge_failed' "
                "OR (state = 'purged' AND claimed_time <= ?) "
                "ORDER BY expires_time, user_id LIMIT ?",
                (
                    claimed_at.isoformat(),
                    (claimed_at - timedelta(hours=1)).isoformat(),
                    limit,
                ),
            ).fetchall()
            claimed: list[str] = []
            for row in rows:
                changed = connection.execute(
                    "UPDATE guest_workspaces SET state = 'deleting', claimed_time = ?, "
                    "last_error_code = NULL WHERE user_id = ? "
                    "AND ((state = 'active' AND expires_time <= ?) OR state = 'purge_failed' "
                    "OR (state = 'purged' AND claimed_time <= ?))",
                    (
                        claimed_at.isoformat(),
                        row["user_id"],
                        claimed_at.isoformat(),
                        (claimed_at - timedelta(hours=1)).isoformat(),
                    ),
                ).rowcount
                if not changed:
                    continue
                connection.execute(
                    "UPDATE auth_sessions SET revoked_time = COALESCE(revoked_time, ?) "
                    "WHERE user_id = ?",
                    (claimed_at.isoformat(), row["user_id"]),
                )
                claimed.append(row["user_id"])
        return claimed

    def guest_state(self, user_id: str) -> str | None:
        with closing(_connect(self.path)) as connection:
            row = connection.execute(
                "SELECT state FROM guest_workspaces WHERE user_id = ?",
                (user_id,),
            ).fetchone()
        return row["state"] if row is not None else None

    def complete_guest_purge(self, user_id: str, *, now: datetime | None = None) -> None:
        completed_at = _utc(now)
        with closing(_connect(self.path)) as connection, connection:
            connection.execute("DELETE FROM auth_sessions WHERE user_id = ?", (user_id,))
            row = connection.execute(
                "SELECT retire_time FROM guest_workspaces WHERE user_id = ? AND state = 'deleting'",
                (user_id,),
            ).fetchone()
            if row is None:
                return
            retire_time = (
                datetime.fromisoformat(row["retire_time"])
                if row["retire_time"] is not None
                else completed_at + GUEST_SESSION_RETENTION
            )
            if retire_time <= completed_at:
                connection.execute("DELETE FROM guest_workspaces WHERE user_id = ?", (user_id,))
            else:
                connection.execute(
                    "UPDATE guest_workspaces SET state = 'purged', claimed_time = ?, "
                    "last_error_code = NULL, purged_time = COALESCE(purged_time, ?), "
                    "retire_time = ? WHERE user_id = ? AND state = 'deleting'",
                    (
                        completed_at.isoformat(),
                        completed_at.isoformat(),
                        retire_time.isoformat(),
                        user_id,
                    ),
                )

    def fail_guest_purge(self, user_id: str, error_code: str) -> None:
        with closing(_connect(self.path)) as connection, connection:
            connection.execute(
                "UPDATE guest_workspaces SET state = 'purge_failed', last_error_code = ? "
                "WHERE user_id = ? AND state = 'deleting'",
                (error_code[:100], user_id),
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
