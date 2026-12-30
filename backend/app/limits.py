"""Limits on how often and how much."""

from __future__ import annotations

import random
import threading
from contextlib import nullcontext

from sqlalchemy import delete, func, select, text
from sqlalchemy.orm import Session
from starlette.responses import JSONResponse

from . import clock
from .errors import ApiError
from .models import RateHit


class RateLimiter:
    """How often something may be tried. Counted in the database, so every copy of the server agrees."""

    def __init__(self, postgres: bool) -> None:
        self._postgres = postgres
        # SQLite has no advisory locks, so one lock for the whole process keeps check-and-count together
        # there. Postgres locks each key by itself, so different people never wait for one another
        self._lock = nullcontext() if postgres else threading.Lock()

    def hit(self, db: Session, key: str, limit: int, window: float) -> int:
        """Count one try against `key`, or refuse if it has had `limit` in the last `window` seconds.

        Checking and counting happen under a lock on the key, so tries sent all at once cannot slip past.
        This commits, so call it before writing anything else.
        """
        key = key[:120]
        if not self._postgres:
            db.commit()  # wait for the lock holding nothing: whoever has the lock needs a connection
        with self._lock:
            if self._postgres:  # one queue per key, shared with every copy of the server
                db.execute(text("SELECT pg_advisory_xact_lock(hashtext(:key))"), {"key": key})
            now = clock.now_ms()
            since = now - int(window * 1000)
            count = db.scalar(select(func.count()).select_from(RateHit).where(RateHit.key == key, RateHit.at > since))
            if count >= limit:
                db.rollback()
                raise ApiError(429, "too_many", "Too many tries. Wait a few minutes and try again.")
            tried = RateHit(key=key, at=now)
            db.add(tried)
            if random.random() < 0.02:  # now and then, throw away counts too old to matter
                db.execute(delete(RateHit).where(RateHit.at < now - 86_400_000))
            db.commit()
            return tried.id

    def release(self, db: Session, hit_id: int) -> None:
        """Take back a try that turned out to be right."""
        db.execute(delete(RateHit).where(RateHit.id == hit_id))
        db.commit()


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
