"""Sign-in: Google or OTP for pilgrims, ID and password for staff and the control room."""

from __future__ import annotations

import hmac
import secrets
import unicodedata

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .. import clock, google_auth, sms
from ..config import Config
from ..deps import bearer, client_ip, device_hash, get_config, get_db, start_session
from ..errors import ApiError
from ..models import Account, LoginSession, OtpCode
from ..schemas import REORDERING, DemoLogin, GoogleLogin, OtpRequest, OtpVerify, StaffLogin
from ..security import keyed_hash, token_hash, verify_password
from ..seed import DEMO_ADMIN, DEMO_PILGRIM, DEMO_STAFF, demo_pilgrim, ensure_demo_pass, guest_pilgrim, refresh_demo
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
GOOGLE_PER_CALLER = 60  # Google sign-ins one caller can try in ten minutes
TEXTED = "twilio"  # kept in place of a code's hash: Twilio made that code and holds it


def _otp_hash(config: Config, mobile: str, code: str) -> str:
    return keyed_hash(config.secret_key, f"otp:{mobile}:{code}")


def _text_code(request: Request, db: Session, config: Config, mobile: str) -> bool:
    """Have Twilio text `mobile` a code, within what the site will send in a day. False if Twilio turned
    the account away on a demo, which can then put its code on screen."""
    limiter = request.app.state.limiter
    try:
        spent = limiter.hit(db, "sms-day", config.sms_daily_max, 86_400)  # everyone together
    except ApiError:
        raise ApiError(429, "sms_limit", "No more codes can be texted today. Use Continue with Google instead.")
    failed = ApiError(503, "sms_failed", "The SMS could not be sent. Try again in a moment.")
    try:
        sms.start_verification(config, mobile)
        return True
    except sms.Rejected:
        refusal = None if config.demo_mode else failed  # a wrong key must not lock a demo's visitors out
    except sms.NotVerified:
        refusal = ApiError(403, "sms_unverified", "This demo can only text numbers its owner has verified. Use Continue with Google instead.")
    except sms.TooMany:
        refusal = ApiError(429, "too_many", "Too many codes asked for this number. Wait a few minutes.")
    except sms.Failed:
        refusal = failed
    limiter.release(db, spent)  # nothing was sent, so it does not count against the day
    if refusal:
        raise refusal
    return False


@router.post("/otp")
def request_otp(body: OtpRequest, request: Request, db: Session = Depends(get_db), config: Config = Depends(get_config)):
    limiter, ip = request.app.state.limiter, client_ip(request)
    limiter.hit(db, f"otp-ip:{ip}", 30, 600)
    # counted per caller too, so one person cannot use up a number's codes and keep its owner out
    limiter.hit(db, f"otp:{ip}:{body.mobile}", OTP_PER_CALLER, 600)
    limiter.hit(db, f"otp-day:{ip}:{body.mobile}", OTP_PER_DAY, 86_400)
    limiter.hit(db, f"otp-day:{body.mobile}", OTP_PER_DAY_ALL, 86_400)
    now = clock.now_ms()
    recent = db.scalar(
        select(func.count()).select_from(OtpCode).where(OtpCode.mobile == body.mobile, OtpCode.created_at > now - OTP_WINDOW_MS)
    )
    if recent >= OTP_PER_NUMBER:
        raise ApiError(429, "too_many", "Too many codes asked for this number. Wait a few minutes.")

    shown = ""  # the code, when it is put on screen instead of being sent
    # the sample number is nobody's to text: in demo mode its code is always on screen
    textable = config.texting and not (config.demo_mode and body.mobile == DEMO_PILGRIM["id"])
    if textable and _text_code(request, db, config, body.mobile):
        code_hash = TEXTED
    elif config.demo_mode:
        shown = config.demo_otp
        code_hash = _otp_hash(config, body.mobile, shown)
    else:
        code = f"{secrets.randbelow(1_000_000):06d}"
        if not sms.send_otp(config, body.mobile, code):
            raise ApiError(503, "no_sms", "SMS is not set up yet, so a code cannot be sent.")
        code_hash = _otp_hash(config, body.mobile, code)

    db.query(OtpCode).filter(OtpCode.created_at < now - 24 * 3_600_000).delete()
    db.execute(update(OtpCode).where(OtpCode.mobile == body.mobile).values(used=True))  # only the newest code works
    db.add(OtpCode(mobile=body.mobile, code_hash=code_hash, expires_at=now + OTP_LIFE_MS, created_at=now))
    db.commit()
    return {"sent": True, "demoCode": shown} if shown else {"sent": True}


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
    if row.code_hash == TEXTED:
        try:
            right = sms.check_verification(config, body.mobile, body.code)
        except sms.Gone:
            raise ApiError(401, "otp_expired", "That code has expired. Ask for a new one.")
        except sms.Failed:
            raise ApiError(503, "sms_check", "The code could not be checked just now. Try again in a moment.")
        if right:
            # Twilio forgets a code once it passes, and a first sign-in sends it twice (again with the name)
            db.execute(update(OtpCode).where(OtpCode.id == row.id).values(code_hash=_otp_hash(config, body.mobile, body.code)))
            db.commit()
    else:
        right = hmac.compare_digest(row.code_hash, _otp_hash(config, body.mobile, body.code))
    if not right:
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


def _display_name(claims: dict) -> str:
    """A name for the screens from Google's, without characters that disguise text."""
    for raw in (claims.get("name"), claims.get("given_name"), claims["email"].split("@")[0]):
        kept = (" " if c in REORDERING or unicodedata.category(c) in ("Cc", "Cs") else c for c in str(raw or ""))
        name = " ".join("".join(kept).split())[:60]
        if name:
            return name
    return "Pilgrim"


@router.post("/google")
def google_login(body: GoogleLogin, request: Request, db: Session = Depends(get_db), config: Config = Depends(get_config)):
    """Continue with Google, for pilgrims. The first time makes their account."""
    if not config.google_client_id:
        raise ApiError(404, "google_off", "Google sign-in is not set up on this site.")
    limiter = request.app.state.limiter
    limiter.hit(db, f"google:{client_ip(request)}", GOOGLE_PER_CALLER, 600)
    if config.demo_mode:
        refresh_demo(db, config)  # also deletes demo accounts older than two days, as the sign-in page says
    refused = ApiError(401, "google_refused", "Google sign-in did not go through. Try again.")
    try:
        claims = google_auth.claims_of(body.credential, config.google_client_id)
    except google_auth.GoogleDown:
        raise ApiError(503, "google_down", "Google could not be reached. Try again.")
    except google_auth.NotGoogle:
        raise refused
    # each credential signs in once, so one caught on the way cannot be used again while it lasts
    try:
        limiter.hit(db, f"google-once:{token_hash(body.credential)}", 1, 3600)
    except ApiError:
        raise refused

    sub, email = str(claims["sub"])[:64], str(claims["email"])[:254]
    account = db.scalar(select(Account).where(Account.google_sub == sub))
    if account is None:
        account = Account(role="pilgrim", google_sub=sub, email=email, name=_display_name(claims))
        db.add(account)
        try:
            db.flush()
        except IntegrityError:  # the same person signed in twice at once
            db.rollback()
            account = db.scalar(select(Account).where(Account.google_sub == sub))
            if account is None:
                raise ApiError(409, "try_again", "That did not go through. Try again.")
    else:
        account.email = email
    if not account.active or account.role != "pilgrim":
        raise ApiError(403, "forbidden", "This account cannot sign in.")

    token = start_session(db, config, account, body.device)
    db.commit()
    user = user_json(account)
    picture = str(claims.get("picture", ""))
    if picture.startswith("https://") and len(picture) <= 500:
        user["picture"] = picture  # shown by the browser only, never kept here
    return {"token": token, "user": user}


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
