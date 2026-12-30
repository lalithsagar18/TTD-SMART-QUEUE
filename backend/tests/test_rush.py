"""Many requests at the same moment, as when a day's darshan slots open.

A request that keeps its database connection while it waits for something else can stop everyone:
all the connections are held by requests that are waiting, and the one they wait for has none.
"""

import threading
import time
from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import QueuePool

from app.db import Base
from app.limits import RateLimiter
from conftest import bearer, pilgrim


def test_a_rush_is_all_answered(client):
    headers = pilgrim(client)
    with ThreadPoolExecutor(120) as rush:
        codes = list(rush.map(lambda _: client.get("/api/state", headers=headers).status_code, range(240)))
    assert codes.count(200) == 240


def test_waiting_for_the_limit_lock_holds_no_connection(tmp_path):
    url = f"sqlite:///{(tmp_path / 'one.db').as_posix()}"
    one = create_engine(url, poolclass=QueuePool, pool_size=1, max_overflow=0, pool_timeout=5,
                        connect_args={"check_same_thread": False})  # fmt: skip
    Base.metadata.create_all(one)
    sessions, limiter, failed = sessionmaker(one), RateLimiter(postgres=False), []

    def second_request():
        try:
            with sessions() as db:
                limiter.hit(db, "second", 5, 60)  # takes the lock, then needs the only connection
        except Exception as error:
            failed.append(error)

    with sessions() as db:
        db.execute(text("SELECT 1"))  # this request already holds that connection
        other = threading.Thread(target=second_request)
        other.start()
        time.sleep(0.3)
        limiter.hit(db, "first", 5, 60)
    other.join()
    one.dispose()
    assert not failed


def test_polling_says_nothing_new_and_keeps_the_security_headers(client):
    headers = pilgrim(client)
    first = client.get("/api/state", headers=headers)
    again = client.get("/api/state", headers={**headers, "If-None-Match": first.headers["ETag"]})
    refused = client.get("/api/state", headers=bearer("not-a-real-token"))
    assert (first.status_code, again.status_code, refused.status_code) == (200, 304, 401)
    for reply in (first, again, refused):
        assert reply.headers["x-frame-options"] == "DENY"
        assert reply.headers["x-content-type-options"] == "nosniff"
        assert reply.headers["cache-control"] == "no-store"
