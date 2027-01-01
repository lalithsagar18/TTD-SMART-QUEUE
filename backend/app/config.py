"""Settings, read from the environment and from backend/.env when it exists."""

from __future__ import annotations

import hashlib
import hmac
import os
import secrets
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = BACKEND_DIR / "data"
DEFAULT_DIST = BACKEND_DIR.parent / "frontend" / "dist"


@dataclass(frozen=True)
class Config:
    database_url: str
    secret_key: str
    demo_mode: bool = False
    demo_otp: str = "108108"
    initial_admin_password: str = ""
    initial_staff_password: str = ""
    frontend_dist: Path = DEFAULT_DIST
    pilgrim_session_hours: int = 24 * 7
    worker_session_hours: int = 12
    proxy_hops: int = 0  # proxies in front of the server that add the caller's address
    # a Twilio-compatible SMS account. Without it, real mode cannot send sign-in codes
    sms_account: str = ""
    sms_token: str = ""
    sms_sender: str = ""
    # a Twilio Verify service of your own. Left unset, the app makes one when it first needs it
    sms_verify_service: str = ""
    sms_daily_max: int = 30  # texts a day for everyone together, since each one costs money
    # the AI helper (Claude). Off without a key, and the built-in rules answer instead
    helper_on: bool = False
    helper_model: str = "claude-opus-5-6"
    helper_daily_limit: int = 200  # answers a day, for everyone together
    api_docs: bool = False  # the interactive API pages at /api/docs
    google_client_id: str = ""  # "Sign in with Google" for pilgrims. Off without it

    @property
    def texting(self) -> bool:
        """Whether Twilio makes and texts the sign-in codes, in demo mode too. A sender of our own with no
        Verify service named means the site's own codes are texted instead."""
        return bool(self.sms_account and self.sms_token and (self.sms_verify_service or not self.sms_sender))


def _flag(name: str) -> bool:
    return os.getenv(name, "").strip().lower() in {"1", "true", "yes", "on"}


def _helper_on() -> bool:
    """HELPER_AI turns it on or off; left unset, it is on when there is a key to use."""
    if os.getenv("HELPER_AI", "").strip():
        return _flag("HELPER_AI")
    return any(os.getenv(name, "").strip() for name in ("ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN", "ANTHROPIC_PROFILE"))


def database_url_from_env() -> str:
    load_dotenv(BACKEND_DIR / ".env")
    raw = os.getenv("DATABASE_URL", "").strip()
    if not raw:
        if os.getenv("VERCEL"):  # no disk that lasts there, so SQLite cannot work
            raise RuntimeError("Connect a Postgres database: DATABASE_URL is not set.")
        DATA_DIR.mkdir(exist_ok=True)
        return f"sqlite:///{(DATA_DIR / 'ttd.db').as_posix()}"
    # many hosts hand out "postgres://", which SQLAlchemy does not accept
    if raw.startswith("postgres://"):
        return "postgresql://" + raw[len("postgres://") :]
    return raw


def _secret_key(demo_mode: bool, database_url: str) -> str:
    key = os.getenv("SECRET_KEY", "").strip()
    if key:
        if len(key) < 32:
            raise RuntimeError("SECRET_KEY must be at least 32 characters long.")
        return key
    if not demo_mode:
        raise RuntimeError("Set SECRET_KEY (32 or more characters). Only demo mode makes one up by itself.")
    if not database_url.startswith("sqlite"):
        # a hosted demo may have no disk to keep a key on. Make one from the database address, which
        # holds a secret password and is the same every time the server starts
        return hmac.new(database_url.encode(), b"ttd-smart-queue signing key", hashlib.sha256).hexdigest()
    # demo mode on one machine: keep one on disk so passes stay valid after a restart
    DATA_DIR.mkdir(exist_ok=True)
    path = DATA_DIR / "secret.key"
    if not path.exists():
        path.write_text(secrets.token_hex(32), encoding="ascii")
    return path.read_text(encoding="ascii").strip()


def load_config() -> Config:
    load_dotenv(BACKEND_DIR / ".env")
    demo_mode = _flag("DEMO_MODE")
    dist = os.getenv("FRONTEND_DIST", "").strip()
    database_url = database_url_from_env()
    hops = os.getenv("TRUSTED_PROXY_HOPS", "").strip() or ("1" if os.getenv("VERCEL") else "0")
    return Config(
        database_url=database_url,
        secret_key=_secret_key(demo_mode, database_url),
        demo_mode=demo_mode,
        initial_admin_password=os.getenv("INITIAL_ADMIN_PASSWORD", ""),
        initial_staff_password=os.getenv("INITIAL_STAFF_PASSWORD", ""),
        frontend_dist=Path(dist) if dist else DEFAULT_DIST,
        proxy_hops=int(hops),
        sms_account=os.getenv("TWILIO_ACCOUNT_SID", "").strip(),
        sms_token=os.getenv("TWILIO_AUTH_TOKEN", "").strip(),
        sms_sender=os.getenv("TWILIO_FROM", "").strip(),
        sms_verify_service=os.getenv("TWILIO_VERIFY_SERVICE_SID", "").strip(),
        sms_daily_max=int(os.getenv("SMS_DAILY_MAX", "").strip() or "30"),
        helper_on=_helper_on(),
        helper_model=os.getenv("HELPER_MODEL", "").strip() or "claude-opus-5-6",
        helper_daily_limit=int(os.getenv("HELPER_DAILY_LIMIT", "").strip() or "200"),
        api_docs=_flag("API_DOCS"),
        google_client_id=os.getenv("GOOGLE_CLIENT_ID", "").strip(),
    )
