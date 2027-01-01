"""Real codes by SMS through Twilio Verify, with Twilio stood in for."""

from __future__ import annotations

import dataclasses
import io
import json
import urllib.error
import urllib.parse

import pytest
from fastapi.testclient import TestClient

from app import sms
from app.server import create_app
from conftest import make_config

PHONE, OTHER = "9812345678", "9812345679"


class Twilio:
    """Answers in Twilio's place, and remembers what it was asked."""

    code = "424242"

    def __init__(self) -> None:
        self.asked: list[tuple[str, dict]] = []
        self.urls: list[str] = []
        self.services: list[dict] = []  # the account's Verify services
        self.refusal: tuple[int, int, str] | None = None  # HTTP status, Twilio's error number, its words
        self.down = False

    def urlopen(self, request, timeout):
        action = request.full_url.split("?")[0].rsplit("/", 1)[1]
        fields = dict(urllib.parse.parse_qsl((request.data or b"").decode()))
        self.asked.append((action, fields))
        self.urls.append(request.full_url)
        if self.down:
            raise urllib.error.URLError("no network")
        if self.refusal:
            status, number, words = self.refusal
            body = io.BytesIO(json.dumps({"code": number, "message": words, "status": status}).encode())
            raise urllib.error.HTTPError(request.full_url, status, words, {}, body)
        if action == "Services":
            if request.data is None:
                return io.BytesIO(json.dumps({"services": self.services}).encode())
            made = {"sid": "VAmade", "friendly_name": fields["FriendlyName"], "date_created": "2027-01-01T00:00:00Z"}
            self.services.append(made)
            return io.BytesIO(json.dumps(made).encode())
        right = action == "VerificationCheck" and fields["Code"] == self.code
        return io.BytesIO(json.dumps({"status": "approved" if right else "pending"}).encode())


@pytest.fixture
def twilio(monkeypatch):
    fake = Twilio()
    monkeypatch.setattr(sms.urllib.request, "urlopen", fake.urlopen)
    monkeypatch.setattr(sms, "_own_service", {})  # nothing remembered from another test
    return fake


def texting(tmp_path, **changes):
    config = make_config(tmp_path, demo=True)
    settings = {"sms_account": "AC123", "sms_token": "test-token", "sms_verify_service": "VA123", **changes}
    return dataclasses.replace(config, **settings)


def ask(client, mobile=PHONE):
    return client.post("/api/auth/otp", json={"mobile": mobile})


def check(client, code, **more):
    return client.post("/api/auth/verify", json={"mobile": PHONE, "code": code, **more})


def why(reply) -> str:
    return reply.json()["detail"]["code"]


def test_a_real_number_gets_its_code_by_sms_and_signs_in(tmp_path, twilio):
    with TestClient(create_app(texting(tmp_path))) as client:
        assert ask(client).json() == {"sent": True}  # nothing to read on the screen
        assert twilio.asked == [("Verifications", {"To": f"+91{PHONE}", "Channel": "sms"})]

        assert why(check(client, "108108")) == "wrong_otp"  # the demo code no longer opens a real number
        assert check(client, Twilio.code).json() == {"needsName": True}
        done = check(client, Twilio.code, name="Gopal")
        assert done.status_code == 200 and done.json()["user"]["mobile"] == PHONE

        # Twilio is asked only until the code passes: the second step is checked here
        assert [action for action, _ in twilio.asked] == ["Verifications", "VerificationCheck", "VerificationCheck"]
        assert check(client, Twilio.code).status_code == 401  # and the code is spent


def test_with_no_service_named_the_app_makes_its_own_once(tmp_path, twilio):
    with TestClient(create_app(texting(tmp_path, sms_verify_service=""))) as client:
        assert client.get("/api/state").json()["config"]["sms"] is True
        assert ask(client).status_code == 200
        assert check(client, Twilio.code).json() == {"needsName": True}
        assert ask(client, OTHER).status_code == 200
    # looked for, made once, then remembered
    asked = ["Services", "Services", "Verifications", "VerificationCheck", "Verifications"]
    assert [action for action, _ in twilio.asked] == asked
    assert twilio.asked[1] == ("Services", {"FriendlyName": "TTD Smart Queue", "CodeLength": "6"})
    assert twilio.urls[-1].endswith("/Services/VAmade/Verifications")


def test_the_service_made_before_is_found_again(tmp_path, twilio):
    twilio.services = [
        {"sid": "VAother", "friendly_name": "Something else", "date_created": "2026-01-01T00:00:00Z"},
        {"sid": "VAsecond", "friendly_name": "TTD Smart Queue", "date_created": "2027-01-02T00:00:00Z"},
        {"sid": "VAfirst", "friendly_name": "TTD Smart Queue", "date_created": "2027-01-01T00:00:00Z"},
    ]
    with TestClient(create_app(texting(tmp_path, sms_verify_service=""))) as client:
        assert ask(client).status_code == 200
    assert [action for action, _ in twilio.asked] == ["Services", "Verifications"]  # nothing new made
    assert twilio.urls[-1].endswith("/Services/VAfirst/Verifications")


def test_a_wrong_token_leaves_a_demo_with_its_code_on_screen(tmp_path, twilio):
    twilio.refusal = (401, 20003, "Authenticate")
    with TestClient(create_app(texting(tmp_path, sms_verify_service="", sms_daily_max=1))) as client:
        assert ask(client).json() == {"sent": True, "demoCode": "108108"}
        assert check(client, "108108").json() == {"needsName": True}
        twilio.refusal = None  # the token is put right
        assert ask(client).json() == {"sent": True}  # texted: the failure was neither remembered nor counted


def test_a_wrong_token_is_an_error_outside_the_demo(tmp_path, twilio):
    twilio.refusal = (401, 20003, "Authenticate")
    with TestClient(create_app(texting(tmp_path, demo_mode=False))) as client:
        reply = ask(client)
        assert reply.status_code == 503 and why(reply) == "sms_failed" and "108108" not in reply.text


def test_a_sender_of_our_own_without_a_service_does_not_use_verify(tmp_path):
    assert not texting(tmp_path, sms_verify_service="", sms_sender="+10000000000").texting


def test_the_sample_number_is_never_texted(tmp_path, twilio):
    with TestClient(create_app(texting(tmp_path))) as client:
        assert client.get("/api/state").json()["config"]["sms"] is True  # the privacy page reads this
        assert ask(client, "9000000001").json() == {"sent": True, "demoCode": "108108"}
    assert twilio.asked == []


def test_a_number_a_trial_account_cannot_text_is_told_so(tmp_path, twilio):
    twilio.refusal = (403, 21608, "The number is unverified. Trial accounts cannot send messages to it.")
    with TestClient(create_app(texting(tmp_path, sms_daily_max=1))) as client:
        reply = ask(client)
        assert reply.status_code == 403 and why(reply) == "sms_unverified" and "108108" not in reply.text
        assert why(check(client, "108108")) == "otp_expired"  # no code was made

        twilio.refusal = None
        assert ask(client, OTHER).status_code == 200  # the failed try did not use up the day's one text
        full = ask(client, "9812345670")
        assert full.status_code == 429 and why(full) == "sms_limit"
    assert len(twilio.asked) == 2


@pytest.mark.parametrize("status, number, code", [(429, 60203, "too_many"), (500, 20500, "sms_failed")])
def test_other_refusals_are_explained(tmp_path, twilio, status, number, code):
    twilio.refusal = (status, number, "refused")
    with TestClient(create_app(texting(tmp_path))) as client:
        assert why(ask(client)) == code


def test_twilio_being_unreachable_or_having_forgotten_the_code(tmp_path, twilio):
    with TestClient(create_app(texting(tmp_path))) as client:
        twilio.down = True
        assert why(ask(client)) == "sms_failed"
        twilio.down = False
        assert ask(client).status_code == 200

        twilio.down = True
        assert why(check(client, Twilio.code)) == "sms_check"
        twilio.down = False
        twilio.refusal = (404, 20404, "not found")  # used, run out, or tried too often
        assert why(check(client, Twilio.code)) == "otp_expired"
