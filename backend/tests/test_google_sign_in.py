"""Continue with Google: only a token Google signed for this site signs anyone in."""

from __future__ import annotations

import dataclasses
import time

import jwt
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient

from app import clock, google_auth, seed
from app.server import create_app
from tests.conftest import admin, bearer, booking_body, make_config

CLIENT_ID = "1234-test.apps.googleusercontent.com"
GOOGLE_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture(autouse=True)
def stand_in_for_google(monkeypatch):
    """The test's own key in place of Google's, so no network is needed."""
    monkeypatch.setattr(google_auth, "signing_key", lambda token: GOOGLE_KEY.public_key())


def app_with_google(tmp_path, demo: bool = True):
    return create_app(dataclasses.replace(make_config(tmp_path, demo=demo), google_client_id=CLIENT_ID))


@pytest.fixture
def google(tmp_path):
    with TestClient(app_with_google(tmp_path)) as client:
        yield client


count = iter(range(1, 10_000))


def credential(key=GOOGLE_KEY, **changes) -> str:
    now = int(time.time())
    claims = {
        "iss": "https://accounts.google.com",
        "aud": CLIENT_ID,
        "sub": "110000000000000000001",
        "email": "lakshmi@example.com",
        "email_verified": True,
        "name": "Lakshmi Devi",
        "picture": "https://lh3.googleusercontent.com/a/photo",
        "iat": now,
        "exp": now + 3600,
        "jti": str(next(count)),  # every button press gives a new token
    }
    claims.update(changes)
    return jwt.encode({k: v for k, v in claims.items() if v is not None}, key, algorithm="RS256")


def sign_in(client, token: str, device: str = ""):
    return client.post("/api/auth/google", json={"credential": token, "device": device})


def test_google_sign_in_makes_a_pilgrim_and_finds_them_again(google):
    first = sign_in(google, credential())
    assert first.status_code == 200, first.text
    user = first.json()["user"]
    assert user["role"] == "pilgrim" and user["name"] == "Lakshmi Devi" and user["google"] is True
    assert user["email"] == "lakshmi@example.com" and user["picture"].startswith("https://lh3.")

    again = sign_in(google, credential(name="A new name on Google", email="other@example.com"))
    assert again.json()["user"]["id"] == user["id"]  # Google's id finds them, not the address
    assert again.json()["user"]["name"] == "Lakshmi Devi"

    headers = bearer(again.json()["token"])
    state = google.get("/api/state", headers=headers).json()
    assert state["me"]["email"] == "other@example.com"
    assert state["config"]["googleClientId"] == CLIENT_ID
    assert google.post("/api/bookings", json=booking_body(), headers=headers).status_code == 201


def test_another_person_gets_their_own_account(google):
    one = sign_in(google, credential()).json()["user"]
    two = sign_in(google, credential(sub="220000000000000000002", email="gopal@example.com", name="Gopal")).json()["user"]
    assert one["id"] != two["id"]


@pytest.mark.parametrize(
    "changes",
    [
        {"aud": "someone-else.apps.googleusercontent.com"},
        {"iss": "https://accounts.example.com"},
        {"exp": int(time.time()) - 600},
        {"email_verified": False},
        {"email": None},
        {"sub": None},
    ],
)
def test_a_token_that_is_not_right_is_refused(google, changes):
    reply = sign_in(google, credential(**changes))
    assert reply.status_code == 401 and reply.json()["detail"]["code"] == "google_refused"


def test_a_token_signed_by_someone_else_or_made_up_is_refused(google):
    assert sign_in(google, credential(key=OTHER_KEY)).status_code == 401
    assert sign_in(google, "not-a-real-token-at-all").status_code == 401


def test_each_token_signs_in_only_once(google):
    token = credential()
    assert sign_in(google, token).status_code == 200
    assert sign_in(google, token).json()["detail"]["code"] == "google_refused"


def test_it_is_off_without_a_client_id(client):
    assert sign_in(client, credential()).json()["detail"]["code"] == "google_off"
    assert "googleClientId" not in client.get("/api/state").json()["config"]


def test_google_down_is_said_plainly(google, monkeypatch):
    def unreachable(token):
        raise jwt.PyJWKClientConnectionError("no network")

    monkeypatch.setattr(google_auth, "signing_key", unreachable)
    assert sign_in(google, credential()).json()["detail"]["code"] == "google_down"


def test_a_name_cannot_disguise_text(google):
    name = "Rama\u202eevil\x00 " + "x" * 80
    user = sign_in(google, credential(name=name)).json()["user"]
    assert "\u202e" not in user["name"] and "\x00" not in user["name"] and len(user["name"]) <= 60


def test_the_control_room_never_sees_google_names_or_addresses(google):
    token = sign_in(google, credential(), device="visitor-one").json()["token"]
    assert google.post("/api/sos", json={"kind": "Medical", "zone": "gate"}, headers=bearer(token)).status_code == 201
    seen = google.get("/api/state", headers=admin(google, "another-browser")).text
    assert "lakshmi@example.com" not in seen and "Lakshmi Devi" not in seen


def test_a_demo_account_is_deleted_after_two_days(google, monkeypatch):
    first = sign_in(google, credential()).json()["user"]
    later = clock.now_ms() + seed.GUEST_LIFE_MS + 3 * 3_600_000
    monkeypatch.setattr(clock, "now_ms", lambda: later)
    monkeypatch.setattr(seed, "seed_key", lambda: "a later slot")

    again = sign_in(google, credential()).json()["user"]
    assert again["id"] != first["id"]  # the old account and everything it made are gone


def test_with_demo_mode_off_google_still_signs_pilgrims_in(tmp_path):
    with TestClient(app_with_google(tmp_path, demo=False)) as client:
        assert sign_in(client, credential()).status_code == 200
