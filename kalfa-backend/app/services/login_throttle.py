"""Failed-login throttling.

The store lives in process memory: every worker process counts on its own and
the counters reset on restart. That is enough for a single-shop deployment with
one API process; use a shared store (e.g. Redis) before running several workers.

The store is bounded: it keeps at most ``max_keys`` usernames, ordered by their
latest attempt, and evicts the least recently attempted one when full. Expired
entries are dropped lazily from the old end, so no call scans every key.
"""
import time
from collections import OrderedDict, deque
from collections.abc import Callable

MAX_FAILURES = 5
WINDOW_SECONDS = 15 * 60
MAX_KEYS = 10_000


class LoginThrottle:
    def __init__(
        self,
        max_failures: int = MAX_FAILURES,
        window_seconds: float = WINDOW_SECONDS,
        clock: Callable[[], float] = time.monotonic,
        max_keys: int = MAX_KEYS,
    ) -> None:
        self.max_failures = max_failures
        self.window_seconds = window_seconds
        self.clock = clock
        self.max_keys = max_keys
        # Least recently attempted key first.
        self._failures: OrderedDict[str, deque[float]] = OrderedDict()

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
        self._drop_expired(now)
        failures = self._recent(key, now)
        if failures is None:
            while len(self._failures) >= self.max_keys:
                self._failures.popitem(last=False)
            failures = self._failures[key] = deque()
        elif len(failures) >= self.max_failures:
            return False
        failures.append(now)
        self._failures.move_to_end(key)
        return True

    def _drop_expired(self, now: float) -> None:
        # Keys are ordered by latest attempt, so once the oldest key still has
        # a recent attempt, every later key does too.
        while self._failures:
            oldest_key, oldest = next(iter(self._failures.items()))
            if oldest and oldest[-1] > now - self.window_seconds:
                return
            del self._failures[oldest_key]

    def reset(self, key: str) -> None:
        self._failures.pop(key, None)

    def clear(self) -> None:
        self._failures.clear()


login_throttle = LoginThrottle()
