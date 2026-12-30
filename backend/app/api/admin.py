"""The control room. Every change is written to the audit log."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, Query, Request
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..config import Config
from ..deps import client_ip, device_of, get_config, get_db, notify, require
from ..errors import ApiError
from ..messages import PRESETS
from ..models import Account, Alert, Announcement, AuditEntry, Booking, BookingPerson, QueueSettings, StaffDuty
from ..schemas import AlertIn, AlertPatch, AnnouncementIn, SettingsPatch, TeamPatch
from ..seed import DEFAULT_SHARES, NORMAL_SETTINGS, reset_demo
from ..state import booking_json, shown_as, viewer_for

router = APIRouter(prefix="/api/admin", tags=["control room"])
admin = require("admin")
PAGE = 50


def audit(db: Session, account: Account, action: str, detail: str = "", device: str | None = None) -> None:
    db.add(AuditEntry(actor=account.login_id or account.name, action=action, detail=detail[:300], device=device))


def _changed(tasks: BackgroundTasks, request: Request, everyone: bool = False) -> None:
    notify(request, tasks, everyone=everyone, roles=("admin", "staff"))


# the screen's name for each setting: (column, words for the log)
SETTINGS = {
    "gatesOpen": ("gates_open", "gates open"),
    "throughput": ("throughput", "capacity"),
    "arrivals": ("arrivals", "arrivals"),
    "festival": ("festival", "festival mode"),
    "shares": ("shares", "shares"),
    "demoCrowd": ("demo_crowd", "demo crowd"),
}


def _shown(value: object) -> str:
    if isinstance(value, bool):
        return "on" if value else "off"
    if isinstance(value, dict):
        return ", ".join(f"{name} {share}%" for name, share in value.items())
    return str(value)


@router.patch("/settings")
def change_settings(
    body: SettingsPatch,
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(admin),
    db: Session = Depends(get_db),
):
    row = db.get(QueueSettings, 1)
    changes = []
    for key, value in body.model_dump(exclude_none=True).items():
        column, label = SETTINGS[key]
        before = getattr(row, column)
        if before != value:
            changes.append(f"{label}: {_shown(before)} to {_shown(value)}")
            setattr(row, column, value)
    if changes:
        audit(db, account, "Changed queue settings", "; ".join(changes), device_of(request))
        db.commit()
        _changed(tasks, request, everyone=True)
    return {"ok": True}


@router.post("/settings/reset")
def normal_settings(
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(admin),
    db: Session = Depends(get_db),
):
    row = db.get(QueueSettings, 1)
    for column, value in NORMAL_SETTINGS.items():
        setattr(row, column, value)
    row.shares = dict(DEFAULT_SHARES)
    audit(db, account, "Restored normal settings", device=device_of(request))
    db.commit()
    _changed(tasks, request, everyone=True)
    return {"ok": True}


@router.post("/alerts", status_code=201)
def raise_alert(
    body: AlertIn,
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(admin),
    db: Session = Depends(get_db),
):
    device = device_of(request)
    db.add(Alert(level=body.level, title=body.title, zone=body.zone, source="staff", device=device))
    audit(db, account, "Raised an alert", body.title, device)
    db.commit()
    _changed(tasks, request)
    return {"ok": True}


@router.patch("/alerts/{alert_id}")
def change_alert(
    alert_id: str,
    body: AlertPatch,
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(admin),
    db: Session = Depends(get_db),
):
    alert = db.get(Alert, alert_id)
    if alert is None:
        raise ApiError(404, "not_found", "That alert was not found.")
    if body.status:
        alert.status = body.status
    if "assignee" in body.model_fields_set:
        # only someone on the team, so no other words can be put on the screen this way
        if body.assignee and not db.scalar(select(StaffDuty.id).where(StaffDuty.name == body.assignee)):
            raise ApiError(400, "invalid", "Send someone from the team.")
        alert.assignee = body.assignee or None
    detail = f"{alert.title}: {alert.status}" + (f", {alert.assignee}" if alert.assignee else "")
    # the title may hold a visitor's words or name, so the log keeps to that visitor too
    audit(db, account, "Updated an alert", detail, alert.device or device_of(request))
    db.commit()
    _changed(tasks, request)
    return {"ok": True}


@router.post("/announcements", status_code=201)
def announce(
    body: AnnouncementIn,
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(admin),
    db: Session = Depends(get_db),
    config: Config = Depends(get_config),
):
    if config.demo_mode:
        request.app.state.limiter.hit(db, f"announce:{client_ip(request)}", 10, 600)
    device = device_of(request)
    text = PRESETS[body.preset] if body.preset else body.text
    db.add(Announcement(text=text, preset=body.preset, device=None if body.preset else device))
    audit(db, account, "Sent an announcement", text, None if body.preset else device)
    db.commit()
    _changed(tasks, request, everyone=True)
    return {"ok": True}


@router.patch("/team/{duty_id}")
def move_staff(
    duty_id: str,
    body: TeamPatch,
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(admin),
    db: Session = Depends(get_db),
):
    duty = db.get(StaffDuty, duty_id)
    if duty is None:
        raise ApiError(404, "not_found", "That person was not found.")
    if body.zone:
        duty.zone = body.zone
    if body.onDuty is not None:
        duty.on_duty = body.onDuty
    audit(db, account, "Changed the team", f"{duty.name}: {duty.zone}, {'on' if duty.on_duty else 'off'} duty", device_of(request))
    db.commit()
    _changed(tasks, request)
    return {"ok": True}


@router.get("/bookings")
def find_bookings(
    request: Request,
    q: str = Query("", max_length=60),
    status: str = Query("", pattern="^(|booked|checkedIn|completed|cancelled|expired)$"),
    offset: int = Query(0, ge=0, le=100_000),
    account: Account = Depends(admin),
    db: Session = Depends(get_db),
    config: Config = Depends(get_config),
):
    """Search every booking by pass code or name. The live state only carries the newest."""
    viewer = viewer_for(db, config, account, device_of(request))
    query = select(Booking)
    if status:
        query = query.where(shown_as(status))
    term = q.strip()
    if term:
        names = select(BookingPerson.booking_id).where(BookingPerson.name.icontains(term, autoescape=True))
        match = or_(Booking.code.icontains(term, autoescape=True), Booking.id.in_(names))
        if viewer.demo:  # searching must not reveal what is hidden about other visitors
            match = match & or_(Booking.account_id.is_(None), Booking.account_id.in_(viewer.accounts))
        query = query.where(match)
    total = db.scalar(select(func.count()).select_from(query.subquery()))
    rows = db.scalars(query.order_by(Booking.created_at.desc(), Booking.date.desc()).offset(offset).limit(PAGE))
    return {"total": total, "bookings": [booking_json(b, config.secret_key, with_qr=False, viewer=viewer) for b in rows]}


@router.post("/reset")
def reset(
    request: Request,
    tasks: BackgroundTasks,
    account: Account = Depends(admin),
    db: Session = Depends(get_db),
    config: Config = Depends(get_config),
):
    if not config.demo_mode:
        raise ApiError(404, "not_found", "Not found.")
    # one reset a minute for everyone together: two at once would trip over each other
    request.app.state.limiter.hit(db, "demo-reset", 1, 60)
    actor, device = account.login_id, device_of(request)
    reset_demo(db, config, device)
    db.add(AuditEntry(actor=actor, action="Reset the demo data"))
    db.commit()
    _changed(tasks, request, everyone=True)
    return {"ok": True}
