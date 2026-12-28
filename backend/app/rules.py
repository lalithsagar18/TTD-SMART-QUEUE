"""Booking and gate rules. Everything that must hold true lives here, not in the screens."""

from __future__ import annotations

import datetime as dt
import hmac
import random
import secrets

from sqlalchemy import func, select, update
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import clock
from .errors import ApiError
from .models import Account, Booking, BookingPerson, QueueSettings, Scan, SlotUsage
from .security import pass_signature

PRICES = {"ssd": 0, "special": 300, "divya": 0, "priority": 0}
SLOT_HOURS = (4, 6, 8, 10, 12, 14, 16, 18, 20, 22)
SLOT_LENGTH_HOURS = 2
BOOKING_DAYS = 35
MAX_PEOPLE = 6
COMPARTMENTS = 32
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O or 1/I to misread


def slot_capacity(settings: QueueSettings, kind: str) -> int:
    """Places in one two-hour slot, from the control room's throughput and shares."""
    return round(settings.throughput * SLOT_LENGTH_HOURS * settings.shares.get(kind, 0) / 100)


def check_slot(day: dt.date, hour: int) -> None:
    today = clock.today()
    if day < today:
        raise ApiError(400, "past_slot", "That day has passed. Pick another day.")
    if day > today + dt.timedelta(days=BOOKING_DAYS - 1):
        raise ApiError(400, "date_range", f"Booking is open for the next {BOOKING_DAYS} days.")
    if hour not in SLOT_HOURS:
        raise ApiError(400, "invalid", "That is not a darshan time.")
    if day == today and hour <= clock.now_ist().hour:
        raise ApiError(400, "past_slot", "That time has passed. Pick a later time.")


def _reserve(db: Session, day: dt.date, hour: int, kind: str, places: int, capacity: int) -> None:
    dialect = postgresql if db.get_bind().dialect.name == "postgresql" else sqlite
    db.execute(dialect.insert(SlotUsage).values(date=day, hour=hour, type=kind, booked=0).on_conflict_do_nothing())
    # check and take the places in one statement, so two bookings cannot both get the last one
    taken = db.execute(
        update(SlotUsage)
        .where(SlotUsage.date == day, SlotUsage.hour == hour, SlotUsage.type == kind, SlotUsage.booked + places <= capacity)
        .values(booked=SlotUsage.booked + places)
    )
    if taken.rowcount != 1:
        db.rollback()
        raise ApiError(409, "slot_full", "That time is full. Pick another time.")


def release_slot(db: Session, booking: Booking) -> None:
    db.execute(
        update(SlotUsage)
        .where(
            SlotUsage.date == booking.date,
            SlotUsage.hour == booking.hour,
            SlotUsage.type == booking.type,
            SlotUsage.booked >= len(booking.people),
        )
        .values(booked=SlotUsage.booked - len(booking.people))
    )


def has_pass_on(db: Session, account_id: str, day: dt.date) -> bool:
    found = db.scalar(
        select(func.count())
        .select_from(Booking)
        .where(Booking.account_id == account_id, Booking.date == day, Booking.status != "cancelled")
    )
    return bool(found)


def new_code(db: Session) -> str:
    while True:
        code = "TTD-" + "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))
        if not db.scalar(select(Booking.id).where(Booking.code == code)):
            return code


def create_booking(
    db: Session, account: Account, kind: str, day: dt.date, hour: int, people: list[dict]
) -> Booking:
    check_slot(day, hour)
    if not 1 <= len(people) <= MAX_PEOPLE:
        raise ApiError(400, "invalid", f"A pass is for 1 to {MAX_PEOPLE} people.")
    day_taken = ApiError(409, "day_taken", "You already have a pass for this day. Cancel it before booking again.")
    if has_pass_on(db, account.id, day):
        raise day_taken

    settings = db.get(QueueSettings, 1)
    _reserve(db, day, hour, kind, len(people), slot_capacity(settings, kind))
    booking = Booking(
        code=new_code(db),
        account_id=account.id,
        type=kind,
        date=day,
        hour=hour,
        amount=PRICES[kind] * len(people),
        status="booked",
        compartment=random.randint(1, COMPARTMENTS),
        people=[BookingPerson(position=i, **person) for i, person in enumerate(people)],
    )
    db.add(booking)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()  # another request booked this day first; the reserved places are given back too
        raise day_taken
    return booking


def cancel_booking(db: Session, booking: Booking) -> None:
    changed = db.execute(update(Booking).where(Booking.id == booking.id, Booking.status == "booked").values(status="cancelled"))
    if changed.rowcount != 1:
        db.rollback()
        raise ApiError(409, "not_cancellable", "Only a pass that has not been used can be cancelled.")
    if booking.account_id:  # sample records never took a place
        release_slot(db, booking)
    db.commit()


def read_pass_code(secret: str, raw: str) -> tuple[str, str | None]:
    """The pass code from a scanned QR or a typed code, plus a reason if the QR is not genuine."""
    text = raw.strip()
    if not text.upper().startswith("TTDSQ|"):
        return text.upper()[:40], None
    parts = text.split("|")
    if len(parts) != 3:
        return "UNREADABLE", "This QR code is not a valid pass."
    code, signature = parts[1].upper()[:40], parts[2].upper()
    if not hmac.compare_digest(signature.encode(), pass_signature(secret, code).encode()):
        return code, "This QR code was not issued by this system. Do not admit."
    return code, None


def verify_pass(db: Session, secret: str, raw: str, gate: str, staff: Account) -> tuple[bool, str, Booking | None]:
    """Admit a pass once, on its own day. Every attempt is recorded."""
    code, problem = read_pass_code(secret, raw)
    booking = None if problem else db.scalar(select(Booking).where(Booking.code == code))
    ok = False

    if problem:
        note = problem
    elif booking is None:
        note = "No pass has this code. Check the letters and try again."
    elif booking.status == "cancelled":
        note = "This pass was cancelled."
    elif booking.status == "completed":
        note = "Darshan is already completed on this pass."
    elif booking.status == "checkedIn":
        note = "This pass has already been checked in."
    elif booking.date != clock.today():
        note = f"This pass is for {booking.date.day} {booking.date:%b %Y}, not today."
    else:
        # only the first of two simultaneous scans can change "booked" to "checkedIn"
        admitted = db.execute(
            update(Booking)
            .where(Booking.id == booking.id, Booking.status == "booked")
            .values(status="checkedIn", journey_start=clock.now_ms(), journey_speed=1)
        )
        ok = admitted.rowcount == 1
        note = (
            f"Admit {len(booking.people)}. Send to compartment {booking.compartment}."
            if ok
            else "This pass has already been checked in."
        )

    db.add(Scan(code=code, ok=ok, note=note, gate=gate, staff_id=staff.id))
    db.commit()
    if booking is not None:
        db.refresh(booking)
    return ok, note, booking
