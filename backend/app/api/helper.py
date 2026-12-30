"""Seva Mitra asks Claude about the questions its own rules cannot answer."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from .. import assistant
from ..config import Config
from ..deps import client_ip, device_of, get_config, get_db, require
from ..models import Account
from ..schemas import HelperIn
from ..state import viewer_for

router = APIRouter(prefix="/api/helper", tags=["helper"])


@router.post("")
def ask(
    body: HelperIn,
    request: Request,
    account: Account = Depends(require("pilgrim", "staff", "admin")),
    db: Session = Depends(get_db),
    config: Config = Depends(get_config),
):
    client = request.app.state.helper
    if client is None:
        return {"answer": None, "reason": "off"}
    limiter = request.app.state.limiter
    # every answer costs money: a few for each person, more for each network, and a ceiling for the day
    limiter.hit(db, f"helper:user:{account.id}", 15, 600)
    limiter.hit(db, f"helper:ip:{client_ip(request)}", 60, 3600)
    limiter.hit(db, "helper:all", config.helper_daily_limit, 86_400)
    viewer = viewer_for(db, config, account, device_of(request))
    known = assistant.facts(db, account, viewer, body.waits.model_dump() if body.waits else None)
    db.close()  # no database connection is held while waiting for the answer
    reply, reason = assistant.answer(client, config.helper_model, body, known)
    return {"answer": reply, "reason": reason}
