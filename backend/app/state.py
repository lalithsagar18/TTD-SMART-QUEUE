"""What each kind of user is allowed to see, in the shape the screens use."""

from __future__ import annotations

import datetime as dt

from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from . import clock
from .config import Config
from .models import (
    Account,
    Alert,
    Announcement,
    AuditEntry,
    Booking,
    BookingPerson,
    FamilyMember,
    Feedback,
    QueueSettings,
    Scan,
    StaffDuty,
)
from .rules import COMPARTMENTS
from .security import qr_value
from .seed import DEMO_ADMIN, DEMO_STAFF

SAMPLE_OWNER = "sample"
INSIDE_MS = 6 * 3_600_000  # nobody is scanned on the way out, so a pilgrim counts as inside for six hours


def shown_status(booking: Booking, today: dt.date) -> str:
    """A pass from a past day is finished: completed if it was used, expired if not."""
    if booking.date < today:
        if booking.status == "checkedIn":
            return "completed"
        if booking.status == "booked":
            return "expired"
    return booking.status


def user_json(account: Account) -> dict:
    return {"role": account.role, "name": account.name, "id": account.mobile or account.login_id}


def booking_json(booking: Booking, secret: str, today: dt.date | None = None) -> dict:
    data = {
        "id": booking.id,
        "code": booking.code,
        "owner": booking.account.mobile if booking.account else SAMPLE_OWNER,
        "type": booking.type,
        "date": booking.date.isoformat(),
        "hour": booking.hour,
        "people": [{"name": p.name, "age": p.age, "gender": p.gender} for p in booking.people],
        "amount": booking.amount,
        "status": shown_status(booking, today or clock.today()),
        "createdAt": booking.created_at,
        "compartment": booking.compartment,
        "qr": qr_value(secret, booking.code),
    }
    if booking.journey_start:
        data["journeyStart"] = booking.journey_start
        data["journeySpeed"] = booking.journey_speed
    return data


def alert_json(alert: Alert) -> dict:
    data = {
        "id": alert.id,
        "level": alert.level,
        "title": alert.title,
        "zone": alert.zone,
        "createdAt": alert.created_at,
        "status": alert.status,
        "source": alert.source,
    }
    if alert.assignee:
        data["assignee"] = alert.assignee
    return data


def _people_in(db: Session, *conditions) -> int:
    query = select(func.count(BookingPerson.id)).join(Booking, BookingPerson.booking_id == Booking.id)
    return db.scalar(query.where(*conditions)) or 0


def real_counts(db: Session) -> dict:
    """Pilgrims actually counted from bookings and gate scans. No made-up numbers here."""
    today = clock.today()
    now = clock.now_ms()
    inside = (
        select(Booking.compartment, func.count(BookingPerson.id))
        .join(BookingPerson, BookingPerson.booking_id == Booking.id)
        .where(Booking.status == "checkedIn", or_(Booking.journey_start >= now - INSIDE_MS, Booking.journey_speed > 1))
        .group_by(Booking.compartment)
    )
    compartments = [0] * COMPARTMENTS
    for number, people in db.execute(inside):
        compartments[number - 1] = people
    at_gate = (Booking.journey_speed == 1, Booking.journey_start.is_not(None))
    return {
        "compartments": compartments,
        "admittedToday": _people_in(db, *at_gate, Booking.journey_start >= clock.start_of_day_ms(today)),
        "admittedLastHour": _people_in(db, *at_gate, Booking.journey_start >= now - 3_600_000),
        "completedToday": _people_in(db, Booking.status == "completed", Booking.date == today),
    }


def settings_json(db: Session) -> dict:
    row = db.get(QueueSettings, 1)
    return {
        "gatesOpen": row.gates_open,
        "throughput": row.throughput,
        "arrivals": row.arrivals,
        "festival": row.festival,
        "shares": row.shares,
        "demoCrowd": row.demo_crowd,
        "real": real_counts(db),
    }


def config_json(config: Config) -> dict:
    data = {"demoMode": config.demo_mode}
    if config.demo_mode:
        data["demoStaff"] = DEMO_STAFF
        data["demoAdmin"] = DEMO_ADMIN
    return data


def snapshot(db: Session, config: Config, account: Account | None) -> dict:
    today = clock.today()
    secret = config.secret_key
    role = account.role if account else None
    announcements = db.scalars(select(Announcement).order_by(Announcement.created_at.desc()).limit(30))
    data: dict = {
        "serverTime": clock.now_ms(),
        "config": config_json(config),
        "me": user_json(account) if account else None,
        "settings": settings_json(db),
        "announcements": [{"id": a.id, "text": a.text, "createdAt": a.created_at} for a in announcements],
        "bookings": [],
        "alerts": [],
        "scans": [],
        "family": [],
        "staff": [],
        "feedback": [],
        "audit": [],
    }

    def passes(query) -> list[dict]:
        return [booking_json(b, secret, today) for b in db.scalars(query)]

    def scans() -> list[dict]:
        rows = db.scalars(select(Scan).order_by(Scan.at.desc()).limit(60))
        return [{"id": s.id, "code": s.code, "at": s.at, "ok": s.ok, "note": s.note, "gate": s.gate} for s in rows]

    newest = (Booking.created_at.desc(), Booking.date.desc())

    if role == "pilgrim":
        data["bookings"] = passes(select(Booking).where(Booking.account_id == account.id).order_by(*newest))
        members = db.scalars(
            select(FamilyMember).where(FamilyMember.account_id == account.id).order_by(FamilyMember.created_at)
        )
        data["family"] = [
            {"id": m.id, "owner": account.mobile, "name": m.name, "relation": m.relation, "zone": m.zone, "missing": m.missing}
            for m in members
        ]
    elif role == "staff":
        data["scans"] = scans()
        if config.demo_mode:  # lets a demo scan a pass without typing it; real staff see only what they scan
            due = select(Booking).where(Booking.date == today, Booking.status == "booked").order_by(*newest).limit(8)
            data["bookings"] = passes(due)
    elif role == "admin":
        data["bookings"] = passes(select(Booking).order_by(*newest).limit(1000))
        data["scans"] = scans()
        data["alerts"] = [alert_json(a) for a in db.scalars(select(Alert).order_by(Alert.created_at.desc()).limit(60))]
        duties = db.scalars(select(StaffDuty).order_by(StaffDuty.position))
        data["staff"] = [{"id": s.id, "name": s.name, "duty": s.duty, "zone": s.zone, "onDuty": s.on_duty} for s in duties]
        replies = db.scalars(select(Feedback).order_by(Feedback.created_at.desc()).limit(100))
        data["feedback"] = [
            {"id": f.id, "owner": "", "rating": f.rating, "tags": f.tags, "comment": f.comment, "createdAt": f.created_at}
            for f in replies
        ]
        changes = db.scalars(select(AuditEntry).order_by(AuditEntry.id.desc()).limit(40))
        data["audit"] = [{"id": str(c.id), "at": c.at, "actor": c.actor, "action": c.action, "detail": c.detail} for c in changes]
    return data
