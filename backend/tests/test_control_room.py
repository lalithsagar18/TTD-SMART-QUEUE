"""Control room changes, what each role may see, live updates and the database itself."""

from __future__ import annotations

from alembic.autogenerate import compare_metadata
from alembic.migration import MigrationContext
from fastapi.testclient import TestClient

from app.db import Base, make_engine
from app.server import create_app
from tests.conftest import admin, bearer, make_config, pilgrim, staff


def state(client, headers=None) -> dict:
    return client.get("/api/state", headers=headers or {}).json()


def test_settings_are_checked_saved_and_written_down(client):
    control = admin(client)
    assert client.patch("/api/admin/settings", json={"gatesOpen": 9}, headers=control).status_code == 422
    uneven = {"shares": {"ssd": 50, "special": 30, "divya": 18, "priority": 12}}
    assert client.patch("/api/admin/settings", json=uneven, headers=control).status_code == 422
    assert client.patch("/api/admin/settings", json={"gatesOpen": 5, "festival": True}, headers=control).status_code == 200
    after = state(client, control)
    assert after["settings"]["gatesOpen"] == 5 and after["settings"]["festival"] is True
    assert after["audit"][0]["actor"] == "CTRL-001" and "gates open: 3 to 5" in after["audit"][0]["detail"]


def test_announcements_reach_everyone_and_alerts_only_the_control_room(client):
    control, devotee = admin(client), pilgrim(client)
    client.post("/api/admin/announcements", json={"text": "Water at every gate"}, headers=control)
    client.post("/api/sos", json={"kind": "Medical", "zone": "gate"}, headers=devotee)
    assert state(client)["announcements"][0]["text"] == "Water at every gate"
    assert state(client, devotee)["alerts"] == [] and state(client)["alerts"] == []
    top = state(client, control)["alerts"][0]
    assert top["title"] == "Medical: help requested by Sita" and top["source"] == "pilgrim"

    client.patch(f"/api/admin/alerts/{top['id']}", json={"assignee": "Ravi", "status": "handling"}, headers=control)
    assert state(client, control)["alerts"][0]["assignee"] == "Ravi"
    client.patch(f"/api/admin/alerts/{top['id']}", json={"assignee": None, "status": "open"}, headers=control)
    assert "assignee" not in state(client, control)["alerts"][0]


def test_each_role_sees_only_its_own_records(client):
    anonymous = state(client)
    assert anonymous["me"] is None and anonymous["bookings"] == [] and anonymous["family"] == []
    devotee = pilgrim(client)
    client.post("/api/family", json={"name": "Anika", "relation": "Daughter"}, headers=devotee)
    mine = state(client, devotee)
    assert [m["name"] for m in mine["family"]] == ["Anika"]
    assert mine["alerts"] == [] and mine["feedback"] == [] and mine["audit"] == []
    control = state(client, admin(client))
    assert control["family"] == [] and len(control["bookings"]) > 40 and control["staff"]
    gate = state(client, staff(client))
    assert gate["alerts"] == [] and gate["feedback"] == [] and gate["audit"] == []


def test_missing_family_member_raises_one_alert_and_stays_private(client):
    devotee, stranger = pilgrim(client, "9111111111"), pilgrim(client, "9222222222")
    client.post("/api/family", json={"name": "Anika", "relation": "Daughter"}, headers=devotee)
    member = state(client, devotee)["family"][0]["id"]
    assert client.post(f"/api/family/{member}/missing", json={"missing": True}, headers=stranger).status_code == 404
    assert client.delete(f"/api/family/{member}", headers=stranger).status_code == 404
    for _ in range(2):
        client.post(f"/api/family/{member}/missing", json={"missing": True}, headers=devotee)
    titles = [a["title"] for a in state(client, admin(client))["alerts"]]
    assert titles.count("Missing family member: Anika (Daughter)") == 1


def test_alert_floods_are_limited(client):
    devotee = pilgrim(client)
    zones = ["gate", "security", "complex", "lines", "mahadwaram", "temple", "laddu", "medical", "tonsure", "busstand"]
    codes = [client.post("/api/sos", json={"kind": "Safety", "zone": zone}, headers=devotee).status_code for zone in zones]
    assert codes == [201] * 8 + [429] * 2


def test_demo_journey_and_reset(client):
    devotee = bearer(client.post("/api/auth/demo", json={"role": "pilgrim"}).json()["token"])
    booking = state(client, devotee)["bookings"][0]
    path = f"/api/demo/bookings/{booking['id']}/journey"
    assert client.post(path, json={"action": "start"}, headers=devotee).status_code == 200
    moving = state(client, devotee)["bookings"][0]
    assert moving["status"] == "checkedIn" and moving["journeySpeed"] == 90
    assert client.post(path, json={"action": "reset"}, headers=devotee).status_code == 200
    assert state(client, devotee)["bookings"][0]["status"] == "booked"

    control = admin(client)
    client.patch("/api/admin/settings", json={"gatesOpen": 6}, headers=control)
    assert client.post("/api/admin/reset", headers=control).status_code == 200
    after = state(client, control)
    assert after["settings"]["gatesOpen"] == 3 and after["audit"][0]["action"] == "Reset the demo data"
    assert state(client, devotee)["bookings"][0]["code"] == "TTD-7QK4MD"  # still signed in


def test_live_updates_say_only_that_something_changed(client):
    token = client.post("/api/auth/demo", json={"role": "admin"}).json()["token"]
    with client.websocket_connect("/api/live") as socket:
        socket.send_json({"token": token})
        assert socket.receive_json() == {"type": "ready"}
        client.post("/api/admin/announcements", json={"text": "hello"}, headers=bearer(token))
        assert socket.receive_json() == {"type": "changed"}


def test_oversized_requests_are_refused(client):
    reply = client.post("/api/auth/otp", json={"mobile": "9" * 70_000})
    assert reply.status_code == 413
    # the same without saying how long it is
    pieces = (b"9" * 10_000 for _ in range(10))
    assert client.post("/api/auth/otp", content=pieces, headers={"content-type": "application/json"}).status_code == 413


def test_restarting_keeps_the_data(tmp_path):
    config = make_config(tmp_path, demo=True)
    with TestClient(create_app(config)) as first:
        first.post("/api/admin/announcements", json={"text": "kept"}, headers=admin(first))
    with TestClient(create_app(config)) as second:
        assert state(second)["announcements"][0]["text"] == "kept"


def test_the_migrations_match_the_tables(client):
    engine = make_engine(client.app.state.config.database_url)
    with engine.connect() as connection:
        differences = compare_metadata(MigrationContext.configure(connection), Base.metadata)
    engine.dispose()
    assert differences == []


def test_the_website_is_served_without_leaving_its_folder(tmp_path):
    dist = tmp_path / "no-website"
    (dist / "assets").mkdir(parents=True)
    (dist / "index.html").write_text("<p>home</p>", encoding="utf-8")
    (tmp_path / "private.txt").write_text("secret", encoding="utf-8")
    with TestClient(create_app(make_config(tmp_path, demo=True))) as client:
        page = client.get("/admin/twin")
        assert page.text == "<p>home</p>" and "default-src 'self'" in page.headers["content-security-policy"]
        for sneaky in ("/../private.txt", "/%2e%2e/private.txt", "/..%2fprivate.txt", "/assets/..%2f..%2fprivate.txt"):
            assert "secret" not in client.get(sneaky).text
        assert client.get("/api/nothing").status_code == 404
