"""Settings, read from the environment and from backend/.env when it exists."""

from __future__ import annotations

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


def _flag(name: str) -> bool:
    return os.getenv(name, "").strip().lower() in {"1", "true", "yes", "on"}


def database_url_from_env() -> str:
    load_dotenv(BACKEND_DIR / ".env")
    raw = os.getenv("DATABASE_URL", "").strip()
    if not raw:
        DATA_DIR.mkdir(exist_ok=True)
        return f"sqlite:///{(DATA_DIR / 'ttd.db').as_posix()}"
    # many hosts hand out "postgres://", which SQLAlchemy does not accept
    if raw.startswith("postgres://"):
        return "postgresql://" + raw[len("postgres://") :]
    return raw


def _secret_key(demo_mode: bool) -> str:
    key = os.getenv("SECRET_KEY", "").strip()
    if key:
        if len(key) < 32:
            raise RuntimeError("SECRET_KEY must be at least 32 characters long.")
        return key
    if not demo_mode:
        raise RuntimeError("Set SECRET_KEY (32 or more characters). Only demo mode makes one up by itself.")
    # demo mode: keep one on disk so passes stay valid after a restart
    DATA_DIR.mkdir(exist_ok=True)
    path = DATA_DIR / "secret.key"
    if not path.exists():
        path.write_text(secrets.token_hex(32), encoding="ascii")
    return path.read_text(encoding="ascii").strip()


def load_config() -> Config:
    load_dotenv(BACKEND_DIR / ".env")
    demo_mode = _flag("DEMO_MODE")
    dist = os.getenv("FRONTEND_DIST", "").strip()
    return Config(
        database_url=database_url_from_env(),
        secret_key=_secret_key(demo_mode),
        demo_mode=demo_mode,
        initial_admin_password=os.getenv("INITIAL_ADMIN_PASSWORD", ""),
        initial_staff_password=os.getenv("INITIAL_STAFF_PASSWORD", ""),
        frontend_dist=Path(dist) if dist else DEFAULT_DIST,
        proxy_hops=int(os.getenv("TRUSTED_PROXY_HOPS", "").strip() or 0),
    )
