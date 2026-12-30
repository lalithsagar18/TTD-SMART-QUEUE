"""Missed passes, places left, and limits on what a caller can put in."""

from __future__ import annotations

from app import clock
from app.api import auth
from tests.conftest import PEOPLE, admin, booking_body, day, pilgrim, staff


def book(client, headers, **kwargs):
    return client.post("/api/bookings", json=booking_body(**kwargs), headers=headers)


def my_statuses(client, headers) -> list:
    return sorted(b["status"] for b in client.get("/api/state", headers=headers).json()["bookings"])


def test_a_missed_pass_gives_up_its_day(client, clock_at):
    clock_at(7, 0)
    headers = pilgrim(client, device="one-phone")
    missed = book(client, headers, offset=0, hour=10).json()["booking"]
    assert book(client, headers, offset=0, hour=16).json()["detail"]["code"] == "day_taken"

    clock_at(12, 29)  # the 10 o'clock gate stays open until 12:30
    assert my_statuses(client, headers) == ["booked"]
    clock_at(12, 31)
    assert my_statuses(client, headers) == ["expired"]
    control = admin(client, device="one-phone")
    for status, expected in (("expired", 1), ("booked", 0)):
        found = client.get(f"/api/admin/bookings?status={status}&q={missed['code']}", headers=control).json()
        assert found["total"] == expected

    assert book(client, headers, offset=0, hour=16).status_code == 201
    assert my_statuses(client, headers) == ["booked", "cancelled"]


def test_places_left_go_down_as_they_are_taken(client):
    headers = pilgrim(client)
    address = f"/api/slots?date={day()}&type=ssd"
    before = client.get(address, headers=headers).json()["left"]
    assert book(client, headers, people=PEOPLE * 3).status_code == 201
    after = client.get(address, headers=headers).json()["left"]
    assert after["10"] == before["10"] - 3 and after["12"] == before["12"]
    assert client.get(address, headers=staff(client)).status_code == 403


def test_a_typed_code_cannot_be_reported_as_an_offline_check(client):
    made = book(client, pilgrim(client)).json()["booking"]
    report = {"code": made["code"], "confirmed": True, "offlineAt": clock.now_ms()}
    assert client.post("/api/gate/verify", json=report, headers=staff(client)).status_code == 400


def test_only_listed_words_reach_the_control_room(client):
    headers = pilgrim(client)
    assert client.post("/api/feedback", json={"rating": 5, "tags": ["Ring this number"]}, headers=headers).status_code == 422
    assert client.post("/api/feedback", json={"rating": 5, "tags": ["Toilets"]}, headers=headers).status_code < 300
    control = admin(client)
    alert = client.get("/api/state", headers=control).json()["alerts"][0]
    change = client.patch(f"/api/admin/alerts/{alert['id']}", json={"assignee": "Ring this number"}, headers=control)
    assert change.status_code == 400


def test_one_caller_cannot_use_up_a_numbers_codes(client, clock_at, monkeypatch):
    ask = lambda: client.post("/api/auth/otp", json={"mobile": "9123456789"}).status_code
    for n in range(10):
        clock_at(n * 11 // 60, n * 11 % 60)  # spread out, so only the daily limit can stop it
        assert ask() == 200
    clock_at(3, 0)
    assert ask() == 429
    monkeypatch.setattr(auth, "client_ip", lambda request: "203.0.113.9")  # the number's owner, elsewhere
    assert ask() == 200


def test_a_missed_pass_reported_late_from_an_offline_gate(client, clock_at):
    clock_at(9, 30)
    headers = pilgrim(client)
    book(client, headers, offset=0, hour=10)
    qr = client.get("/api/state", headers=headers).json()["bookings"][0]["qr"]
    clock_at(11, 0)
    admitted_at = clock.now_ms()  # a gate with no network lets them in
    clock_at(13, 0)
    assert book(client, headers, offset=0, hour=16).status_code == 201

    gate = staff(client)
    report = lambda when: client.post("/api/gate/verify", json={"code": qr, "offlineAt": when}, headers=gate).json()
    assert report(admitted_at)["ok"] is True
    assert report(admitted_at)["ok"] is True  # sent again because the answer was lost
    assert report(admitted_at + 60_000)["ok"] is False  # a second offline gate
    codes = [a.get("code") for a in client.get("/api/state", headers=admin(client)).json()["alerts"]]
    assert codes.count("gate_conflict") == 1


def test_typed_words_are_not_shown_to_other_visitors(client):
    gate = staff(client)
    client.post("/api/gate/verify", json={"code": "visit scam.example now"}, headers=gate)
    forged = "TTDSQ2:SCAM.EXAMPLE:20260101:10:1:1:AAAA"
    client.post("/api/gate/verify", json={"code": forged}, headers=gate)
    assert client.post("/api/gate/verify", json={"code": forged, "offlineAt": clock.now_ms()}, headers=gate).status_code == 400
    shown = client.get("/api/state", headers=gate).json()["scans"]
    assert [s["code"] for s in shown[:2]] == ["NOT A CODE", "NOT A CODE"]


def test_another_visitor_does_not_read_a_relation(client):
    mine = pilgrim(client, "9000000011", device="my-phone")
    member = {"name": "Anika", "relation": "see scam.example", "zone": "temple"}
    assert client.post("/api/family", json=member, headers=mine).status_code < 300
    member_id = client.get("/api/state", headers=mine).json()["family"][0]["id"]
    assert client.post(f"/api/family/{member_id}/missing", json={"missing": True}, headers=mine).status_code < 300
    titles = [a["title"] for a in client.get("/api/state", headers=admin(client, device="other")).json()["alerts"]]
    assert not any("scam" in title for title in titles)
