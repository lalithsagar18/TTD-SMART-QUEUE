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
from ..deps import bearer, client_ip, device_hash, get_config, get_db, start_session
from ..errors import ApiError
from ..models import Account, LoginSession, OtpCode
from ..schemas import DemoLogin, OtpRequest, OtpVerify, StaffLogin
from ..security import keyed_hash, token_hash, verify_password
from ..seed import DEMO_ADMIN, DEMO_STAFF, demo_pilgrim, ensure_demo_pass, guest_pilgrim, refresh_demo
from ..state import user_json

router = APIRouter(prefix="/api/auth", tags=["sign-in"])

OTP_LIFE_MS = 5 * 60_000
OTP_WINDOW_MS = 10 * 60_000
OTP_PER_CALLER = 5  # codes one caller can ask for one number
OTP_PER_NUMBER = 15  # codes all callers together can ask for one number
OTP_ATTEMPTS = 5
# daily caps keep a code from being guessed at for long. Counted per caller first, so one caller cannot
# use up a number's codes and keep its owner out
OTP_PER_DAY = 10  # codes one caller can ask for one number in a day
OTP_PER_DAY_ALL = 100  # codes all callers together can ask for one number in a day
VERIFY_PER_CALLER = 300  # tries at a code by one caller in ten minutes; many phones can share an address


def _otp_hash(config: Config, mobile: str, code: str) -> str:
    return keyed_hash(config.secret_key, f"otp:{mobile}:{code}")


@router.post("/otp")
def request_otp(body: OtpRequest, request: Request, db: Session = Depends(get_db), config: Config = Depends(get_config)):
    limiter, ip = request.app.state.limiter, client_ip(request)
    limiter.hit(db, f"otp-ip:{ip}", 30, 600)
    # counted per caller too, so one person cannot use up a number's codes and keep its owner out
    limiter.hit(db, f"otp:{ip}:{body.mobile}", OTP_PER_CALLER, 600)
    limiter.hit(db, f"otp-day:{ip}:{body.mobile}", OTP_PER_DAY, 86_400)
    limiter.hit(db, f"otp-day:{body.mobile}", OTP_PER_DAY_ALL, 86_400)
    now = clock.now_ms()
    db.query(OtpCode).filter(OtpCode.created_at < now - 24 * 3_600_000).delete()
    recent = db.scalar(
        select(func.count()).select_from(OtpCode).where(OtpCode.mobile == body.mobile, OtpCode.created_at > now - OTP_WINDOW_MS)
    )
    if recent >= OTP_PER_NUMBER:
        raise ApiError(429, "too_many", "Too many codes asked for this number. Wait a few minutes.")

    if config.demo_mode:
        code = config.demo_otp
    else:
        code = f"{secrets.randbelow(1_000_000):06d}"
        if not sms.send_otp(config, body.mobile, code):
            raise ApiError(503, "no_sms", "SMS is not set up yet, so a code cannot be sent.")

    db.execute(update(OtpCode).where(OtpCode.mobile == body.mobile).values(used=True))  # only the newest code works
    db.add(OtpCode(mobile=body.mobile, code_hash=_otp_hash(config, body.mobile, code), expires_at=now + OTP_LIFE_MS, created_at=now))
    db.commit()
    return {"sent": True, "demoCode": code} if config.demo_mode else {"sent": True}


@router.post("/verify")
def verify_otp(body: OtpVerify, request: Request, db: Session = Depends(get_db), config: Config = Depends(get_config)):
    request.app.state.limiter.hit(db, f"otp-try:{client_ip(request)}", VERIFY_PER_CALLER, 600)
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
    token = start_session(db, config, account, body.device)
    db.commit()
    return {"token": token, "user": user_json(account)}


@router.post("/staff")
def staff_login(body: StaffLogin, request: Request, db: Session = Depends(get_db), config: Config = Depends(get_config)):
    limiter, ip = request.app.state.limiter, client_ip(request)
    login_id = body.loginId.strip().upper()
    # A caller who keeps guessing is stopped quickly. The wider limit on the ID alone slows guessing
    # from many places, without letting a stranger lock the real person out with a few tries.
    keys = [(f"pw:{login_id}:{ip}", 8), (f"pw-id:{login_id}", 40), (f"pw-ip:{ip}", 30)]
    tries = [limiter.hit(db, key, limit, 900) for key, limit in keys]  # given back below if right

    account = db.scalar(select(Account).where(Account.login_id == login_id, Account.role.in_(("staff", "admin"))))
    right = verify_password(body.password, account.password_hash if account else None)
    if not (account and account.active and right):
        raise ApiError(401, "bad_login", "That ID and password do not match.")
    for hit in tries:
        limiter.release(db, hit)

    token = start_session(db, config, account, body.device)
    db.commit()
    return {"token": token, "user": user_json(account)}


@router.post("/demo")
def demo_login(body: DemoLogin, request: Request, db: Session = Depends(get_db), config: Config = Depends(get_config)):
    if not config.demo_mode:
        raise ApiError(404, "not_found", "Not found.")
    request.app.state.limiter.hit(db, f"demo:{client_ip(request)}", 120, 600)
    refresh_demo(db, config)
    if body.role == "pilgrim":
        device = device_hash(config, body.device)
        for _ in range(2):  # another sign-in may make the same records at the same moment
            account = guest_pilgrim(db, device) if device else demo_pilgrim(db)
            try:
                ensure_demo_pass(db, account)
                db.commit()
                break
            except IntegrityError:
                db.rollback()
    else:
        login_id = (DEMO_STAFF if body.role == "staff" else DEMO_ADMIN)["id"]
        account = db.scalar(select(Account).where(Account.login_id == login_id))
    token = start_session(db, config, account, body.device)
    db.commit()
    return {"token": token, "user": user_json(account)}


@router.post("/signout")
def sign_out(request: Request, db: Session = Depends(get_db)):
    token = bearer(request)
    if token:
        db.query(LoginSession).filter(LoginSession.token_hash == token_hash(token)).delete()
        db.commit()
    return {"ok": True}
