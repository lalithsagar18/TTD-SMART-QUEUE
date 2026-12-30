"""Each test gets its own database and app."""

from __future__ import annotations

import datetime as dt
import hashlib
import os

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

from app import clock
from app.config import Config
from app.server import create_app

PASSWORD = "correct-horse-battery"
PEOPLE = [{"name": "Sita", "age": 40, "gender": "F"}]


def database_for(tmp_path) -> str:
    """A new SQLite file, or with TEST_DATABASE_URL set to a PostgreSQL server, a new database on it."""
    server = os.getenv("TEST_DATABASE_URL")
    if not server:
        return f"sqlite:///{(tmp_path / 'test.db').as_posix()}"
    name = "t_" + hashlib.sha1(str(tmp_path).encode()).hexdigest()[:20]
    admin_engine = create_engine(server, isolation_level="AUTOCOMMIT")
    with admin_engine.connect() as connection:
        if not connection.scalar(text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": name}):
            connection.execute(text(f'CREATE DATABASE "{name}"'))
    admin_engine.dispose()
    return make_url(server).set(database=name).render_as_string(hide_password=False)


def make_config(tmp_path, demo: bool) -> Config:
    return Config(
        database_url=database_for(tmp_path),
        secret_key="k" * 40,
        demo_mode=demo,
        initial_admin_password=PASSWORD,
        initial_staff_password=PASSWORD,
        frontend_dist=tmp_path / "no-website",
    )


@pytest.fixture
def client(tmp_path):
    with TestClient(create_app(make_config(tmp_path, demo=True))) as test_client:
        yield test_client


@pytest.fixture
def live_client(tmp_path):
    """Demo mode off, as for a real deployment."""
    with TestClient(create_app(make_config(tmp_path, demo=False))) as test_client:
        yield test_client


@pytest.fixture
def clock_at(monkeypatch):
    """Pretend it is a given time in India, today or `days` from today."""
    today = dt.datetime.now(clock.IST).date()

    def set_time(hour: int, minute: int = 0, days: int = 0) -> dt.datetime:
        moment = dt.datetime.combine(today + dt.timedelta(days=days), dt.time(hour, minute), tzinfo=clock.IST)
        monkeypatch.setattr(clock, "now_ist", lambda: moment)
        monkeypatch.setattr(clock, "now_ms", lambda: int(moment.timestamp() * 1000))
        return moment

    return set_time


def bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def pilgrim(client: TestClient, mobile: str = "9123456789", name: str = "Sita", device: str = "") -> dict:
    """Sign a new pilgrim in by OTP and return the request headers."""
    assert client.post("/api/auth/otp", json={"mobile": mobile}).status_code == 200
    reply = client.post("/api/auth/verify", json={"mobile": mobile, "code": "108108", "name": name, "device": device})
    assert reply.status_code == 200, reply.text
    return bearer(reply.json()["token"])


def worker(client: TestClient, login_id: str, device: str = "") -> dict:
    reply = client.post("/api/auth/staff", json={"loginId": login_id, "password": PASSWORD, "device": device})
    assert reply.status_code == 200, reply.text
    return bearer(reply.json()["token"])


def staff(client: TestClient, device: str = "") -> dict:
    return worker(client, "SEVA-104", device)


def admin(client: TestClient, device: str = "") -> dict:
    return worker(client, "CTRL-001", device)


def day(offset: int = 1) -> str:
    return (clock.today() + dt.timedelta(days=offset)).isoformat()


def booking_body(offset: int = 1, hour: int = 10, kind: str = "ssd", people: list | None = None) -> dict:
    return {"type": kind, "date": day(offset), "hour": hour, "people": people or PEOPLE}
