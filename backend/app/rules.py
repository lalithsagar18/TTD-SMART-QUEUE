"""Booking and gate rules. Everything that must hold true lives here, not in the screens."""

from __future__ import annotations

import datetime as dt
import random
import re
import secrets
from dataclasses import dataclass, field

from sqlalchemy import func, select, update
from sqlalchemy.dialects import postgresql, sqlite
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from . import clock
from .errors import ApiError
from .models import Account, Alert, Booking, BookingPerson, QueueSettings, Scan, SlotUsage
from .security import signed_by_us

PRICES = {"ssd": 0, "special": 300, "divya": 0, "priority": 0}
SLOT_HOURS = (4, 6, 8, 10, 12, 14, 16, 18, 20, 22)
SLOT_LENGTH_HOURS = 2
BOOKING_DAYS = 35
MAX_PEOPLE = 6
COMPARTMENTS = 32
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # no 0/O or 1/I to misread
CODE_SHAPED = re.compile(r"[A-Z0-9-]{1,12}")
RELEASED = 0  # the journey_speed of a pass cancelled here because it was missed, not by its pilgrim
# a pass gets in from an hour before its slot until half an hour after the slot ends
GATE_EARLY = dt.timedelta(minutes=60)
GATE_LATE = dt.timedelta(minutes=30)
# an offline gate check may be reported this long after it happened
OFFLINE_LIMIT_MS = 24 * 3_600_000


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


def admission_window(day: dt.date, hour: int) -> tuple[dt.datetime, dt.datetime]:
    """When the gate lets a pass for this slot in."""
    start = dt.datetime(day.year, day.month, day.day, hour, tzinfo=clock.IST)
    return start - GATE_EARLY, start + dt.timedelta(hours=SLOT_LENGTH_HOURS) + GATE_LATE


def due_slot(now: dt.datetime) -> int | None:
    """The slot whose pilgrims are at the gate now: the next one once reporting opens, else the running one."""
    minutes = now.hour * 60 + now.minute
    early = int(GATE_EARLY.total_seconds() // 60)
    for hour in SLOT_HOURS:
        if hour * 60 - early <= minutes < hour * 60:
            return hour
    running = [h for h in SLOT_HOURS if h * 60 <= minutes < (h + SLOT_LENGTH_HOURS) * 60]
    return running[-1] if running else None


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
    # a pass that was never used and can no longer get in gives up its day
    unused = select(Booking).where(Booking.account_id == account.id, Booking.date == day, Booking.status == "booked")
    for old in db.scalars(unused).all():
        if admission_window(old.date, old.hour)[1] <= clock.now_ist():
            # only the request that actually cancels it gives the place back
            still_booked = update(Booking).where(Booking.id == old.id, Booking.status == "booked")
            freed = db.execute(still_booked.values(status="cancelled", journey_speed=RELEASED))
            if freed.rowcount == 1:
                release_slot(db, old)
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


# ---------- the gate ----------

# English wording of each outcome; the screens translate by the outcome's name
GATE_NOTES = {
    "unreadable": "This code cannot be read. Scan it again, or type the code printed on the pass.",
    "forged": "This QR code was not issued by this system. Do not admit.",
    "old_code": "This QR code is from an older version. Ask the pilgrim to open the pass again.",
    "unknown": "No pass has this code. Check the letters and try again.",
    "cancelled": "This pass was cancelled.",
    "completed": "Darshan is already completed on this pass.",
    "used": "This pass has already been checked in.",
    "early": "Too early. This pass is for {when}. Reporting opens at {opens}.",
    "late": "Too late. This pass was for {when}. Reporting closed at {closes}.",
    "check_id": "Typed code. Check the photo ID of {name} before admitting.",
    "admit": "Admit {count}. Send to compartment {compartment}.",
    "conflict": "Let in while offline, but this pass should have been refused. Look for {name}.",
}


@dataclass(frozen=True)
class Presented:
    code: str
    signed: bool  # read from a QR this system made
    problem: str | None = None


@dataclass
class GateResult:
    ok: bool
    reason: str
    note: str
    booking: Booking | None
    params: dict = field(default_factory=dict)


def _as_code(text: str) -> str:
    """What was typed or scanned goes on screens that others see, so only something shaped like a code is kept."""
    return text if CODE_SHAPED.fullmatch(text) else "NOT A CODE"


def read_pass(secret: str, raw: str) -> Presented:
    """The pass code from a scanned QR or a typed code, plus why the QR is not genuine, if it is not."""
    text = raw.strip().upper()
    if not text.startswith("TTDSQ"):
        return Presented(_as_code(text), signed=False)
    parts = text.split(":")
    if parts[0] != "TTDSQ2":
        return Presented("OLD QR", False, "old_code")
    if len(parts) != 7:
        return Presented("UNREADABLE", False, "unreadable")
    if not signed_by_us(secret, ":".join(parts[:6]), parts[6]):
        return Presented(_as_code(parts[1]), False, "forged")
    return Presented(_as_code(parts[1]), True)


def _ms(moment: dt.datetime) -> int:
    return int(moment.timestamp() * 1000)


def _at(moment: dt.datetime) -> str:
    return f"{moment.hour % 12 or 12}:{moment.minute:02d} {'AM' if moment.hour < 12 else 'PM'}"


def _gate_open(booking: Booking, at: dt.datetime) -> bool:
    opens, closes = admission_window(booking.date, booking.hour)
    return opens <= at <= closes


def verify_pass(
    db: Session,
    secret: str,
    raw: str,
    gate: str,
    staff: Account,
    confirmed: bool = False,
    offline_at: int | None = None,
) -> GateResult:
    """Admit a pass once, at its own time. Every decision is recorded.

    `offline_at` reports a check a gate phone already made with no network: the pilgrim is inside,
    so a pass that should have been refused raises an alert.
    """
    offline = offline_at is not None
    if offline and not clock.now_ms() - OFFLINE_LIMIT_MS <= offline_at <= clock.now_ms() + 5 * 60_000:
        raise ApiError(400, "invalid", "That offline check is too old, or from the future.")

    presented = read_pass(secret, raw)
    # a phone with no network admits on a genuine QR only, so a typed code cannot come from such a check
    if offline and not presented.signed:
        raise ApiError(400, "invalid", "Only a genuine scanned QR can be reported from a check made offline.")
    booking = None if presented.problem else db.scalar(select(Booking).where(Booking.code == presented.code))
    at = dt.datetime.fromtimestamp(offline_at / 1000, clock.IST) if offline else clock.now_ist()

    # the same offline check sent twice, because the first answer was lost
    if offline and booking is not None and booking.status != "booked" and booking.journey_start == offline_at:
        params = {"count": len(booking.people), "compartment": booking.compartment}
        return GateResult(True, "admit", GATE_NOTES["admit"].format(**params), booking, params)

    params: dict = {}
    words: dict = {}
    if presented.problem:
        reason = presented.problem
    elif booking is None:
        reason = "unknown"
    elif offline and booking.status == "cancelled" and booking.journey_speed == RELEASED and _gate_open(booking, at):
        # let in offline, and only reported after the pilgrim had booked the day again
        booking.journey_start, booking.journey_speed = offline_at, 1
        reason = "admit"
        params = {"count": len(booking.people), "compartment": booking.compartment}
    elif booking.status == "cancelled":
        reason = "cancelled"
    elif booking.status == "completed":
        reason = "completed"
    elif booking.status == "checkedIn":
        reason = "used"
    else:
        opens, closes = admission_window(booking.date, booking.hour)
        if not opens <= at <= closes:
            reason = "early" if at < opens else "late"
            params = {"date": booking.date.isoformat(), "hour": booking.hour, "opens": _ms(opens), "closes": _ms(closes)}
            when = f"{booking.date.day} {booking.date:%b}, {_at(opens + GATE_EARLY)}"
            words = {"when": when, "opens": _at(opens), "closes": _at(closes)}
        elif not presented.signed and not confirmed:
            # a code can be read over someone's shoulder; only the signed QR proves it is the pass itself
            lead = booking.people[0].name
            return GateResult(False, "check_id", GATE_NOTES["check_id"].format(name=lead), booking, {"name": lead})
        else:
            # only the first of two simultaneous scans can change "booked" to "checkedIn"
            admitted = db.execute(
                update(Booking)
                .where(Booking.id == booking.id, Booking.status == "booked")
                .values(status="checkedIn", journey_start=offline_at or clock.now_ms(), journey_speed=1)
            )
            reason = "admit" if admitted.rowcount == 1 else "used"
            if reason == "admit":
                params = {"count": len(booking.people), "compartment": booking.compartment}
                params["typed"] = not presented.signed

    ok = reason == "admit"
    if offline and not ok:
        name = booking.people[0].name if booking else presented.code
        db.add(
            Alert(
                level="warning",
                title=f"Gate check: pass {presented.code} was let in offline but should have been refused",
                zone="gate",
                source="system",
                code="gate_conflict",
                subject=presented.code,
            )
        )
        params, words, reason = {"name": name, "why": reason}, {"name": name}, "conflict"

    note = GATE_NOTES[reason].format(**{**params, **words})  # words are the readable form of the times
    if ok and params.get("typed"):
        note += " Typed code, ID checked."
    if offline:
        params["offline"] = True
        note += " Checked while offline."

    db.add(
        Scan(code=presented.code, ok=ok, note=note[:200], reason=reason, params=params, gate=gate, staff_id=staff.id)
    )
    db.commit()
    if booking is not None:
        db.refresh(booking)
    return GateResult(ok, reason, note, booking, params)
