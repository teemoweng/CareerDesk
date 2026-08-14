import hashlib
import sqlite3
from datetime import datetime, timezone

import pytest


def _session_store_api():
    try:
        from careerdesk.platform.auth.session_store import AuthSessionStore, init_auth_db
    except ModuleNotFoundError:
        pytest.fail("application session store is not implemented")
    return AuthSessionStore, init_auth_db


def test_owner_session_persists_only_token_digest_and_can_be_revoked(tmp_path):
    AuthSessionStore, init_auth_db = _session_store_api()
    path = tmp_path / "auth.db"
    init_auth_db(path)
    store = AuthSessionStore(path)
    now = datetime(2026, 8, 14, 8, 0, tzinfo=timezone.utc)

    issued = store.issue_owner("teemo", now=now)

    assert issued.principal.user_id == "teemo"
    assert issued.principal.kind == "owner"
    assert len(issued.token) >= 40
    with sqlite3.connect(path) as connection:
        stored = connection.execute(
            "SELECT token_hash, user_id, kind, revoked_time FROM auth_sessions"
        ).fetchone()
    assert stored == (hashlib.sha256(issued.token.encode()).hexdigest(), "teemo", "owner", None)
    assert issued.token not in path.read_bytes().decode("latin-1")
    assert store.resolve(issued.token, now=now) == issued.principal

    assert store.revoke(issued.token, now=now) == issued.principal
    assert store.resolve(issued.token, now=now) is None


def test_unknown_or_expired_owner_session_fails_closed(tmp_path):
    AuthSessionStore, init_auth_db = _session_store_api()
    path = tmp_path / "auth.db"
    init_auth_db(path)
    store = AuthSessionStore(path)
    issued = store.issue_owner(
        "teemo",
        now=datetime(2026, 8, 1, 8, 0, tzinfo=timezone.utc),
    )

    assert store.resolve("not-a-real-token", now=datetime(2026, 8, 1, 8, 0, tzinfo=timezone.utc)) is None
    assert store.resolve(
        issued.token,
        now=datetime(2026, 8, 9, 8, 0, tzinfo=timezone.utc),
    ) is None
