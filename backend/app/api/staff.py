"""The reporting gate."""

from __future__ import annotations

import datetime as dt

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import clock, rules
from ..config import Config
from ..deps import client_ip, device_of, get_config, get_db, notify, require
from ..models import Account, Booking
from ..schemas import VerifyIn
from ..security import public_key
from ..state import booking_json, short_name, viewer_for

router = APIRouter(prefix="/api/gate", tags=["gate"])
gate_worker = require("staff", "admin")


@router.post("/verify")
def verify(
    body: VerifyIn,
    request: Request,
    tasks: BackgroundTasks,
    staff: Account = Depends(gate_worker),
    db: Session = Depends(get_db),
    config: Config = Depends(get_config),
):
    request.app.state.limiter.hit(db, f"gate:{staff.id}:{client_ip(request)}", 600, 600)
    result = rules.verify_pass(
        db, config.secret_key, body.code, body.gate, staff, confirmed=body.confirmed, offline_at=body.offlineAt
    )
    booking = result.booking
    owner = booking.account_id if booking else None
    if result.reason != "check_id":  # asking for an ID changes nothing
        # an admitted pass changes the queue everyone sees; a refusal only the scan log
        notify(request, tasks, everyone=result.ok, roles=("staff", "admin"), account_id=owner)

    viewer = viewer_for(db, config, staff, device_of(request))
    note, params = result.note, result.params
    if params.get("name") and viewer.stranger(owner):
        params = {**params, "name": short_name(params["name"])}
        note = note.replace(result.params["name"], params["name"])
    return {
        "ok": result.ok,
        "reason": result.reason,
        "note": note,
        "params": params,
        # the gate sees who is on the pass, but never gets the QR, which is the pass itself
        "booking": booking_json(booking, config.secret_key, with_qr=False, viewer=viewer) if booking else None,
    }


@router.get("/key")
def offline_key(
    staff: Account = Depends(gate_worker), db: Session = Depends(get_db), config: Config = Depends(get_config)
):
    """What a gate phone needs to go on checking passes with no network. Codes only: no names or numbers."""
    today = clock.today()
    days = [today + dt.timedelta(days=offset) for offset in (-1, 0, 1)]
    rows = db.execute(select(Booking.code, Booking.status).where(Booking.date.in_(days), Booking.status != "booked"))
    used, cancelled = [], []
    for code, status in rows:
        (cancelled if status == "cancelled" else used).append(code)
    return {"publicKey": public_key(config.secret_key), "serverTime": clock.now_ms(), "used": used, "cancelled": cancelled}
