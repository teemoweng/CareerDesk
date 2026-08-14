"""Startup and reverse-order teardown of process resources."""

import asyncio
import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI

from ..auth import verify_auth_config
from ..core.config import get_settings
from ..platform.database import derived_db_path, init_db, truncate_wal_if_oversized
from ..platform.ai.tracing import close_shared_tracers, maintain_trace_files
from ..platform.runtime import (InstanceLock, InstanceLockError,
                                acquire_instance_lock)
from ..platform.storage.private import harden_managed_data_tree


logger = logging.getLogger(__name__)
GUEST_CLEANUP_INTERVAL_SECONDS = 60 * 60


def _run_guest_sweep(settings, auth_store) -> None:
    from ..features.auth.guest_cleanup import run_guest_cleanup_sweep

    run_guest_cleanup_sweep(
        db_path=settings.db_path,
        data_dir=settings.data_dir,
        auth_store=auth_store,
    )


async def _guest_cleanup_loop(settings, auth_store) -> None:
    while True:
        await asyncio.sleep(GUEST_CLEANUP_INTERVAL_SECONDS)
        try:
            await asyncio.to_thread(_run_guest_sweep, settings, auth_store)
        except Exception as error:  # noqa: BLE001 -- cleanup must retry after any boundary failure
            logger.warning(
                "guest cleanup sweep failed error_type=%s",
                type(error).__name__,
            )


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Initialize and recover under single ownership of the data root."""
    settings = get_settings()
    transferred_lock = getattr(app.state, "instance_lock", None)
    instance_lock: InstanceLock | None = None
    guest_cleanup_task: asyncio.Task | None = None
    try:
        if transferred_lock is not None:
            expected_root = Path(settings.data_dir).resolve()
            if (not isinstance(transferred_lock, InstanceLock)
                    or transferred_lock.released
                    or transferred_lock.path.parent != expected_root):
                raise InstanceLockError(
                    "启动器交付的实例锁无效或不属于当前数据目录",
                    lock_path=expected_root / ".careerdesk.instance.lock",
                )
            instance_lock = transferred_lock

        verify_auth_config()
        if instance_lock is None:
            instance_lock = acquire_instance_lock(
                settings.data_dir,
                entrypoint=settings.runtime_mode,
            )
            app.state.instance_lock = instance_lock

    # Lock before database/recovery so a second process cannot misclassify live work.
        harden_managed_data_tree(settings.data_dir)
        auth_store = getattr(app.state, "auth_session_store", None)
        if auth_store is not None:
            from ..platform.auth.session_store import init_auth_db

            init_auth_db(auth_store.path)
        trace_path = Path(settings.trace_path)
        maintain_trace_files(trace_path)
        init_db(settings.db_path)

        from ..orchestration.assistant.service import maintain_turn_ledger
        from ..services.recovery import recover_interrupted_work

        maintain_turn_ledger(settings.db_path)
        recover_interrupted_work(settings.db_path)
        if auth_store is not None:
            try:
                await asyncio.to_thread(_run_guest_sweep, settings, auth_store)
            except Exception as error:  # noqa: BLE001 -- startup remains available for retry
                logger.warning(
                    "startup guest cleanup failed error_type=%s",
                    type(error).__name__,
                )
            guest_cleanup_task = asyncio.create_task(
                _guest_cleanup_loop(settings, auth_store),
                name="careerdesk-guest-cleanup",
            )
            app.state.guest_cleanup_task = guest_cleanup_task
        # Startup is the only request-free window; truncate oversized WAL if available.
        for database in (settings.db_path, derived_db_path(settings.db_path)):
            truncate_wal_if_oversized(database)
        yield
    finally:
        if guest_cleanup_task is not None:
            guest_cleanup_task.cancel()
            await asyncio.gather(guest_cleanup_task, return_exceptions=True)
        try:
            close_shared_tracers()
        finally:
        # The lock is the final boundary; closer failures must not retain it forever.
            if instance_lock is not None:
                instance_lock.release()
                if getattr(app.state, "instance_lock", None) is instance_lock:
                    del app.state.instance_lock
