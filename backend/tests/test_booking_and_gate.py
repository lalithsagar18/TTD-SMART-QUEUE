"""Booking limits, ownership, and one admission per pass."""

from __future__ import annotations

import base64
from concurrent.futures import ThreadPoolExecutor

from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import encode_dss_signature
from sqlalchemy import select

from app import clock, rules
from app.errors import ApiError
from app.models import Account, Booking, QueueSettings, Scan, SlotUsage
from tests.conftest import PEOPLE, admin, booking_body, day, pilgrim, staff


def book(client, headers, **kwargs):
    return client.post("/api/bookings", json=booking_body(**kwargs), headers=headers)


def error_code(reply) -> str:
    return reply.json()["detail"]["code"]


def test_booking_gives_a_signed_pass_and_charges_nothing(client):
    headers = pilgrim(client)
    booking = book(client, headers, kind="special", people=PEOPLE * 2).json()["booking"]
    assert booking["code"].startswith("TTD-") and booking["amount"] == 600 and booking["status"] == "booked"
    assert booking["qr"].startswith(f"TTDSQ2:{booking['code']}:{day().replace('-', '')}:10:2:{booking['compartment']}:")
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


def pass_for(client, headers, hour: int = 10) -> dict:
    """A pass for one of today's slots, moved there directly so the slot can be any time."""
    made = book(client, headers).json()["booking"]
    with client.app.state.sessions() as db:
        row = db.get(Booking, made["id"])
        row.date, row.hour = clock.today(), hour
        db.commit()
    return next(b for b in client.get("/api/state", headers=headers).json()["bookings"] if b["id"] == made["id"])


def check(client, headers, code: str, **more) -> dict:
    reply = client.post("/api/gate/verify", json={"code": code, **more}, headers=headers)
    assert reply.status_code == 200, reply.text
    return reply.json()


def test_a_pass_admits_once(client, clock_at):
    clock_at(10, 15)
    headers = pilgrim(client)
    booking = pass_for(client, headers)
    gate = staff(client)

    def admitted() -> int:  # the demo's sample records already have some people inside
        return client.get("/api/state").json()["settings"]["real"]["admittedToday"]

    before = admitted()
    first = check(client, gate, booking["qr"], gate="Gate 2")
    assert first["ok"] is True and first["reason"] == "admit" and first["booking"]["status"] == "checkedIn"
    assert "qr" not in first["booking"]  # the gate has no use for the pass itself
    second = check(client, gate, booking["qr"].lower())
    assert second["ok"] is False and second["reason"] == "used" and "already" in second["note"]
    scans = client.get("/api/state", headers=gate).json()["scans"]
    assert [s["ok"] for s in scans] == [False, True]
    assert admitted() == before + 1
    # once used, it cannot be cancelled and its place handed out again
    assert client.post(f"/api/bookings/{booking['id']}/cancel", headers=headers).status_code == 409


def test_a_pass_works_only_at_its_own_time(client, clock_at):
    clock_at(9, 0)
    headers = pilgrim(client)
    booking = pass_for(client, headers, hour=14)  # gate opens at 1:00 PM and closes at 4:30 PM
    for hour, minute, reason in [(9, 0, "early"), (12, 59, "early"), (16, 31, "late"), (23, 0, "late")]:
        clock_at(hour, minute)
        reply = check(client, staff(client), booking["qr"])
        assert (reply["ok"], reply["reason"]) == (False, reason), (hour, minute, reply)
    assert reply["params"]["hour"] == 14
    clock_at(13, 0)
    assert check(client, staff(client), booking["qr"])["reason"] == "admit"


def test_the_last_slot_of_the_day_stays_open_past_midnight(client, clock_at):
    clock_at(21, 30)
    headers = pilgrim(client)
    booking = pass_for(client, headers, hour=22)
    clock_at(0, 20, days=1)
    assert check(client, staff(client), booking["qr"])["reason"] == "admit"


def test_a_typed_code_needs_the_photo_id_checked(client, clock_at):
    clock_at(10, 15)
    booking = pass_for(client, pilgrim(client, device="visitor-one"))
    gate = staff(client, device="visitor-one")
    # in the demo, someone else's browser does not get to read the name
    assert check(client, staff(client), booking["code"])["params"]["name"] == "S•••"
    first = check(client, gate, booking["code"].lower())
    assert first["ok"] is False and first["reason"] == "check_id" and first["params"]["name"] == "Sita"
    assert first["booking"]["status"] == "booked"
    assert client.get("/api/state", headers=gate).json()["scans"] == []  # nothing happened yet
    second = check(client, gate, booking["code"], confirmed=True)
    assert second["ok"] is True and "Typed code" in second["note"]


def test_forged_old_unknown_and_cancelled_passes_are_refused(client, clock_at):
    clock_at(10, 15)
    headers = pilgrim(client)
    gate = staff(client)
    tomorrow = book(client, headers).json()["booking"]
    assert check(client, gate, tomorrow["qr"])["reason"] == "early"

    booking = pass_for(client, pilgrim(client, "9222222222"))
    body, signature = booking["qr"].rsplit(":", 1)
    swapped = "A" if signature[0] != "A" else "B"
    for code, reason in [
        (f"{body}:{swapped}{signature[1:]}", "forged"),
        (f"{body.replace(':10:1:', ':12:1:')}:{signature}", "forged"),  # the time was altered
        (f"{body}:{'A' * 103}", "forged"),
        (f"TTDSQ|{booking['code']}|AAAAAAAAAAAAAAAA", "old_code"),
        ("TTDSQ2:only:two", "unreadable"),
        ("TTD-NOSUCH", "unknown"),
    ]:
        reply = check(client, gate, code)
        assert (reply["ok"], reply["reason"], reply["booking"]) == (False, reason, None), code

    client.post(f"/api/bookings/{tomorrow['id']}/cancel", headers=headers)
    assert check(client, gate, tomorrow["qr"])["reason"] == "cancelled"


def test_the_gate_key_checks_signatures_and_holds_no_names(client, clock_at):
    clock_at(10, 15)
    booking = pass_for(client, pilgrim(client, "9222222222", "Meenakshi"))
    gate = staff(client)
    before = client.get("/api/gate/key", headers=gate).json()
    assert booking["code"] not in before["used"]

    body, signature = booking["qr"].rsplit(":", 1)
    raw = base64.b32decode(signature + "=" * (-len(signature) % 8))
    public = serialization.load_der_public_key(base64.b64decode(before["publicKey"]))
    der = encode_dss_signature(int.from_bytes(raw[:32], "big"), int.from_bytes(raw[32:], "big"))
    public.verify(der, body.encode(), ec.ECDSA(hashes.SHA256()))  # raises if it does not match

    check(client, gate, booking["qr"])
    after = client.get("/api/gate/key", headers=gate)
    assert booking["code"] in after.json()["used"]
    assert "Meenakshi" not in after.text and "9222222222" not in after.text
    assert client.get("/api/gate/key", headers=pilgrim(client)).status_code == 403


def test_offline_checks_are_recorded_and_a_double_entry_is_flagged(client, clock_at):
    clock_at(10, 15)
    booking = pass_for(client, pilgrim(client))
    gate = staff(client)
    offline_at = clock.now_ms()
    clock_at(11, 0)
    reported = check(client, gate, booking["qr"], offlineAt=offline_at)
    assert reported["ok"] is True and "offline" in reported["note"]
    assert reported["booking"]["journeyStart"] == offline_at
    again = check(client, gate, booking["qr"], offlineAt=offline_at)  # the first answer was lost
    assert again["ok"] is True
    with client.app.state.sessions() as db:
        assert len(db.scalars(select(Scan).where(Scan.code == booking["code"])).all()) == 1

    # a second phone let the same pass in while it had no network
    second = check(client, gate, booking["qr"], offlineAt=offline_at + 60_000)
    assert second["ok"] is False and second["reason"] == "conflict"
    alerts = client.get("/api/state", headers=admin(client)).json()["alerts"]
    assert any(a.get("code") == "gate_conflict" and a.get("subject") == booking["code"] for a in alerts)

    for bad in (offline_at - 30 * 3_600_000, offline_at + 3 * 3_600_000):
        reply = client.post("/api/gate/verify", json={"code": booking["qr"], "offlineAt": bad}, headers=gate)
        assert reply.status_code == 400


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
    booking = book(client, pilgrim(client, device="visitor-one")).json()["booking"]
    control = admin(client, device="visitor-one")
    assert client.post(f"/api/bookings/{booking['id']}/cancel", headers=control).status_code == 200
    audit = client.get("/api/state", headers=control).json()["audit"]
    assert audit[0]["action"] == "Cancelled a booking" and audit[0]["detail"] == booking["code"]
