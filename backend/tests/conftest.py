"""Each test gets its own database and app."""

from __future__ import annotations

import datetime as dt

import pytest
from fastapi.testclient import TestClient

from app import clock
from app.config import Config
from app.server import create_app

PASSWORD = "correct-horse-battery"
PEOPLE = [{"name": "Sita", "age": 40, "gender": "F"}]


def make_config(tmp_path, demo: bool) -> Config:
    return Config(
        database_url=f"sqlite:///{(tmp_path / 'test.db').as_posix()}",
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


def bearer(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


def pilgrim(client: TestClient, mobile: str = "9123456789", name: str = "Sita") -> dict:
    """Sign a new pilgrim in by OTP and return the request headers."""
    assert client.post("/api/auth/otp", json={"mobile": mobile}).status_code == 200
    reply = client.post("/api/auth/verify", json={"mobile": mobile, "code": "108108", "name": name})
    assert reply.status_code == 200, reply.text
    return bearer(reply.json()["token"])


def worker(client: TestClient, login_id: str) -> dict:
    reply = client.post("/api/auth/staff", json={"loginId": login_id, "password": PASSWORD})
    assert reply.status_code == 200, reply.text
    return bearer(reply.json()["token"])


def staff(client: TestClient) -> dict:
    return worker(client, "SEVA-104")


def admin(client: TestClient) -> dict:
    return worker(client, "CTRL-001")


def day(offset: int = 1) -> str:
    return (clock.today() + dt.timedelta(days=offset)).isoformat()


def booking_body(offset: int = 1, hour: int = 10, kind: str = "ssd", people: list | None = None) -> dict:
    return {"type": kind, "date": day(offset), "hour": hour, "people": people or PEOPLE}
