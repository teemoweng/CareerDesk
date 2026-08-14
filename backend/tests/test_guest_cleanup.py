from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest

from careerdesk.platform.database import init_db, read_connection, transaction
from careerdesk.platform.storage.uploads import user_storage_key, user_upload_root


def _guest_cleanup_api():
    try:
        from careerdesk.platform.auth.guest_cleanup import (
            audit_tenant_cleanup_coverage,
            purge_guest_workspace,
        )
    except ModuleNotFoundError:
        pytest.fail("guest cleanup service is not implemented")
    return audit_tenant_cleanup_coverage, purge_guest_workspace


def _seed_business_rows(db_path: str, user_id: str) -> None:
    now = datetime(2026, 8, 14, 8, 0, tzinfo=timezone.utc).isoformat()
    with transaction(db_path) as connection:
        connection.execute(
            "INSERT INTO companies (user_id, name, created_time, updated_time) "
            "VALUES (?, ?, ?, ?)",
            (user_id, f"{user_id}-company", now, now),
        )
        connection.execute(
            "INSERT INTO applications "
            "(user_id, company, position, created_time, updated_time) VALUES (?, ?, ?, ?, ?)",
            (user_id, f"{user_id}-company", f"{user_id}-role", now, now),
        )
        connection.execute(
            "INSERT INTO preferences (user_id, key, value, created_time, updated_time) "
            "VALUES (?, 'response_tone', 'clear', ?, ?)",
            (user_id, now, now),
        )


def _tenant_row_count(db_path: str, user_id: str) -> int:
    with read_connection(db_path) as connection:
        count = 0
        for (table_name,) in connection.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
        ):
            columns = {
                row[1] for row in connection.execute(f'PRAGMA table_info("{table_name}")')
            }
            if "user_id" in columns:
                count += connection.execute(
                    f'SELECT COUNT(*) FROM "{table_name}" WHERE user_id = ?',
                    (user_id,),
                ).fetchone()[0]
        return count


def _existing_upload_root(data_dir: Path, category: str, user_id: str) -> Path:
    return data_dir / "uploads" / category / user_storage_key(user_id)


def test_guest_purge_removes_only_claimed_tenant_rows_and_uploads(tmp_path):
    _, purge_guest_workspace = _guest_cleanup_api()
    from careerdesk.platform.auth.session_store import AuthSessionStore, init_auth_db

    data_dir = tmp_path / "data"
    db_path = str(data_dir / "careerdesk.db")
    auth_path = data_dir / "auth.db"
    init_db(db_path)
    init_auth_db(auth_path)
    store = AuthSessionStore(auth_path)
    guest_a = store.issue_guest().principal.user_id
    guest_b = store.issue_guest().principal.user_id
    for user_id in (guest_a, guest_b, "teemo"):
        _seed_business_rows(db_path, user_id)
        for category in ("chat", "resumes"):
            (user_upload_root(data_dir, category, user_id) / "sample.txt").write_text(
                user_id,
                encoding="utf-8",
            )

    result = purge_guest_workspace(
        db_path=db_path,
        data_dir=data_dir,
        auth_store=store,
        user_id=guest_a,
    )

    assert result.status == "purged"
    assert _tenant_row_count(db_path, guest_a) == 0
    assert _tenant_row_count(db_path, guest_b) > 0
    assert _tenant_row_count(db_path, "teemo") > 0
    assert not _existing_upload_root(data_dir, "chat", guest_a).exists()
    assert not _existing_upload_root(data_dir, "resumes", guest_a).exists()
    assert _existing_upload_root(data_dir, "chat", guest_b).is_dir()
    assert _existing_upload_root(data_dir, "resumes", "teemo").is_dir()
    with read_connection(db_path) as connection:
        immutable_delete_triggers = connection.execute(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'trigger' AND name IN "
            "('trg_application_intake_owner_immutable_delete', "
            "'trg_preference_owner_immutable_delete', "
            "'trg_preference_item_command_owner_immutable_delete', "
            "'trg_preference_item_command_immutable_delete')"
        ).fetchone()[0]
    assert immutable_delete_triggers == 4
    assert purge_guest_workspace(
        db_path=db_path,
        data_dir=data_dir,
        auth_store=store,
        user_id=guest_a,
    ).status == "purged"


def test_cleanup_audit_covers_every_tenant_table_in_current_schema(tmp_path):
    audit_tenant_cleanup_coverage, _ = _guest_cleanup_api()
    db_path = str(tmp_path / "careerdesk.db")
    init_db(db_path)

    assert audit_tenant_cleanup_coverage(db_path) == ()


def test_expired_guest_sweep_claims_and_purges_abandoned_workspace(tmp_path):
    try:
        from careerdesk.platform.auth.guest_cleanup import run_guest_cleanup_sweep
    except ImportError:
        pytest.fail("expired guest sweep is not implemented")
    from careerdesk.platform.auth.session_store import AuthSessionStore, init_auth_db

    data_dir = tmp_path / "data"
    db_path = str(data_dir / "careerdesk.db")
    auth_path = data_dir / "auth.db"
    init_db(db_path)
    init_auth_db(auth_path)
    store = AuthSessionStore(auth_path)
    created = datetime(2026, 8, 1, 8, 0, tzinfo=timezone.utc)
    guest = store.issue_guest(now=created).principal.user_id
    _seed_business_rows(db_path, guest)

    result = run_guest_cleanup_sweep(
        db_path=db_path,
        data_dir=data_dir,
        auth_store=store,
        now=datetime(2026, 8, 2, 9, 0, tzinfo=timezone.utc),
    )

    assert result.claimed == 1
    assert result.purged == 1
    assert result.pending == 0
    assert _tenant_row_count(db_path, guest) == 0
    assert store.guest_state(guest) == "purged"


def test_purged_guest_tombstone_removes_late_job_writes_before_retiring(tmp_path):
    _, purge_guest_workspace = _guest_cleanup_api()
    from careerdesk.platform.auth.guest_cleanup import run_guest_cleanup_sweep
    from careerdesk.platform.auth.session_store import AuthSessionStore, init_auth_db

    data_dir = tmp_path / "data"
    db_path = str(data_dir / "careerdesk.db")
    auth_path = data_dir / "auth.db"
    init_db(db_path)
    init_auth_db(auth_path)
    store = AuthSessionStore(auth_path)
    created = datetime(2026, 8, 1, 8, 0, tzinfo=timezone.utc)
    guest = store.issue_guest(now=created).principal.user_id
    _seed_business_rows(db_path, guest)

    first = purge_guest_workspace(
        db_path=db_path,
        data_dir=data_dir,
        auth_store=store,
        user_id=guest,
        now=created + timedelta(hours=25),
    )
    assert first.status == "purged"
    assert store.guest_state(guest) == "purged"

    _seed_business_rows(db_path, guest)
    second = run_guest_cleanup_sweep(
        db_path=db_path,
        data_dir=data_dir,
        auth_store=store,
        now=created + timedelta(hours=27),
    )
    assert second.purged == 1
    assert _tenant_row_count(db_path, guest) == 0
    assert store.guest_state(guest) == "purged"

    retired = run_guest_cleanup_sweep(
        db_path=db_path,
        data_dir=data_dir,
        auth_store=store,
        now=created + timedelta(hours=50),
    )
    assert retired.purged == 1
    assert store.guest_state(guest) is None
