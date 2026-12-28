"""Booking limits, ownership, and one admission per pass."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from sqlalchemy import select

from app import clock, rules
from app.errors import ApiError
from app.models import Account, Booking, QueueSettings, SlotUsage
from tests.conftest import PEOPLE, admin, booking_body, day, pilgrim, staff


def book(client, headers, **kwargs):
    return client.post("/api/bookings", json=booking_body(**kwargs), headers=headers)


def error_code(reply) -> str:
    return reply.json()["detail"]["code"]


def test_booking_gives_a_signed_pass_and_charges_nothing(client):
    headers = pilgrim(client)
    booking = book(client, headers, kind="special", people=PEOPLE * 2).json()["booking"]
    assert booking["code"].startswith("TTD-") and booking["amount"] == 600 and booking["status"] == "booked"
    assert booking["qr"].startswith(f"TTDSQ|{booking['code']}|")
    assert [b["id"] for b in client.get("/api/state", headers=headers).json()["bookings"]] == [booking["id"]]


def test_one_pass_per_day(client):
    headers = pilgrim(client)
    assert book(client, headers, hour=10).status_code == 201
    second = book(client, headers, hour=14)
    assert second.status_code == 409 and error_code(second) == "day_taken"
    assert book(client, headers, offset=2).status_code == 201


def test_dates_times_and_party_size_are_checked(client):
    headers = pilgrim(client)
    assert error_code(book(client, headers, offset=-1)) == "past_slot"
    assert error_code(book(client, headers, offset=35)) == "date_range"
    assert error_code(book(client, headers, hour=11)) == "invalid"
    assert book(client, headers, people=PEOPLE * 7).status_code == 422
    assert book(client, headers, people=[{"name": "  ", "age": 4, "gender": "F"}]).status_code == 422
    assert book(client, headers, people=[{"name": "A", "age": 200, "gender": "F"}]).status_code == 422
    assert book(client, headers, offset=34).status_code == 201


def set_capacity(client, throughput: int) -> None:
    """With a 1% share, throughput 50 means one place per slot."""
    with client.app.state.sessions() as db:
        row = db.get(QueueSettings, 1)
        row.throughput, row.shares = throughput, {"ssd": 1, "special": 0, "divya": 0, "priority": 0}
        db.commit()


def test_a_full_slot_refuses_and_cancelling_frees_it(client):
    set_capacity(client, 50)
    first, second = pilgrim(client, "9111111111"), pilgrim(client, "9222222222")
    booking = book(client, first).json()["booking"]
    full = book(client, second)
    assert full.status_code == 409 and error_code(full) == "slot_full"
    assert client.post(f"/api/bookings/{booking['id']}/cancel", headers=first).status_code == 200
    assert book(client, second).status_code == 201


def test_the_last_place_goes_to_only_one_of_many_at_once(client):
    set_capacity(client, 50)
    sessions = client.app.state.sessions
    with sessions() as db:
        accounts = [Account(role="pilgrim", mobile=f"93333333{n:02d}", name="x") for n in range(8)]
        db.add_all(accounts)
        db.commit()
        ids = [a.id for a in accounts]
    target = clock.today().fromisoformat(day(3))

    def attempt(account_id: str) -> str:
        with sessions() as db:
            try:
                rules.create_booking(db, db.get(Account, account_id), "ssd", target, 10, PEOPLE)
                return "booked"
            except ApiError as error:
                return error.code

    with ThreadPoolExecutor(8) as pool:
        results = list(pool.map(attempt, ids))
    assert results.count("booked") == 1 and results.count("slot_full") == 7
    with sessions() as db:
        assert db.get(SlotUsage, (target, 10, "ssd")).booked == 1


def test_one_person_cannot_race_past_the_daily_limit(client):
    sessions = client.app.state.sessions
    with sessions() as db:
        account = Account(role="pilgrim", mobile="9444444444", name="x")
        db.add(account)
        db.commit()
        account_id = account.id
    target = clock.today().fromisoformat(day(3))

    def attempt(hour: int) -> str:
        with sessions() as db:
            try:
                rules.create_booking(db, db.get(Account, account_id), "ssd", target, hour, PEOPLE)
                return "booked"
            except ApiError as error:
                return error.code

    with ThreadPoolExecutor(6) as pool:
        results = list(pool.map(attempt, [8, 10, 12, 14, 16, 18]))
    assert results.count("booked") == 1
    with sessions() as db:
        assert len(db.scalars(select(Booking).where(Booking.account_id == account_id)).all()) == 1
        # places reserved by the losing requests were given back
        assert sum(u.booked for u in db.scalars(select(SlotUsage).where(SlotUsage.date == target))) == 1


def test_a_pilgrim_cannot_see_or_cancel_another_pilgrims_pass(client):
    owner, other = pilgrim(client, "9111111111"), pilgrim(client, "9222222222")
    booking = book(client, owner).json()["booking"]
    assert client.get("/api/state", headers=other).json()["bookings"] == []
    assert client.post(f"/api/bookings/{booking['id']}/cancel", headers=other).status_code == 404
    journey = client.post(f"/api/demo/bookings/{booking['id']}/journey", json={"action": "start"}, headers=other)
    assert journey.status_code == 404


def today_pass(client, headers) -> dict:
    """A pass for today, written directly, since today's slots may all have passed."""
    booking = book(client, headers).json()["booking"]
    with client.app.state.sessions() as db:
        db.get(Booking, booking["id"]).date = clock.today()
        db.commit()
    return booking


def test_a_pass_admits_once(client):
    headers = pilgrim(client)
    booking = today_pass(client, headers)
    gate = staff(client)

    def admitted() -> int:  # the demo's sample records already have some people inside
        return client.get("/api/state").json()["settings"]["real"]["admittedToday"]

    before = admitted()
    first = client.post("/api/gate/verify", json={"code": booking["qr"], "gate": "Gate 2"}, headers=gate).json()
    assert first["ok"] is True and first["booking"]["status"] == "checkedIn"
    second = client.post("/api/gate/verify", json={"code": booking["code"].lower()}, headers=gate).json()
    assert second["ok"] is False and "already" in second["note"]
    scans = client.get("/api/state", headers=gate).json()["scans"]
    assert [s["ok"] for s in scans] == [False, True]
    assert admitted() == before + 1
    # once used, it cannot be cancelled and its place handed out again
    assert client.post(f"/api/bookings/{booking['id']}/cancel", headers=headers).status_code == 409


def test_forged_wrong_day_unknown_and_cancelled_passes_are_refused(client):
    headers = pilgrim(client)
    gate = staff(client)

    def scan(code: str) -> dict:
        return client.post("/api/gate/verify", json={"code": code}, headers=gate).json()

    tomorrow = book(client, headers).json()["booking"]
    assert "not today" in scan(tomorrow["code"])["note"]

    booking = today_pass(client, pilgrim(client, "9222222222"))
    forged = scan(f"TTDSQ|{booking['code']}|AAAAAAAAAAAAAAAA")
    assert forged["ok"] is False and "not issued" in forged["note"] and forged["booking"] is None
    assert scan("TTDSQ|only-two")["ok"] is False
    assert scan("TTD-NOSUCH")["ok"] is False

    client.post(f"/api/bookings/{tomorrow['id']}/cancel", headers=headers)
    assert "cancelled" in scan(tomorrow["code"])["note"]


def test_cancelling_a_sample_record_frees_no_places(client):
    control = admin(client)
    with client.app.state.sessions() as db:
        sample = db.scalars(select(Booking).where(Booking.account_id.is_(None), Booking.status == "booked", Booking.date > clock.today())).first()
        slot = (sample.date, sample.hour, sample.type)
        sample_id = sample.id
        db.merge(SlotUsage(date=slot[0], hour=slot[1], type=slot[2], booked=20))  # places taken by real pilgrims
        db.commit()
    assert client.post(f"/api/bookings/{sample_id}/cancel", headers=control).status_code == 200
    with client.app.state.sessions() as db:
        assert db.get(SlotUsage, slot).booked == 20


def test_admin_can_cancel_and_it_is_written_down(client):
    booking = book(client, pilgrim(client)).json()["booking"]
    control = admin(client)
    assert client.post(f"/api/bookings/{booking['id']}/cancel", headers=control).status_code == 200
    audit = client.get("/api/state", headers=control).json()["audit"]
    assert audit[0]["action"] == "Cancelled a booking" and audit[0]["detail"] == booking["code"]
