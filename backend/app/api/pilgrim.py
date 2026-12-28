"""What a signed-in pilgrim can do. Every record is checked to be their own."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import clock, rules
from ..config import Config
from ..deps import get_config, get_db, require
from ..errors import ApiError
from ..models import Account, Alert, Booking, FamilyMember, Feedback
from ..schemas import BookingIn, FeedbackIn, JourneyIn, MemberIn, MissingIn, SosIn
from ..state import booking_json
from .admin import audit

router = APIRouter(prefix="/api", tags=["pilgrim"])
pilgrim = require("pilgrim")

DEMO_SPEED = 90
FAMILY_LIMIT = 10


def _own_booking(db: Session, booking_id: str, account: Account) -> Booking:
    booking = db.get(Booking, booking_id)
    # "not found" for other people's passes too, so ids reveal nothing
    if booking is None or (account.role == "pilgrim" and booking.account_id != account.id):
        raise ApiError(404, "not_found", "That pass was not found.")
    return booking


def _own_member(db: Session, member_id: str, account: Account) -> FamilyMember:
    member = db.get(FamilyMember, member_id)
    if member is None or member.account_id != account.id:
        raise ApiError(404, "not_found", "That family member was not found.")
    return member


def _changed(tasks: BackgroundTasks, request: Request, account: Account | None = None, everyone: bool = False) -> None:
    tasks.add_task(
        request.app.state.hub.ping,
        everyone=everyone,
        roles=("admin", "staff"),
        account_id=account.id if account else None,
    )


@router.post("/bookings", status_code=201)
def book(
    body: BookingIn,
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(pilgrim),
    db: Session = Depends(get_db),
    config: Config = Depends(get_config),
):
    request.app.state.limiter.hit(f"book:{account.id}", 20, 3600)
    booking = rules.create_booking(db, account, body.type, body.date, body.hour, [p.model_dump() for p in body.people])
    _changed(tasks, request, account)
    return {"booking": booking_json(booking, config.secret_key)}


@router.post("/bookings/{booking_id}/cancel")
def cancel(
    booking_id: str,
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(require("pilgrim", "admin")),
    db: Session = Depends(get_db),
):
    booking = _own_booking(db, booking_id, account)
    if booking.date < clock.today():
        raise ApiError(409, "not_cancellable", "Only a pass that has not been used can be cancelled.")
    owner = booking.account
    if account.role == "admin":
        audit(db, account, "Cancelled a booking", booking.code)
    rules.cancel_booking(db, booking)
    _changed(tasks, request, owner)
    return {"ok": True}


@router.post("/demo/bookings/{booking_id}/journey")
def demo_journey(
    booking_id: str,
    body: JourneyIn,
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(pilgrim),
    db: Session = Depends(get_db),
    config: Config = Depends(get_config),
):
    """"Watch my queue move": a sped-up walk through the queue, for demonstrations only."""
    if not config.demo_mode:
        raise ApiError(404, "not_found", "Not found.")
    booking = _own_booking(db, booking_id, account)
    demo_running = booking.journey_speed > 1
    if body.action == "start" and booking.status == "booked":
        booking.status, booking.journey_start, booking.journey_speed = "checkedIn", clock.now_ms(), DEMO_SPEED
    elif body.action == "reset" and demo_running and booking.status in ("checkedIn", "completed"):
        booking.status, booking.journey_start, booking.journey_speed = "booked", None, 1
    elif body.action == "complete" and demo_running and booking.status == "checkedIn":
        booking.status = "completed"
    else:
        raise ApiError(409, "try_again", "The demo cannot do that with this pass right now.")
    db.commit()
    _changed(tasks, request, account)
    return {"ok": True}


@router.post("/family", status_code=201)
def add_member(
    body: MemberIn,
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(pilgrim),
    db: Session = Depends(get_db),
):
    count = db.scalar(select(func.count()).select_from(FamilyMember).where(FamilyMember.account_id == account.id))
    if count >= FAMILY_LIMIT:
        raise ApiError(409, "family_full", f"You can add up to {FAMILY_LIMIT} family members.")
    db.add(FamilyMember(account_id=account.id, name=body.name, relation=body.relation, zone=body.zone))
    db.commit()
    tasks.add_task(request.app.state.hub.ping, account_id=account.id)
    return {"ok": True}


@router.delete("/family/{member_id}")
def remove_member(
    member_id: str,
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(pilgrim),
    db: Session = Depends(get_db),
):
    db.delete(_own_member(db, member_id, account))
    db.commit()
    tasks.add_task(request.app.state.hub.ping, account_id=account.id)
    return {"ok": True}


@router.post("/family/{member_id}/missing")
def set_missing(
    member_id: str,
    body: MissingIn,
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(pilgrim),
    db: Session = Depends(get_db),
):
    member = _own_member(db, member_id, account)
    if body.missing and not member.missing:  # pressing twice must not raise two alerts
        request.app.state.limiter.hit(f"sos:{account.id}", 8, 600)
        title = f"Missing family member: {member.name} ({member.relation or 'relative'})"
        db.add(Alert(level="critical", title=title[:160], zone=member.zone, source="pilgrim"))
    member.missing = body.missing
    db.commit()
    _changed(tasks, request, account)
    return {"ok": True}


@router.post("/sos", status_code=201)
def sos(
    body: SosIn,
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(pilgrim),
    db: Session = Depends(get_db),
):
    request.app.state.limiter.hit(f"sos:{account.id}", 8, 600)
    # the name comes from the account, so nobody can raise an alert in another person's name
    title = f"{body.kind}: help requested by {account.name}"
    db.add(Alert(level="critical", title=title[:160], zone=body.zone, source="pilgrim"))
    db.commit()
    _changed(tasks, request, account)
    return {"ok": True}


@router.post("/feedback", status_code=201)
def feedback(
    body: FeedbackIn,
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(pilgrim),
    db: Session = Depends(get_db),
):
    request.app.state.limiter.hit(f"feedback:{account.id}", 5, 3600)
    db.add(Feedback(account_id=account.id, rating=body.rating, tags=body.tags, comment=body.comment))
    db.commit()
    tasks.add_task(request.app.state.hub.ping, roles=("admin",))
    return {"ok": True}
