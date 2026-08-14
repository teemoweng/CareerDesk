"""Claim-first deletion of every server-owned guest workspace artifact."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime
from pathlib import Path
from typing import Literal

from ...agentic.memory import clear_conversation_history
from ...platform.database import read_connection, transaction
from ...platform.storage.uploads import remove_user_upload_root
from ...platform.auth.session_store import AuthSessionStore


TENANT_DELETE_ORDER = (
    "assistant_turn_cancellations",
    "preference_item_commands",
    "preference_item_command_owners",
    "application_intake_operation_owners",
    "review_question_occurrences",
    "question_set_items",
    "question_set_commands",
    "grill_sessions",
    "competency_progress",
    "status_log",
    "application_update_undo_commands",
    "review_timeline_entry_edit_undo_commands",
    "preference_owners",
    "questions",
    "question_sets",
    "timeline_entries",
    "applications",
    "resumes",
    "companies",
    "knowledge_points",
    "preferences",
    "assistant_turns",
    "journal",
)
_DIRECT_SPECIAL_TABLES = frozenset({"grill_answers", "grill_session_items"})
_INDIRECT_TABLES = frozenset({"question_knowledge"})
_UNSCOPED_TABLES = frozenset({"meta"})
_IMMUTABLE_DELETE_TRIGGERS = (
    "trg_application_intake_owner_immutable_delete",
    "trg_preference_owner_immutable_delete",
    "trg_preference_item_command_owner_immutable_delete",
    "trg_preference_item_command_immutable_delete",
)


@dataclass(frozen=True, slots=True)
class PurgeResult:
    status: Literal["purged", "pending"]


@dataclass(frozen=True, slots=True)
class GuestSweepResult:
    claimed: int
    purged: int
    pending: int


def audit_tenant_cleanup_coverage(db_path: str) -> tuple[str, ...]:
    """Return unclassified tables so schema growth cannot silently leak guest data."""
    reviewed_direct = frozenset(TENANT_DELETE_ORDER) | _DIRECT_SPECIAL_TABLES
    issues: list[str] = []
    with read_connection(db_path) as connection:
        tables = connection.execute(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'"
        ).fetchall()
        for (table_name,) in tables:
            columns = {
                row[1] for row in connection.execute(f'PRAGMA table_info("{table_name}")')
            }
            if "user_id" in columns:
                if table_name not in reviewed_direct:
                    issues.append(table_name)
            elif "sc_user" in columns:
                if table_name != "session_messages":
                    issues.append(table_name)
            elif table_name not in _INDIRECT_TABLES | _UNSCOPED_TABLES:
                issues.append(table_name)
    return tuple(sorted(issues))


def _delete_primary_rows(db_path: str, user_id: str) -> None:
    uncovered = audit_tenant_cleanup_coverage(db_path)
    if uncovered:
        raise RuntimeError(f"unclassified_tenant_table:{','.join(uncovered)}")
    clear_conversation_history(db_path, user_id=user_id)
    with transaction(db_path) as connection:
        connection.execute("PRAGMA defer_foreign_keys = ON")
        trigger_sql: list[str] = []
        for trigger_name in _IMMUTABLE_DELETE_TRIGGERS:
            row = connection.execute(
                "SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = ?",
                (trigger_name,),
            ).fetchone()
            if row is None or not isinstance(row[0], str):
                raise RuntimeError(f"missing_guest_cleanup_trigger:{trigger_name}")
            trigger_sql.append(row[0])
            connection.execute(f'DROP TRIGGER "{trigger_name}"')
        connection.execute(
            "DELETE FROM question_knowledge "
            "WHERE question_id IN (SELECT id FROM questions WHERE user_id = ?) "
            "OR knowledge_point_id IN (SELECT id FROM knowledge_points WHERE user_id = ?)",
            (user_id, user_id),
        )
        connection.execute("DELETE FROM grill_answers WHERE user_id = ?", (user_id,))
        connection.execute(
            "DELETE FROM grill_session_items WHERE session_id IN "
            "(SELECT id FROM grill_sessions WHERE user_id = ?)",
            (user_id,),
        )
        for table_name in TENANT_DELETE_ORDER:
            connection.execute(
                f'DELETE FROM "{table_name}" WHERE user_id = ?',
                (user_id,),
            )
        for statement in trigger_sql:
            connection.execute(statement)


def purge_guest_workspace(*, db_path: str, data_dir: str | Path,
                          auth_store: AuthSessionStore, user_id: str,
                          now: datetime | None = None) -> PurgeResult:
    """Invalidate and delete one guest idempotently; failures stay claimed for retry."""
    if not user_id.startswith("guest:"):
        raise ValueError("only guest workspaces can be purged")
    state = auth_store.guest_state(user_id)
    if state is None:
        return PurgeResult(status="purged")
    if state == "purged":
        return PurgeResult(status="purged")
    if state != "deleting" and not auth_store.claim_guest_for_purge(user_id, now=now):
        return PurgeResult(status="pending")
    try:
        _delete_primary_rows(db_path, user_id)
        for category in ("chat", "resumes"):
            remove_user_upload_root(data_dir, category, user_id)
    except Exception as error:
        auth_store.fail_guest_purge(user_id, type(error).__name__)
        return PurgeResult(status="pending")
    auth_store.complete_guest_purge(user_id, now=now)
    return PurgeResult(status="purged")


def run_guest_cleanup_sweep(*, db_path: str, data_dir: str | Path,
                            auth_store: AuthSessionStore, now: datetime | None = None,
                            limit: int = 100) -> GuestSweepResult:
    """Claim a bounded expired batch and attempt every purge independently."""
    user_ids = auth_store.claim_expired_guests(now=now, limit=limit)
    purged = 0
    pending = 0
    for user_id in user_ids:
        result = purge_guest_workspace(
            db_path=db_path,
            data_dir=data_dir,
            auth_store=auth_store,
            user_id=user_id,
            now=now,
        )
        if result.status == "purged":
            purged += 1
        else:
            pending += 1
    return GuestSweepResult(claimed=len(user_ids), purged=purged, pending=pending)
