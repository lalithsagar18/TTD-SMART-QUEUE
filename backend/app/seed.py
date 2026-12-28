"""Starting data. Demo mode fills every screen with made-up records; otherwise only the basics."""

from __future__ import annotations

import datetime as dt
import secrets

from sqlalchemy import delete, select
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
    OtpCode,
    QueueSettings,
    Scan,
    SlotUsage,
    StaffDuty,
)
from .rules import CODE_ALPHABET, PRICES, SLOT_HOURS, has_pass_on
from .security import hash_password

DEMO_PILGRIM = {"id": "9000000001", "name": "Lakshmi"}
DEMO_STAFF = {"id": "SEVA-104", "name": "Ravi"}
DEMO_ADMIN = {"id": "CTRL-001", "name": "Control room"}
DEFAULT_SHARES = {"ssd": 40, "special": 30, "divya": 18, "priority": 12}

FAMILY = [("Venkatesh", "Husband", "complex"), ("Anika", "Daughter", "complex"), ("Sarojamma", "Grandmother", "annaprasadam")]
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


def _account(db: Session, login_id: str, name: str, role: str, password: str) -> None:
    if not db.scalar(select(Account.id).where(Account.login_id == login_id)):
        db.add(Account(role=role, login_id=login_id, name=name, password_hash=hash_password(password)))


def ensure_base(db: Session, config: Config) -> None:
    """Settings row and accounts. Safe to run on every start."""
    fresh = db.get(QueueSettings, 1) is None
    if fresh:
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
    if fresh and config.demo_mode:
        seed_demo(db)


def demo_pilgrim(db: Session) -> Account:
    account = db.scalar(select(Account).where(Account.mobile == DEMO_PILGRIM["id"]))
    if account is None:
        account = Account(role="pilgrim", mobile=DEMO_PILGRIM["id"], name=DEMO_PILGRIM["name"])
        db.add(account)
        db.flush()
    return account


def _people(rows: list[tuple[str, int, str]]) -> list[BookingPerson]:
    return [BookingPerson(position=i, name=n, age=a, gender=g) for i, (n, a, g) in enumerate(rows)]


def ensure_demo_pass(db: Session) -> None:
    """The demo pilgrim always has a darshan coming up, however long ago the database was made."""
    account = demo_pilgrim(db)
    today = clock.today()
    coming = db.scalar(
        select(Booking.id).where(
            Booking.account_id == account.id, Booking.date >= today, Booking.status.in_(("booked", "checkedIn"))
        )
    )
    if coming:
        return
    hour_now = clock.now_ist().hour
    slot = next((h for h in SLOT_HOURS if h > hour_now + 1), None)
    day = today if slot is not None else today + dt.timedelta(days=1)
    slot = slot if slot is not None else 6
    while has_pass_on(db, account.id, day):
        day += dt.timedelta(days=1)

    code = "TTD-7QK4MD"
    if db.scalar(select(Booking.id).where(Booking.code == code)):
        code = "TTD-" + "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))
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


def seed_demo(db: Session) -> None:
    now = clock.now_ms()
    account = demo_pilgrim(db)
    ensure_demo_pass(db)
    _sample_bookings(db)
    db.add_all(
        [
            Alert(level="warning", title="Compartment 7 is close to full", zone="complex", source="system", created_at=now - 6 * MINUTE),
            Alert(level="critical", title="Wheelchair needed for an elderly pilgrim", zone="lines", source="staff", created_at=now - 2 * MINUTE),
            Alert(level="info", title="Drinking water point needs a refill", zone="gate", source="staff", created_at=now - 21 * MINUTE, status="handling", assignee="Suresh"),
            Announcement(text="Free water and buttermilk are available in every compartment.", created_at=now - 12 * MINUTE),
            Announcement(text="Please wear traditional dress for Special Entry Darshan.", created_at=now - 58 * MINUTE),
            Feedback(rating=5, tags=["Short wait"], comment="Darshan was smooth and the volunteers were kind.", created_at=now - 26 * HOUR),
            Feedback(rating=3, tags=["Drinking water"], comment="Waiting was fine but the water point was crowded.", created_at=now - 50 * HOUR),
            Feedback(rating=4, tags=["Clean compartments"], comment="Compartments were clean.", created_at=now - 74 * HOUR),
        ]
    )
    db.add_all(FamilyMember(account_id=account.id, name=n, relation=r, zone=z) for n, r, z in FAMILY)
    db.add_all(StaffDuty(name=n, duty=d, zone=z, on_duty=on, position=i) for i, (n, d, z, on) in enumerate(TEAM))
    db.commit()


def reset_demo(db: Session, config: Config) -> None:
    """Back to the starting data. Accounts and sign-ins are kept, so nobody is signed out."""
    for table in (BookingPerson, Booking, SlotUsage, Alert, Announcement, Scan, FamilyMember, Feedback, StaffDuty, AuditEntry, OtpCode):
        db.execute(delete(table))
    db.execute(delete(QueueSettings))
    db.add(QueueSettings(id=1, shares=dict(DEFAULT_SHARES), demo_crowd=config.demo_mode))
    db.commit()
    db.expire_all()
    seed_demo(db)
