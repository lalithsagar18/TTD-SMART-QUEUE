"""The control room. Every change is written to the audit log."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from sqlalchemy.orm import Session

from ..config import Config
from ..deps import get_config, get_db, require
from ..errors import ApiError
from ..models import Account, Alert, Announcement, AuditEntry, QueueSettings, StaffDuty
from ..schemas import AlertIn, AlertPatch, AnnouncementIn, SettingsPatch, TeamPatch
from ..seed import DEFAULT_SHARES, reset_demo

router = APIRouter(prefix="/api/admin", tags=["control room"])
admin = require("admin")


def audit(db: Session, account: Account, action: str, detail: str = "") -> None:
    db.add(AuditEntry(actor=account.login_id or account.name, action=action, detail=detail[:300]))


def _changed(tasks: BackgroundTasks, request: Request, everyone: bool = False) -> None:
    tasks.add_task(request.app.state.hub.ping, everyone=everyone, roles=("admin", "staff"))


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
        audit(db, account, "Changed queue settings", "; ".join(changes))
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
    row.gates_open, row.throughput, row.arrivals, row.festival = 3, 4000, 3700, False
    row.shares = dict(DEFAULT_SHARES)
    audit(db, account, "Restored normal settings")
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
    db.add(Alert(level=body.level, title=body.title, zone=body.zone, source="staff"))
    audit(db, account, "Raised an alert", body.title)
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
        alert.assignee = body.assignee or None
    audit(db, account, "Updated an alert", f"{alert.title}: {alert.status}" + (f", {alert.assignee}" if alert.assignee else ""))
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
):
    db.add(Announcement(text=body.text))
    audit(db, account, "Sent an announcement", body.text)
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
    audit(db, account, "Changed the team", f"{duty.name}: {duty.zone}, {'on' if duty.on_duty else 'off'} duty")
    db.commit()
    _changed(tasks, request)
    return {"ok": True}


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
    actor = account.login_id
    reset_demo(db, config)
    db.add(AuditEntry(actor=actor, action="Reset the demo data"))
    db.commit()
    _changed(tasks, request, everyone=True)
    return {"ok": True}
