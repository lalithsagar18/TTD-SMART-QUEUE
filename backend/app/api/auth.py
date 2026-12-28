"""Sign-in: OTP for pilgrims, ID and password for staff and the control room."""

from __future__ import annotations

import hmac
import secrets

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import clock, sms
from ..config import Config
from ..deps import bearer, client_ip, get_config, get_db, start_session
from ..errors import ApiError
from ..models import Account, LoginSession, OtpCode
from ..schemas import DemoLogin, OtpRequest, OtpVerify, StaffLogin
from ..security import keyed_hash, token_hash, verify_password
from ..seed import DEMO_ADMIN, DEMO_STAFF, demo_pilgrim, ensure_demo_pass
from ..state import user_json

router = APIRouter(prefix="/api/auth", tags=["sign-in"])

OTP_LIFE_MS = 5 * 60_000
OTP_WINDOW_MS = 10 * 60_000
OTP_PER_WINDOW = 5
OTP_ATTEMPTS = 5


def _otp_hash(config: Config, mobile: str, code: str) -> str:
    return keyed_hash(config.secret_key, f"otp:{mobile}:{code}")


@router.post("/otp")
def request_otp(body: OtpRequest, request: Request, db: Session = Depends(get_db), config: Config = Depends(get_config)):
    request.app.state.limiter.hit(f"otp:{client_ip(request)}", 30, 600)
    now = clock.now_ms()
    db.query(OtpCode).filter(OtpCode.created_at < now - 24 * 3_600_000).delete()
    recent = db.scalar(
        select(func.count()).select_from(OtpCode).where(OtpCode.mobile == body.mobile, OtpCode.created_at > now - OTP_WINDOW_MS)
    )
    if recent >= OTP_PER_WINDOW:
        raise ApiError(429, "too_many", "Too many codes asked for this number. Wait a few minutes.")

    if config.demo_mode:
        code = config.demo_otp
    else:
        code = f"{secrets.randbelow(1_000_000):06d}"
        if not sms.send_otp(body.mobile, code):
            raise ApiError(503, "no_sms", "SMS is not set up yet, so a code cannot be sent.")

    db.execute(update(OtpCode).where(OtpCode.mobile == body.mobile).values(used=True))  # only the newest code works
    db.add(OtpCode(mobile=body.mobile, code_hash=_otp_hash(config, body.mobile, code), expires_at=now + OTP_LIFE_MS))
    db.commit()
    return {"sent": True, "demoCode": code} if config.demo_mode else {"sent": True}


@router.post("/verify")
def verify_otp(body: OtpVerify, db: Session = Depends(get_db), config: Config = Depends(get_config)):
    row = db.scalar(
        select(OtpCode).where(OtpCode.mobile == body.mobile, OtpCode.used.is_(False)).order_by(OtpCode.id.desc()).limit(1)
    )
    if row is None or row.expires_at < clock.now_ms():
        raise ApiError(401, "otp_expired", "That code has expired. Ask for a new one.")

    # count the attempt before comparing, so parallel guesses cannot get extra tries
    counted = db.execute(
        update(OtpCode).where(OtpCode.id == row.id, OtpCode.attempts < OTP_ATTEMPTS).values(attempts=OtpCode.attempts + 1)
    )
    db.commit()
    if counted.rowcount != 1:
        raise ApiError(429, "otp_tries", "Too many wrong codes. Ask for a new one.")
    if not hmac.compare_digest(row.code_hash, _otp_hash(config, body.mobile, body.code)):
        raise ApiError(401, "wrong_otp", "That code is not right.")

    account = db.scalar(select(Account).where(Account.mobile == body.mobile))
    if account is None:
        if not body.name:
            return {"needsName": True}  # the code stays good for the second step
        account = Account(role="pilgrim", mobile=body.mobile, name=body.name)
        db.add(account)
        try:
            db.flush()
        except IntegrityError:
            db.rollback()
            raise ApiError(409, "try_again", "That did not go through. Try again.")
    if not account.active or account.role != "pilgrim":
        raise ApiError(403, "forbidden", "This number cannot sign in.")

    db.execute(update(OtpCode).where(OtpCode.id == row.id).values(used=True))
    token = start_session(db, config, account)
    db.commit()
    return {"token": token, "user": user_json(account)}


@router.post("/staff")
def staff_login(body: StaffLogin, request: Request, db: Session = Depends(get_db), config: Config = Depends(get_config)):
    limiter = request.app.state.limiter
    login_id = body.loginId.strip().upper()
    keys = [(f"pw:{login_id}", 8), (f"pw-ip:{client_ip(request)}", 30)]
    for key, limit in keys:
        limiter.hit(key, limit, 900)  # counted before checking; given back below if the password is right

    account = db.scalar(select(Account).where(Account.login_id == login_id, Account.role.in_(("staff", "admin"))))
    right = verify_password(body.password, account.password_hash if account else None)
    if not (account and account.active and right):
        raise ApiError(401, "bad_login", "That ID and password do not match.")
    for key, _ in keys:
        limiter.release(key)

    token = start_session(db, config, account)
    db.commit()
    return {"token": token, "user": user_json(account)}


@router.post("/demo")
def demo_login(body: DemoLogin, request: Request, db: Session = Depends(get_db), config: Config = Depends(get_config)):
    if not config.demo_mode:
        raise ApiError(404, "not_found", "Not found.")
    request.app.state.limiter.hit(f"demo:{client_ip(request)}", 120, 600)
    if body.role == "pilgrim":
        try:
            ensure_demo_pass(db)
            db.commit()
        except IntegrityError:
            db.rollback()  # another demo sign-in made the pass at the same moment
        account = demo_pilgrim(db)
    else:
        login_id = (DEMO_STAFF if body.role == "staff" else DEMO_ADMIN)["id"]
        account = db.scalar(select(Account).where(Account.login_id == login_id))
    token = start_session(db, config, account)
    db.commit()
    return {"token": token, "user": user_json(account)}


@router.post("/signout")
def sign_out(request: Request, db: Session = Depends(get_db)):
    token = bearer(request)
    if token:
        db.query(LoginSession).filter(LoginSession.token_hash == token_hash(token)).delete()
        db.commit()
    return {"ok": True}
