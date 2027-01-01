"""Starting data. Demo mode fills every screen with made-up records; otherwise only the basics.

The demo's records are refreshed when the darshan slot changes, so there are always passes due now.
"""

from __future__ import annotations

import datetime as dt
import secrets

from sqlalchemy import delete, or_, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import clock, rules
from .config import Config
from .messages import PRESETS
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
    OtpCode,
    QueueSettings,
    Scan,
    SlotUsage,
    StaffDuty,
)
from .rules import PRICES, SLOT_HOURS, has_pass_on, new_code, release_slot
from .security import hash_password

DEMO_PILGRIM = {"id": "9000000001", "name": "Lakshmi"}
DEMO_STAFF = {"id": "SEVA-104", "name": "Ravi"}
DEMO_ADMIN = {"id": "CTRL-001", "name": "Control room"}
DEFAULT_SHARES = {"ssd": 40, "special": 30, "divya": 18, "priority": 12}
NORMAL_SETTINGS = {"gates_open": 3, "throughput": 4000, "arrivals": 3700, "festival": False}

FAMILY = [("Venkatesh", "Husband", "complex"), ("Anika", "Daughter", "complex"), ("Sarojamma", "Grandmother", "annaprasadam")]
# the made-up names the demo itself uses, which never need hiding
DEMO_NAMES = frozenset({DEMO_PILGRIM["name"], *(name for name, _, _ in FAMILY)})
TEAM = [
    ("Ravi", "Gate verification", "gate", True),
    ("Padma", "Compartment care", "complex", True),
    ("Suresh", "Water and food", "gate", True),
    ("Dr. Meena", "Medical", "medical", True),
    ("Imran", "Queue lines", "lines", True),
    ("Gowri", "Help desk", "busstand", True),
    ("Harish", "Security", "security", True),
    ("Kavitha", "Laddu counters", "laddu", False),
]
NAMES = ["Srinivas", "Anjali", "Murali", "Kavya", "Narayana", "Divya", "Prasad", "Sravani",
         "Gopal", "Meenakshi", "Ramesh", "Swathi", "Karthik", "Lalitha", "Venu", "Bhavani"]  # fmt: skip

MINUTE = 60_000
HOUR = 60 * MINUTE
GUEST_LIFE_MS = 48 * HOUR  # demo accounts and everything they made are deleted after this


def _account(db: Session, login_id: str, name: str, role: str, password: str) -> None:
    if not db.scalar(select(Account.id).where(Account.login_id == login_id)):
        db.add(Account(role=role, login_id=login_id, name=name, password_hash=hash_password(password)))


def ensure_base(db: Session, config: Config) -> None:
    """Settings row and accounts. Safe to run on every start."""
    if db.get(QueueSettings, 1) is None:
        db.add(QueueSettings(id=1, shares=dict(DEFAULT_SHARES), demo_crowd=config.demo_mode))
    if config.demo_mode:
        # demo sign-in is a button, so these passwords are random and never used
        _account(db, DEMO_STAFF["id"], DEMO_STAFF["name"], "staff", config.initial_staff_password or secrets.token_urlsafe(24))
        _account(db, DEMO_ADMIN["id"], DEMO_ADMIN["name"], "admin", config.initial_admin_password or secrets.token_urlsafe(24))
    else:
        if config.initial_admin_password:
            _account(db, DEMO_ADMIN["id"], DEMO_ADMIN["name"], "admin", config.initial_admin_password)
        if config.initial_staff_password:
            _account(db, DEMO_STAFF["id"], DEMO_STAFF["name"], "staff", config.initial_staff_password)
    db.commit()
    if config.demo_mode:
        refresh_demo(db, config)


def demo_pilgrim(db: Session) -> Account:
    account = db.scalar(select(Account).where(Account.mobile == DEMO_PILGRIM["id"]))
    if account is None:
        account = Account(role="pilgrim", mobile=DEMO_PILGRIM["id"], name=DEMO_PILGRIM["name"])
        db.add(account)
        db.flush()
    return account


def _add_family(db: Session, account: Account) -> None:
    if not db.scalar(select(FamilyMember.id).where(FamilyMember.account_id == account.id).limit(1)):
        db.add_all(FamilyMember(account_id=account.id, name=n, relation=r, zone=z) for n, r, z in FAMILY)


def guest_pilgrim(db: Session, device: str) -> Account:
    """A demo pilgrim of this browser's own, so visitors never see or change each other's."""
    login_id = f"G-{device}"
    account = db.scalar(select(Account).where(Account.login_id == login_id))
    if account is None:
        account = Account(role="pilgrim", login_id=login_id, name=DEMO_PILGRIM["name"])
        db.add(account)
        try:
            db.flush()
        except IntegrityError:  # the same browser asked twice at once
            db.rollback()
            return db.scalar(select(Account).where(Account.login_id == login_id))
    _add_family(db, account)
    return account


def _people(rows: list[tuple[str, int, str]]) -> list[BookingPerson]:
    return [BookingPerson(position=i, name=n, age=a, gender=g) for i, (n, a, g) in enumerate(rows)]


def _slot_now() -> int | None:
    now = clock.now_ist()
    return rules.due_slot(now) or next((h for h in SLOT_HOURS if h > now.hour), None)


def ensure_demo_pass(db: Session, account: Account | None = None) -> None:
    """A demo pilgrim always has a darshan the gate can check, however long ago they first signed in."""
    account = account or demo_pilgrim(db)
    today, now = clock.today(), clock.now_ist()
    coming = db.scalars(
        select(Booking).where(
            Booking.account_id == account.id, Booking.date >= today, Booking.status.in_(("booked", "checkedIn"))
        )
    ).all()
    for booking in coming:
        if booking.status == "checkedIn" or rules.admission_window(booking.date, booking.hour)[1] > now:
            return
        booking.status = "cancelled"  # a demo pass whose time has gone by makes way for a new one
        release_slot(db, booking)
    db.flush()

    slot = _slot_now()
    day = today if slot is not None else today + dt.timedelta(days=1)
    slot = slot if slot is not None else 6
    while has_pass_on(db, account.id, day):
        day += dt.timedelta(days=1)

    code = "TTD-7QK4MD"
    if account.mobile != DEMO_PILGRIM["id"] or db.scalar(select(Booking.id).where(Booking.code == code)):
        code = new_code(db)
    db.add(
        Booking(
            code=code,
            account_id=account.id,
            type="ssd",
            date=day,
            hour=slot,
            amount=0,
            status="booked",
            compartment=14,
            created_at=clock.now_ms() - 3 * 24 * HOUR,
            people=_people([("Lakshmi", 46, "F"), ("Venkatesh", 49, "M"), ("Anika", 12, "F")]),
        )
    )
    usage = db.get(SlotUsage, (day, slot, "ssd"))
    if usage:
        usage.booked += 3
    else:
        db.add(SlotUsage(date=day, hour=slot, type="ssd", booked=3))


def _sample_bookings(db: Session) -> None:
    today = clock.today()
    kinds = list(PRICES)
    for i in range(48):
        kind = kinds[(i * 5) % 4]
        if i % 11 == 3:
            status = "cancelled"
        elif i % 7 < 2:
            status = "completed"
        elif i % 7 == 2 and i % 2:
            status = "checkedIn"
        else:
            status = "booked"
        people = [(NAMES[(i + k * 5) % 16], 20 + ((i * 7 + k * 11) % 55), "M" if k % 2 else "F") for k in range(1 + i % 4)]
        db.add(
            Booking(
                code=f"TTD-S{str(1000 + i * 37)[-4:]}{'ABCDEFGH'[i % 8]}",
                type=kind,
                date=today + dt.timedelta(days=(i % 7) - 2),
                hour=SLOT_HOURS[(i * 3) % len(SLOT_HOURS)],
                amount=PRICES[kind] * len(people),
                status=status,
                compartment=1 + (i * 13) % 32,
                created_at=0,
                journey_start=clock.now_ms() - 40 * MINUTE if status == "checkedIn" else None,
                people=_people(people),
            )
        )
    # passes the gate can check right now
    slot = _slot_now() or SLOT_HOURS[0]
    for i in range(6):
        people = [(NAMES[(i * 3 + k) % 16], 24 + (i * 7 + k * 9) % 48, "M" if k % 2 else "F") for k in range(1 + i % 3)]
        db.add(
            Booking(
                code=new_code(db),
                type=kinds[i % 4],
                date=today,
                hour=slot,
                amount=PRICES[kinds[i % 4]] * len(people),
                status="booked",
                compartment=1 + (i * 5) % 32,
                created_at=clock.now_ms() - (i + 1) * 9 * MINUTE,
                people=_people(people),
            )
        )


def _sample_content(db: Session) -> None:
    now = clock.now_ms()
    db.add_all(
        [
            Alert(level="warning", title="Compartment 7 is close to full", code="compartment_full", subject="7", zone="complex", source="system", created_at=now - 6 * MINUTE),
            Alert(level="critical", title="Wheelchair needed for an elderly pilgrim", code="wheelchair", zone="lines", source="staff", created_at=now - 2 * MINUTE),
            Alert(level="info", title="Drinking water point needs a refill", code="water_refill", zone="gate", source="staff", created_at=now - 21 * MINUTE, status="handling", assignee="Suresh"),
            Announcement(text=PRESETS["water"], preset="water", created_at=now - 12 * MINUTE),
            Announcement(text=PRESETS["dress"], preset="dress", created_at=now - 58 * MINUTE),
            Feedback(rating=5, tags=["Short wait"], comment="Darshan was smooth and the volunteers were kind.", created_at=now - 26 * HOUR),
            Feedback(rating=3, tags=["Drinking water"], comment="Waiting was fine but the water point was crowded.", created_at=now - 50 * HOUR),
            Feedback(rating=4, tags=["Clean compartments"], comment="Compartments were clean.", created_at=now - 74 * HOUR),
        ]
    )


def seed_key() -> str:
    """Changes when the day or the slot at the gate changes."""
    return f"{clock.today().isoformat()}:{_slot_now()}"


def _purge_guests(db: Session) -> None:
    """Delete old demo accounts and everything they made, so nothing a visitor typed stays for long."""
    old = db.scalars(
        select(Account.id).where(
            Account.role == "pilgrim",
            Account.created_at < clock.now_ms() - GUEST_LIFE_MS,
            or_(Account.mobile.is_(None), Account.mobile != DEMO_PILGRIM["id"]),
        )
    ).all()
    for account_id in old:
        for booking in db.scalars(select(Booking).where(Booking.account_id == account_id)):
            if booking.status in ("booked", "checkedIn"):
                release_slot(db, booking)
            db.delete(booking)
        for table in (FamilyMember, Feedback, LoginSession):
            db.execute(delete(table).where(table.account_id == account_id))
        db.execute(delete(Account).where(Account.id == account_id))
    # help requests, messages and the log of them carry what a visitor typed, or their name: same two days
    cutoff = clock.now_ms() - GUEST_LIFE_MS
    for table, written in ((Alert, Alert.created_at), (Announcement, Announcement.created_at), (AuditEntry, AuditEntry.at)):
        db.execute(delete(table).where(table.device.is_not(None), written < cutoff))


def _clear_samples(db: Session) -> None:
    """Remove the made-up records, leaving what visitors are still using."""
    samples = select(Booking.id).where(Booking.account_id.is_(None))
    db.execute(delete(BookingPerson).where(BookingPerson.booking_id.in_(samples)))
    db.execute(delete(Booking).where(Booking.account_id.is_(None)))
    for table in (Alert, Announcement, AuditEntry):
        db.execute(delete(table).where(table.device.is_(None)))
    db.execute(delete(Feedback).where(Feedback.account_id.is_(None)))
    db.execute(delete(Scan).where(Scan.at < clock.now_ms() - 24 * HOUR))


def refresh_demo(db: Session, config: Config) -> None:
    """Bring the demo's records up to date. Cheap to call: it does nothing until the slot changes."""
    key = seed_key()
    before = db.scalar(select(QueueSettings.seeded_for).where(QueueSettings.id == 1))
    if before == key:
        return
    # claim the job first, so two sign-ins at once cannot both do it
    claimed = db.execute(
        update(QueueSettings)
        .where(QueueSettings.id == 1, or_(QueueSettings.seeded_for.is_(None), QueueSettings.seeded_for != key))
        .values(seeded_for=key, revision=QueueSettings.revision + 1)
    )
    if claimed.rowcount != 1:
        db.rollback()
        return
    _purge_guests(db)
    _clear_samples(db)
    if not (before or "").startswith(clock.today().isoformat()):  # a new day starts with normal settings
        db.execute(update(QueueSettings).where(QueueSettings.id == 1).values(**NORMAL_SETTINGS, shares=dict(DEFAULT_SHARES)))
    seed_demo(db)


def seed_demo(db: Session) -> None:
    account = demo_pilgrim(db)
    ensure_demo_pass(db, account)
    _add_family(db, account)
    _sample_bookings(db)
    _sample_content(db)
    if not db.scalar(select(StaffDuty.id).limit(1)):
        db.add_all(StaffDuty(name=n, duty=d, zone=z, on_duty=on, position=i) for i, (n, d, z, on) in enumerate(TEAM))
    db.commit()


def reset_demo(db: Session, config: Config, device: str | None = None) -> None:
    """Back to the starting data. Accounts and sign-ins are kept, so nobody is signed out."""
    revision = db.scalar(select(QueueSettings.revision).where(QueueSettings.id == 1)) or 0
    for table in (BookingPerson, Booking, SlotUsage, Alert, Announcement, Scan, FamilyMember, Feedback, StaffDuty, AuditEntry, OtpCode):
        db.execute(delete(table))
    db.execute(delete(QueueSettings))
    db.add(
        QueueSettings(id=1, shares=dict(DEFAULT_SHARES), demo_crowd=config.demo_mode, revision=revision + 1, seeded_for=seed_key())
    )
    db.commit()
    db.expire_all()
    seed_demo(db)
    if device:  # whoever pressed reset gets their own demo pass back straight away
        guest = guest_pilgrim(db, device)
        ensure_demo_pass(db, guest)
        db.commit()
