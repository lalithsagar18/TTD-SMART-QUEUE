"""The family check-in link: no sign-in, so a relative with any phone can say where they are.

The link holds a key only the server can make. It can do two things: report a place, and ask to be found.
"""

from __future__ import annotations

import hmac

from fastapi import APIRouter, BackgroundTasks, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import clock
from ..config import Config
from ..deps import client_ip, get_config, get_db, notify
from ..errors import ApiError
from ..models import Account, Alert, FamilyMember, LoginSession
from ..schemas import CheckinIn
from ..security import family_key

router = APIRouter(prefix="/api/checkin", tags=["family check-in"])


def _member(db: Session, config: Config, key: str) -> FamilyMember:
    member_id = key.partition(".")[0]
    found = None
    if hmac.compare_digest(key.encode(), family_key(config.secret_key, member_id).encode()):
        found = db.get(FamilyMember, member_id)
    if found is None:
        raise ApiError(404, "not_found", "This link no longer works. Ask your family for a new one.")
    return found


def _shown(db: Session, member: FamilyMember) -> dict:
    owner = db.get(Account, member.account_id)
    data = {
        "name": member.name,
        "family": owner.name if owner else "",
        "zone": member.zone,
        "missing": member.missing,
    }
    if member.seen_at:
        data["seenAt"] = member.seen_at
    return data


def _device(db: Session, account_id: str) -> str | None:
    """The demo browser this family belongs to, so their names stay with that visitor."""
    query = select(LoginSession.device).where(LoginSession.account_id == account_id, LoginSession.device.is_not(None))
    return db.scalar(query.order_by(LoginSession.created_at.desc()).limit(1))


@router.get("/{key}")
def show(key: str, request: Request, db: Session = Depends(get_db), config: Config = Depends(get_config)):
    request.app.state.limiter.hit(db, f"checkin-ip:{client_ip(request)}", 120, 600)
    return _shown(db, _member(db, config, key))


@router.post("/{key}")
def check_in(
    key: str,
    body: CheckinIn,
    request: Request,
    tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    config: Config = Depends(get_config),
):
    request.app.state.limiter.hit(db, f"checkin-ip:{client_ip(request)}", 120, 600)
    member = _member(db, config, key)
    request.app.state.limiter.hit(db, f"checkin:{member.id}", 30, 600)
    if body.zone:
        member.zone = body.zone
    member.seen_at = clock.now_ms()
    if body.help and not member.missing:  # pressing twice must not raise two alerts
        member.missing = True
        db.add(
            Alert(
                level="critical",
                title=f"{member.name} says they are lost"[:160],
                zone=member.zone,
                source="pilgrim",
                code="lost_family",
                subject=member.name,
                device=_device(db, member.account_id),
            )
        )
    db.commit()
    notify(request, tasks, roles=("admin", "staff"), account_id=member.account_id)
    return _shown(db, member)
