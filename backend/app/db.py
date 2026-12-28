"""Database engine. SQLite on a laptop, Postgres when hosted; the same code for both."""

from __future__ import annotations

from collections.abc import Iterator
from contextlib import contextmanager

from sqlalchemy import Engine, create_engine, event, text
from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    pass


SETUP_LOCK = 7_108_108_001  # any number, as long as every copy of the server uses the same one


@contextmanager
def setup_lock(engine: Engine) -> Iterator[None]:
    """Hosted copies of the server can start at the same moment. Only one at a time may set up the database."""
    if engine.dialect.name != "postgresql":
        yield
        return
    # a lock tied to a transaction also works through a connection pooler, and is let go when the block ends
    with engine.begin() as connection:
        connection.execute(text("SELECT pg_advisory_xact_lock(:key)"), {"key": SETUP_LOCK})
        yield


def make_engine(url: str) -> Engine:
    if not url.startswith("sqlite"):
        return create_engine(url, pool_pre_ping=True)

    engine = create_engine(url, connect_args={"check_same_thread": False, "timeout": 15})

    @event.listens_for(engine, "connect")
    def _pragmas(connection, _record):
        cursor = connection.cursor()
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.close()

    return engine
