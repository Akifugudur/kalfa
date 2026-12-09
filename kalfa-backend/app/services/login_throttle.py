"""Failed-login throttling.

The store lives in process memory: every worker process counts on its own and
the counters reset on restart. That is enough for a single-shop deployment with
one API process; use a shared store (e.g. Redis) before running several workers.
"""
import time
from collections import deque
from collections.abc import Callable

MAX_FAILURES = 5
WINDOW_SECONDS = 15 * 60
_PURGE_THRESHOLD = 10_000


class LoginThrottle:
    def __init__(
        self,
        max_failures: int = MAX_FAILURES,
        window_seconds: float = WINDOW_SECONDS,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self.max_failures = max_failures
        self.window_seconds = window_seconds
        self.clock = clock
        self._failures: dict[str, deque[float]] = {}

    def _recent(self, key: str, now: float) -> deque[float] | None:
        failures = self._failures.get(key)
        if failures is None:
            return None
        while failures and failures[0] <= now - self.window_seconds:
            failures.popleft()
        if not failures:
            del self._failures[key]
            return None
        return failures

    def try_acquire(self, key: str) -> bool:
        """Count a login attempt up front; False when the key is blocked.

        Check and record happen without an await in between, so concurrent
        requests cannot all slip past the limit while earlier ones are still
        verifying the password. A successful login calls reset(); a failed
        one simply leaves its attempt counted.
        """
        now = self.clock()
        if len(self._failures) >= _PURGE_THRESHOLD:
            for stale in list(self._failures):
                self._recent(stale, now)
        failures = self._recent(key, now)
        if failures is None:
            failures = self._failures[key] = deque()
        elif len(failures) >= self.max_failures:
            return False
        failures.append(now)
        return True

    def reset(self, key: str) -> None:
        self._failures.pop(key, None)

    def clear(self) -> None:
        self._failures.clear()


login_throttle = LoginThrottle()
