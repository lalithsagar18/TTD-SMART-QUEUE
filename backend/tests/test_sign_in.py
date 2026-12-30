"""Who can get in, and what each role is allowed to do."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from types import SimpleNamespace

import pytest

from app.deps import client_ip
from tests.conftest import PASSWORD, admin, bearer, booking_body, pilgrim, staff

ADMIN_CALLS = [
    ("patch", "/api/admin/settings", {"gatesOpen": 4}),
    ("post", "/api/admin/settings/reset", None),
    ("post", "/api/admin/alerts", {"level": "info", "title": "x", "zone": "gate"}),
    ("patch", "/api/admin/alerts/abc", {"status": "resolved"}),
    ("post", "/api/admin/announcements", {"text": "hello"}),
    ("patch", "/api/admin/team/abc", {"onDuty": False}),
    ("post", "/api/admin/reset", None),
]


def call(client, method, path, body, headers=None):
    return client.request(method.upper(), path, json=body, headers=headers or {})


@pytest.mark.parametrize("method,path,body", ADMIN_CALLS)
def test_control_room_calls_need_an_admin(client, method, path, body):
    assert call(client, method, path, body).status_code == 401
    assert call(client, method, path, body, pilgrim(client)).status_code == 403
    assert call(client, method, path, body, staff(client)).status_code == 403


def test_pilgrim_calls_need_a_pilgrim(client):
    assert client.post("/api/bookings", json=booking_body()).status_code == 401
    assert client.post("/api/bookings", json=booking_body(), headers=staff(client)).status_code == 403
    assert client.post("/api/gate/verify", json={"code": "TTD-7QK4MD"}, headers=pilgrim(client)).status_code == 403


def test_otp_sign_in_asks_a_new_number_for_a_name(client):
    assert client.post("/api/auth/otp", json={"mobile": "9000000009"}).json() == {"sent": True, "demoCode": "108108"}
    first = client.post("/api/auth/verify", json={"mobile": "9000000009", "code": "108108"})
    assert first.json() == {"needsName": True}
    second = client.post("/api/auth/verify", json={"mobile": "9000000009", "code": "108108", "name": "Gopal"})
    user = second.json()["user"]
    assert user["role"] == "pilgrim" and user["name"] == "Gopal" and user["mobile"] == "9000000009"
    assert "9000000009" not in user["id"]  # the id that travels with passes says nothing about them
    # the code is spent once it has signed someone in
    again = client.post("/api/auth/verify", json={"mobile": "9000000009", "code": "108108"})
    assert again.json()["detail"]["code"] == "otp_expired"


def test_wrong_otp_is_refused_and_only_five_tries_are_allowed(client):
    client.post("/api/auth/otp", json={"mobile": "9000000009"})
    for _ in range(5):
        reply = client.post("/api/auth/verify", json={"mobile": "9000000009", "code": "000000"})
        assert reply.json()["detail"]["code"] == "wrong_otp"
    # now even the right code is refused until a new one is asked for
    locked = client.post("/api/auth/verify", json={"mobile": "9000000009", "code": "108108", "name": "Gopal"})
    assert locked.status_code == 429


def test_otp_requests_for_one_number_are_limited(client):
    for _ in range(5):
        assert client.post("/api/auth/otp", json={"mobile": "9000000009"}).status_code == 200
    assert client.post("/api/auth/otp", json={"mobile": "9000000009"}).status_code == 429


def test_staff_password_and_lockout(client):
    assert client.post("/api/auth/staff", json={"loginId": "ctrl-001", "password": PASSWORD}).status_code == 200
    for _ in range(8):
        reply = client.post("/api/auth/staff", json={"loginId": "CTRL-001", "password": "guess"})
        assert reply.status_code == 401
    assert client.post("/api/auth/staff", json={"loginId": "CTRL-001", "password": PASSWORD}).status_code == 429


def test_password_guesses_sent_all_at_once_cannot_slip_past_the_lockout(client):
    def guess(_) -> int:
        return client.post("/api/auth/staff", json={"loginId": "CTRL-001", "password": "guess"}).status_code

    with ThreadPoolExecutor(12) as pool:
        codes = list(pool.map(guess, range(20)))
    assert codes.count(401) == 8 and codes.count(429) == 12


def test_the_callers_address_behind_a_proxy_cannot_be_made_up():
    def request(hops: int):
        app = SimpleNamespace(state=SimpleNamespace(config=SimpleNamespace(proxy_hops=hops)))
        headers = {"x-forwarded-for": "6.6.6.6, 1.2.3.4"}  # the first is what a caller typed in
        return SimpleNamespace(app=app, headers=headers, client=SimpleNamespace(host="10.0.0.1"))

    assert client_ip(request(0)) == "10.0.0.1"
    assert client_ip(request(1)) == "1.2.3.4"


def test_unknown_staff_id_looks_the_same_as_a_wrong_password(client):
    unknown = client.post("/api/auth/staff", json={"loginId": "NOBODY", "password": "guess"})
    wrong = client.post("/api/auth/staff", json={"loginId": "SEVA-104", "password": "guess"})
    assert (unknown.status_code, unknown.json()) == (wrong.status_code, wrong.json())


def test_signing_out_ends_the_token(client):
    headers = pilgrim(client)
    assert client.get("/api/state", headers=headers).json()["me"]["role"] == "pilgrim"
    client.post("/api/auth/signout", headers=headers)
    assert client.get("/api/state", headers=headers).status_code == 401


def test_a_made_up_token_is_refused(client):
    assert client.get("/api/state", headers=bearer("not-a-real-token")).status_code == 401


def test_demo_sign_ins_and_on_screen_codes_are_off_outside_demo_mode(live_client):
    for role in ("pilgrim", "staff", "admin"):
        assert live_client.post("/api/auth/demo", json={"role": role}).status_code == 404
    reply = live_client.post("/api/auth/otp", json={"mobile": "9000000009"})
    assert reply.status_code == 503 and "demoCode" not in reply.text
    state = live_client.get("/api/state").json()
    assert state["config"] == {"demoMode": False} and state["settings"]["demoCrowd"] is False
    assert state["announcements"] == []
    assert live_client.post("/api/admin/reset", headers=admin(live_client)).status_code == 404
