"""The reporting gate."""

from __future__ import annotations

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from sqlalchemy.orm import Session

from .. import rules
from ..config import Config
from ..deps import get_config, get_db, require
from ..models import Account
from ..schemas import VerifyIn
from ..state import booking_json

router = APIRouter(prefix="/api/gate", tags=["gate"])


@router.post("/verify")
def verify(
    body: VerifyIn,
    request: Request,
    tasks: BackgroundTasks,
    staff: Account = Depends(require("staff", "admin")),
    db: Session = Depends(get_db),
    config: Config = Depends(get_config),
):
    ok, note, booking = rules.verify_pass(db, config.secret_key, body.code, body.gate, staff)
    owner = booking.account_id if booking else None
    # an admitted pass changes the queue everyone sees; a refusal only the scan log
    tasks.add_task(request.app.state.hub.ping, everyone=ok, roles=("staff", "admin"), account_id=owner)
    return {"ok": ok, "note": note, "booking": booking_json(booking, config.secret_key) if booking else None}
