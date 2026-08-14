"""Small bounded in-process throttle for embedded owner credential checks."""

from collections import deque
from datetime import datetime, timedelta, timezone


class LoginThrottle:
    """Limit repeated failures without persisting client addresses."""

    def __init__(self, *, limit: int = 5, window: timedelta = timedelta(minutes=5),
                 max_keys: int = 1_000) -> None:
        self.limit = limit
        self.window = window
        self.max_keys = max_keys
        self._failures: dict[str, deque[datetime]] = {}

    @staticmethod
    def _utc(now: datetime | None = None) -> datetime:
        current = now or datetime.now(timezone.utc)
        if current.tzinfo is None:
            raise ValueError("login throttle timestamps must be timezone-aware")
        return current.astimezone(timezone.utc)

    def _prune(self, now: datetime) -> None:
        cutoff = now - self.window
        for key in tuple(self._failures):
            attempts = self._failures[key]
            while attempts and attempts[0] <= cutoff:
                attempts.popleft()
            if not attempts:
                del self._failures[key]

    def allows(self, key: str, *, now: datetime | None = None) -> bool:
        current = self._utc(now)
        self._prune(current)
        return len(self._failures.get(key, ())) < self.limit

    def record_failure(self, key: str, *, now: datetime | None = None) -> None:
        current = self._utc(now)
        self._prune(current)
        if key not in self._failures and len(self._failures) >= self.max_keys:
            oldest = min(
                self._failures,
                key=lambda candidate: self._failures[candidate][0],
            )
            del self._failures[oldest]
        self._failures.setdefault(key, deque()).append(current)

    def clear(self, key: str) -> None:
        self._failures.pop(key, None)
