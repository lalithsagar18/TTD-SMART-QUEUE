"""Demo privacy, the family link, limits and the other fixes from the review."""

from __future__ import annotations

import dataclasses
import json
from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient
from sqlalchemy import select

from app import manage, sms
from app.models import Account, Alert, Announcement, AuditEntry, FamilyMember
from app.server import create_app
from tests.conftest import PASSWORD, admin, bearer, booking_body, make_config, pilgrim, staff


def state(client, headers=None) -> dict:
    return client.get("/api/state", headers=headers or {}).json()


def demo(client, role: str, device: str) -> dict:
    reply = client.post("/api/auth/demo", json={"role": role, "device": device})
    assert reply.status_code == 200, reply.text
    return bearer(reply.json()["token"])


def test_each_demo_browser_gets_its_own_pilgrim(client):
    first, second = demo(client, "pilgrim", "browser-a"), demo(client, "pilgrim", "browser-b")
    mine, theirs = state(client, first), state(client, second)
    assert mine["me"]["id"] != theirs["me"]["id"]
    assert len(mine["bookings"]) == 1 and len(mine["family"]) == 3
    assert mine["bookings"][0]["id"] != theirs["bookings"][0]["id"]
    # asking again from the same browser finds the same pilgrim
    assert state(client, demo(client, "pilgrim", "browser-a"))["me"]["id"] == mine["me"]["id"]


def test_what_one_visitor_types_stays_with_them(client):
    visitor = pilgrim(client, "9876500001", "Vaidehi", device="browser-a")
    client.post("/api/bookings", json=booking_body(people=[{"name": "Padmavathi", "age": 61, "gender": "F"}]), headers=visitor)
    client.post("/api/feedback", json={"rating": 2, "comment": "my own words"}, headers=visitor)
    own_room = demo(client, "admin", "browser-a")
    client.post("/api/admin/announcements", json={"text": "call me on 98765"}, headers=own_room)
    client.post("/api/admin/alerts", json={"level": "info", "title": "private note", "zone": "gate"}, headers=own_room)
    client.post("/api/admin/announcements", json={"preset": "water"}, headers=own_room)

    stranger_room = demo(client, "admin", "browser-b")
    seen = state(client, stranger_room)
    text = json.dumps(seen, ensure_ascii=False)
    for private in ("9876500001", "Vaidehi", "Padmavathi", "my own words", "call me on", "private note"):
        assert private not in text, private
    assert seen["announcements"][0]["preset"] == "water"  # ready-made messages reach everyone
    visitor_booking = next(b for b in seen["bookings"] if b["people"][0]["name"] == "P•••")
    assert visitor_booking["code"] == "TTD-••••••" and "qr" not in visitor_booking
    refused = client.post(f"/api/bookings/{visitor_booking['id']}/cancel", headers=stranger_room)
    assert refused.status_code == 403

    mine = json.dumps(state(client, own_room), ensure_ascii=False)
    for private in ("Padmavathi", "my own words", "call me on", "private note"):
        assert private in mine, private
    assert "9876500001" not in mine  # not even the visitor's own control room needs the number
    assert state(client, visitor)["me"]["mobile"] == "9876500001"


def test_the_control_room_search_does_not_reveal_other_visitors(client):
    visitor = pilgrim(client, "9876500001", "Vaidehi", device="browser-a")
    booking = client.post("/api/bookings", json=booking_body(), headers=visitor).json()["booking"]

    def find(headers, q: str) -> dict:
        return client.get("/api/admin/bookings", params={"q": q}, headers=headers).json()

    stranger, own = demo(client, "admin", "browser-b"), demo(client, "admin", "browser-a")
    assert find(stranger, booking["code"])["total"] == 0 and find(stranger, "Sita")["total"] == 0
    assert find(own, booking["code"])["bookings"][0]["code"] == booking["code"]
    assert find(own, "")["total"] > 40 and len(find(own, "")["bookings"]) == 50
    assert client.get("/api/admin/bookings", headers=visitor).status_code == 403


def test_demo_records_follow_the_clock_and_old_guests_are_deleted(client, clock_at):
    clock_at(9, 30)
    visitor = demo(client, "pilgrim", "browser-a")
    mine = state(client, visitor)["bookings"][0]
    assert mine["hour"] == 10 and state(client, demo(client, "staff", "browser-a"))["bookings"]

    clock_at(15, 30)  # a later slot: there are new passes to check, and the guest gets a current one
    gate = demo(client, "staff", "browser-a")
    due = state(client, gate)["bookings"]
    assert due and all(b["hour"] == 16 for b in due)
    again = demo(client, "pilgrim", "browser-a")
    assert [b["hour"] for b in state(client, again)["bookings"] if b["status"] == "booked"] == [16]

    with client.app.state.sessions() as db:
        guests = select(Account).where(Account.login_id.like("G-%"))
        assert len(db.scalars(guests).all()) == 1
    clock_at(9, 30, days=3)
    demo(client, "admin", "browser-b")
    with client.app.state.sessions() as db:
        assert db.scalars(guests).all() == []
        assert db.scalars(select(FamilyMember).join(Account).where(Account.login_id.like("G-%"))).all() == []


def test_what_a_visitor_typed_is_deleted_after_two_days(client, clock_at):
    clock_at(9, 30)
    visitor, room = demo(client, "pilgrim", "browser-a"), demo(client, "admin", "browser-a")
    assert client.post("/api/sos", json={"kind": "Medical", "zone": "gate"}, headers=visitor).status_code == 201
    client.post("/api/admin/announcements", json={"text": "call me on 98765"}, headers=room)

    def typed() -> int:
        with client.app.state.sessions() as db:
            return sum(len(db.scalars(select(table).where(table.device.is_not(None))).all()) for table in (Alert, Announcement, AuditEntry))

    assert typed() >= 3
    clock_at(9, 30, days=3)
    demo(client, "admin", "browser-b")
    assert typed() == 0


def test_a_relative_can_say_where_they_are_and_ask_for_help(client):
    owner = pilgrim(client, "9111111111", "Lakshmi")
    client.post("/api/family", json={"name": "Anika", "relation": "Daughter"}, headers=owner)
    member = state(client, owner)["family"][0]
    link = member["link"]

    assert client.get(f"/api/checkin/{link}").json() == {"name": "Anika", "family": "Lakshmi", "zone": "gate", "missing": False}
    broken = link[:-1] + ("0" if link[-1] != "0" else "1")
    for wrong in (broken, f"{member['id']}.", "é.é", f"deadbeefdeadbeef.{link.split('.')[1]}"):
        assert client.get(f"/api/checkin/{wrong}").status_code == 404
        assert client.post(f"/api/checkin/{wrong}", json={"zone": "temple"}).status_code == 404

    moved = client.post(f"/api/checkin/{link}", json={"zone": "laddu"}).json()
    assert moved["zone"] == "laddu" and moved["seenAt"]
    for _ in range(2):
        assert client.post(f"/api/checkin/{link}", json={"help": True}).json()["missing"] is True
    seen = state(client, owner)["family"][0]
    assert seen["zone"] == "laddu" and seen["missing"] is True and seen["seenAt"]
    alerts = state(client, admin(client))["alerts"]
    assert sum(a.get("code") == "lost_family" for a in alerts) == 1

    assert client.post(f"/api/family/{member['id']}/zone", json={"zone": "gate"}, headers=owner).status_code == 200
    assert state(client, owner)["family"][0]["zone"] == "gate"
    client.delete(f"/api/family/{member['id']}", headers=owner)
    assert client.get(f"/api/checkin/{link}").status_code == 404  # removing someone ends their link


def test_the_family_limit_holds_when_requests_arrive_together(client):
    owner = pilgrim(client)

    def add(n: int) -> int:
        return client.post("/api/family", json={"name": f"Person {n}"}, headers=owner).status_code

    with ThreadPoolExecutor(10) as pool:
        codes = list(pool.map(add, range(20)))
    assert codes.count(201) == 10 and codes.count(409) == 10
    assert len(state(client, owner)["family"]) == 10


def test_a_stranger_cannot_lock_the_control_room_out(tmp_path):
    config = dataclasses.replace(make_config(tmp_path, demo=False), proxy_hops=1)
    with TestClient(create_app(config)) as client:

        def sign_in(address: str, password: str) -> int:
            body = {"loginId": "CTRL-001", "password": password}
            return client.post("/api/auth/staff", json=body, headers={"x-forwarded-for": address}).status_code

        assert [sign_in("9.9.9.9", "guess") for _ in range(10)] == [401] * 8 + [429] * 2
        assert sign_in("1.1.1.1", PASSWORD) == 200
        # guessing from many places is still slowed down
        codes = [sign_in(f"10.0.{n}.1", "guess") for n in range(40)]
        assert 429 in codes and sign_in("2.2.2.2", PASSWORD) == 429


def test_state_says_nothing_new_until_something_changes(client, clock_at):
    clock_at(10, 15)
    control = admin(client)
    first = client.get("/api/state", headers=control)
    tag = first.headers["etag"]
    same = client.get("/api/state", headers={**control, "If-None-Match": f"W/{tag}"})
    assert same.status_code == 304 and not same.content
    # another person never gets "nothing new" for someone else's tag
    assert client.get("/api/state", headers={**pilgrim(client), "If-None-Match": tag}).status_code == 200
    client.patch("/api/admin/settings", json={"gatesOpen": 5}, headers=control)
    changed = client.get("/api/state", headers={**control, "If-None-Match": tag})
    assert changed.status_code == 200 and changed.json()["settings"]["gatesOpen"] == 5


def test_characters_that_break_or_disguise_text_are_refused(client):
    owner = pilgrim(client)
    assert client.get("/api/checkin/%00").status_code == 400
    assert client.get("/api/admin/bookings?q=%00").status_code == 400
    for name in ("Si\x00ta", "Si‮ta", "Si\x07ta"):
        assert client.post("/api/family", json={"name": name}, headers=owner).status_code == 422, repr(name)
    assert client.post("/api/family", json={"name": "సీత राधा"}, headers=owner).status_code == 201


def test_demo_sign_ins_end_when_demo_mode_is_turned_off(tmp_path):
    with TestClient(create_app(make_config(tmp_path, demo=True))) as client:
        headers = demo(client, "admin", "browser-a")
    with TestClient(create_app(make_config(tmp_path, demo=False))) as client:
        assert client.get("/api/state", headers=headers).status_code == 401


def test_real_mode_sends_the_code_by_sms(tmp_path, monkeypatch):
    sent = []

    class Reply:
        status = 201

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def read(self):
            return b"{}"

    def urlopen(request, timeout):
        sent.append((request.full_url, request.data.decode(), request.headers["Authorization"]))
        return Reply()

    monkeypatch.setattr(sms.urllib.request, "urlopen", urlopen)
    config = dataclasses.replace(
        make_config(tmp_path, demo=False), sms_account="AC123", sms_token="test-token", sms_sender="+10000000000"
    )
    with TestClient(create_app(config)) as client:
        reply = client.post("/api/auth/otp", json={"mobile": "9000000009"})
        assert reply.status_code == 200 and reply.json() == {"sent": True}
    url, body, auth = sent[0]
    assert url.endswith("/Accounts/AC123/Messages.json") and "To=%2B919000000009" in body and auth.startswith("Basic ")


def test_a_new_password_ends_old_sign_ins(tmp_path, monkeypatch):
    config = make_config(tmp_path, demo=False)
    with TestClient(create_app(config)) as client:
        headers = admin(client)
        monkeypatch.setattr(manage, "load_config", lambda: config)
        monkeypatch.setattr(manage.getpass, "getpass", lambda _: "a-brand-new-password")
        monkeypatch.setattr("sys.argv", ["manage", "CTRL-001", "admin", "Control room"])
        manage.main()
        assert client.get("/api/state", headers=headers).status_code == 401


def test_the_demo_can_only_be_reset_once_a_minute(client):
    control = demo(client, "admin", "browser-a")
    visitor = demo(client, "pilgrim", "browser-a")
    assert client.post("/api/admin/reset", headers=control).status_code == 200
    assert client.post("/api/admin/reset", headers=control).status_code == 429
    # whoever pressed reset still has a pass of their own
    assert state(client, visitor)["bookings"]


def test_gate_guessing_is_limited(client, monkeypatch):
    gate = staff(client)
    limiter = client.app.state.limiter
    real = limiter.hit

    def tight(db, key, limit, window):
        return real(db, key, 3 if key.startswith("gate:") else limit, window)

    monkeypatch.setattr(limiter, "hit", tight)
    codes = [client.post("/api/gate/verify", json={"code": "TTD-AAAAAA"}, headers=gate).status_code for _ in range(5)]
    assert codes == [200, 200, 200, 429, 429]


def test_a_repeated_sos_raises_one_alert(client):
    headers = pilgrim(client)
    for _ in range(3):
        assert client.post("/api/sos", json={"kind": "Medical", "zone": "gate"}, headers=headers).status_code == 201
    calls = [a for a in state(client, admin(client))["alerts"] if a["source"] == "pilgrim" and a.get("code") == "sos_medical"]
    assert len(calls) == 1


def test_the_api_pages_are_off_unless_asked_for(client):
    assert client.get("/api/docs").status_code == 404
    assert client.get("/api/openapi.json").status_code == 404
