"""Bounded, thread-safe in-memory sliding-window rate limiter."""

import threading
import time
from collections import OrderedDict, deque

from fastapi import HTTPException, Request, status


class SlidingWindowRateLimiter:
    """Per-client sliding-window rate limiter with bounded memory footprint."""

    def __init__(
        self,
        max_requests: int,
        window_seconds: float = 60.0,
        max_tracked_clients: int = 2048,
    ) -> None:
        self._max_requests = max_requests
        self._window_seconds = window_seconds
        self._max_tracked_clients = max_tracked_clients
        self._buckets: OrderedDict[str, deque[float]] = OrderedDict()
        self._lock = threading.Lock()

    def check(self, request: Request) -> None:
        """Raise HTTP 429 if client exceeds `max_requests` within `window_seconds`."""
        if self._max_requests <= 0:
            return

        client_key = request.client.host if request.client else "unknown"
        now = time.monotonic()
        cutoff = now - self._window_seconds

        with self._lock:
            bucket = self._buckets.get(client_key)
            if bucket is None:
                if len(self._buckets) >= self._max_tracked_clients:
                    self._buckets.popitem(last=False)
                bucket = deque()
                self._buckets[client_key] = bucket
            else:
                self._buckets.move_to_end(client_key)

            while bucket and bucket[0] <= cutoff:
                bucket.popleft()

            if len(bucket) >= self._max_requests:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many analysis requests. Please wait a moment and try again.",
                )

            bucket.append(now)
