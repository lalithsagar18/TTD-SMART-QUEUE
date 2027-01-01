"""What each kind of user is allowed to see, in the shape the screens use."""

from __future__ import annotations

import datetime as dt
from dataclasses import dataclass

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session

from . import clock, rules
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
    LoginSession,
    QueueSettings,
    Scan,
    StaffDuty,
)
from .rules import COMPARTMENTS
from .security import family_key, qr_value
from .seed import DEMO_ADMIN, DEMO_NAMES, DEMO_STAFF

SAMPLE_OWNER = "sample"
INSIDE_MS = 6 * 3_600_000  # nobody is scanned on the way out, so a pilgrim counts as inside for six hours
ADMIN_BOOKINGS = 200  # the control room's list; older ones are found by searching
HIDDEN_CODE = "TTD-••••••"


def short_name(name: str) -> str:
    return name if name in DEMO_NAMES else f"{name[:1]}•••"


@dataclass(frozen=True)
class Viewer:
    """Who is looking at other people's records.

    In the demo anyone can open the control room, so what one visitor types is kept from the others:
    their names are shortened, their codes hidden and their messages shown only in their own browser.
    """

    demo: bool = False
    device: str | None = None
    accounts: frozenset = frozenset()  # the accounts this browser has signed in to

    def wrote(self, device: str | None) -> bool:
        """Whether free text saved from `device` may be shown. Sample records have no device."""
        return not self.demo or device is None or device == self.device

    def stranger(self, account_id: str | None) -> bool:
        """Whether a record belongs to another visitor of the demo."""
        return self.demo and account_id is not None and account_id not in self.accounts


def viewer_for(db: Session, config: Config, account: Account | None, device: str | None) -> Viewer:
    if not config.demo_mode:
        return Viewer()
    accounts = set(db.scalars(select(LoginSession.account_id).where(LoginSession.device == device))) if device else set()
    if account:
        accounts.add(account.id)  # one's own records are never hidden
    return Viewer(True, device, frozenset(accounts))


def shown_status(booking: Booking, today: dt.date) -> str:
    """A pass from a past day is finished if it was used. One never used has expired as soon as the gate
    stops letting its time in, so a missed pass is not shown as still to come."""
    if booking.status == "checkedIn" and booking.date < today:
        return "completed"
    if booking.status == "booked" and rules.admission_window(booking.date, booking.hour)[1] <= clock.now_ist():
        return "expired"
    return booking.status


def shown_as(status: str):
    """The bookings that `shown_status` would call `status`, as a database condition."""
    today = clock.today()
    # the last start time whose gate has already closed
    gone = clock.now_ist() - (dt.timedelta(hours=rules.SLOT_LENGTH_HOURS) + rules.GATE_LATE)
    missed = or_(Booking.date < gone.date(), and_(Booking.date == gone.date(), Booking.hour <= gone.hour))
    if status == "booked":
        return and_(Booking.status == "booked", ~missed)
    if status == "expired":
        return and_(Booking.status == "booked", missed)
    if status == "checkedIn":
        return and_(Booking.status == "checkedIn", Booking.date >= today)
    if status == "completed":
        return or_(Booking.status == "completed", and_(Booking.status == "checkedIn", Booking.date < today))
    return Booking.status == status


def user_json(account: Account) -> dict:
    # pilgrims are known by an id that says nothing about them, so a number never travels with a pass
    data = {
        "role": account.role,
        "name": account.name,
        "id": account.id if account.role == "pilgrim" else account.login_id,
    }
    if account.mobile:
        data["mobile"] = account.mobile  # only ever sent to its owner
    if account.google_sub:
        data["google"] = True
        data["email"] = account.email  # only ever sent to its owner
    return data


def booking_json(
    booking: Booking,
    secret: str,
    today: dt.date | None = None,
    *,
    with_qr: bool = True,
    viewer: Viewer = Viewer(),
) -> dict:
    stranger = viewer.stranger(booking.account_id)
    data = {
        "id": booking.id,
        "code": HIDDEN_CODE if stranger else booking.code,
        "owner": booking.account_id or SAMPLE_OWNER,
        "type": booking.type,
        "date": booking.date.isoformat(),
        "hour": booking.hour,
        "people": [
            {"name": short_name(p.name) if stranger else p.name, "age": p.age, "gender": p.gender} for p in booking.people
        ],
        "amount": booking.amount,
        "status": shown_status(booking, today or clock.today()),
        "createdAt": booking.created_at,
        "compartment": booking.compartment,
    }
    if with_qr and not stranger:  # the QR is the pass itself, so only those who must show or test it get it
        data["qr"] = qr_value(secret, booking.code, booking.date, booking.hour, len(booking.people), booking.compartment)
    if booking.journey_start:
        data["journeyStart"] = booking.journey_start
        data["journeySpeed"] = booking.journey_speed
    return data


def alert_json(alert: Alert, viewer: Viewer = Viewer()) -> dict:
    title, subject = alert.title, alert.subject
    if subject and not viewer.wrote(alert.device):
        title, subject = title.replace(subject, short_name(subject)), short_name(subject)
        if alert.code == "missing":  # the relation after the name is the visitor's own words too
            title = title.split(" (")[0]
    data = {
        "id": alert.id,
        "level": alert.level,
        "title": title,
        "zone": alert.zone,
        "createdAt": alert.created_at,
        "status": alert.status,
        "source": alert.source,
    }
    if alert.code:
        data["code"] = alert.code
    if subject:
        data["subject"] = subject
    if alert.assignee:
        data["assignee"] = alert.assignee
    return data


def announcement_json(a: Announcement) -> dict:
    data = {"id": a.id, "text": a.text, "createdAt": a.created_at}
    if a.preset:
        data["preset"] = a.preset
    if a.text_te:
        data["te"] = a.text_te
    if a.text_hi:
        data["hi"] = a.text_hi
    return data


def scan_json(scan: Scan, viewer: Viewer = Viewer()) -> dict:
    note, params = scan.note, dict(scan.params or {})
    name = params.get("name")
    if name and viewer.demo:
        params["name"] = short_name(name)
        note = note.replace(name, params["name"])
    return {
        "id": scan.id,
        "code": scan.code,
        "at": scan.at,
        "ok": scan.ok,
        "note": note,
        "gate": scan.gate,
        "reason": scan.reason,
        "params": params,
    }


def family_json(member: FamilyMember, secret: str) -> dict:
    data = {
        "id": member.id,
        "owner": member.account_id,
        "name": member.name,
        "relation": member.relation,
        "zone": member.zone,
        "missing": member.missing,
        "link": family_key(secret, member.id),
    }
    if member.seen_at:
        data["seenAt"] = member.seen_at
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
    if config.google_client_id:
        data["googleClientId"] = config.google_client_id
    if config.texting:  # sign-in codes go by SMS, and the privacy page says so
        data["sms"] = True
    if config.demo_mode:
        data["demoStaff"] = DEMO_STAFF
        data["demoAdmin"] = DEMO_ADMIN
    return data


def snapshot(db: Session, config: Config, account: Account | None, device: str | None = None) -> dict:
    today = clock.today()
    secret = config.secret_key
    role = account.role if account else None
    viewer = viewer_for(db, config, account, device)
    announcements = db.scalars(select(Announcement).order_by(Announcement.created_at.desc()).limit(60))
    data: dict = {
        "serverTime": clock.now_ms(),
        "config": config_json(config),
        "me": user_json(account) if account else None,
        "settings": settings_json(db),
        "announcements": [announcement_json(a) for a in announcements if a.preset or viewer.wrote(a.device)][:30],
        "bookings": [],
        "alerts": [],
        "scans": [],
        "family": [],
        "staff": [],
        "feedback": [],
        "audit": [],
    }

    def passes(query, **how) -> list[dict]:
        return [booking_json(b, secret, today, viewer=viewer, **how) for b in db.scalars(query)]

    def scans() -> list[dict]:
        rows = db.scalars(select(Scan).order_by(Scan.at.desc()).limit(60))
        return [scan_json(s, viewer) for s in rows]

    newest = (Booking.created_at.desc(), Booking.date.desc())

    if role == "pilgrim":
        data["bookings"] = passes(select(Booking).where(Booking.account_id == account.id).order_by(*newest))
        members = db.scalars(
            select(FamilyMember).where(FamilyMember.account_id == account.id).order_by(FamilyMember.created_at)
        )
        data["family"] = [family_json(m, secret) for m in members]
    elif role == "staff":
        data["scans"] = scans()
        if config.demo_mode:  # lets a demo scan a pass without printing it; real staff see only what they scan
            open_now = select(Booking).where(Booking.date == today, Booking.status == "booked")
            slot = rules.due_slot(clock.now_ist())
            if slot is not None:
                open_now = open_now.where(Booking.hour == slot)
            mine = passes(open_now.where(Booking.account_id.in_(viewer.accounts)).order_by(*newest).limit(3))
            samples = passes(open_now.where(Booking.account_id.is_(None)).order_by(*newest).limit(5))
            data["bookings"] = mine + samples
    elif role == "admin":
        query = select(Booking).order_by(*newest).limit(ADMIN_BOOKINGS)
        data["bookings"] = passes(query, with_qr=False)
        data["bookingsTotal"] = db.scalar(select(func.count()).select_from(Booking))
        data["scans"] = scans()
        alerts = db.scalars(select(Alert).order_by(Alert.created_at.desc()).limit(120))
        # another visitor's own wording is left out; alerts the system words are shown with names shortened
        data["alerts"] = [alert_json(a, viewer) for a in alerts if a.code or viewer.wrote(a.device)][:60]
        duties = db.scalars(select(StaffDuty).order_by(StaffDuty.position))
        data["staff"] = [{"id": s.id, "name": s.name, "duty": s.duty, "zone": s.zone, "onDuty": s.on_duty} for s in duties]
        replies = db.scalars(select(Feedback).order_by(Feedback.created_at.desc()).limit(100))
        data["feedback"] = [
            {
                "id": f.id,
                "owner": "",
                "rating": f.rating,
                "tags": f.tags,
                "comment": "" if viewer.stranger(f.account_id) else f.comment,
                "createdAt": f.created_at,
            }
            for f in replies
        ]
        changes = db.scalars(select(AuditEntry).order_by(AuditEntry.id.desc()).limit(120))
        data["audit"] = [
            {"id": str(c.id), "at": c.at, "actor": c.actor, "action": c.action, "detail": c.detail}
            for c in changes
            if viewer.wrote(c.device)
        ][:40]
    return data
