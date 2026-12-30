"""Missed passes, places left, and limits on what a caller can put in."""

from __future__ import annotations

from app import clock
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


def test_codes_for_one_number_are_capped_for_the_day(client, clock_at):
    for n in range(30):
        clock_at(n * 11 // 60, n * 11 % 60)  # spread out, so only the daily limit can stop it
        assert client.post("/api/auth/otp", json={"mobile": "9123456789"}).status_code == 200
    clock_at(6, 0)
    assert client.post("/api/auth/otp", json={"mobile": "9123456789"}).status_code == 429
