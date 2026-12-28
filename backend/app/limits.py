"""Limits on how often and how much. Kept in memory, which is enough for one server process."""

from __future__ import annotations

import threading
import time
from collections import deque

from starlette.responses import JSONResponse

from .errors import ApiError


class RateLimiter:
    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = {}
        self._lock = threading.Lock()

    def hit(self, key: str, limit: int, window: float) -> None:
        """Count one try against `key`, or refuse if it has had `limit` in the last `window` seconds.

        Checking and counting happen together, so tries sent all at once cannot slip past.
        """
        now = time.monotonic()
        with self._lock:
            if len(self._hits) > 50_000:  # never let the table grow without bound
                self._hits.clear()
            hits = self._hits.setdefault(key, deque())
            while hits and hits[0] < now - window:
                hits.popleft()
            if len(hits) >= limit:
                raise ApiError(429, "too_many", "Too many tries. Wait a few minutes and try again.")
            hits.append(now)

    def release(self, key: str) -> None:
        """Take back the latest try, for one that turned out to be right."""
        with self._lock:
            hits = self._hits.get(key)
            if hits:
                hits.pop()


class BodyLimit:
    """Refuse a request body over `limit` bytes, whether or not the sender says how long it is."""

    def __init__(self, app, limit: int) -> None:
        self.app, self.limit = app, limit

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        chunks, size = [], 0
        while True:
            message = await receive()
            if message["type"] != "http.request":
                return None  # the caller went away
            chunks.append(message.get("body", b""))
            size += len(chunks[-1])
            if size > self.limit:
                refusal = {"detail": {"code": "invalid", "message": "That is too large."}}
                return await JSONResponse(refusal, status_code=413)(scope, receive, send)
            if not message.get("more_body"):
                break

        waiting = [{"type": "http.request", "body": b"".join(chunks), "more_body": False}]

        async def replay():
            return waiting.pop() if waiting else await receive()

        return await self.app(scope, replay, send)
