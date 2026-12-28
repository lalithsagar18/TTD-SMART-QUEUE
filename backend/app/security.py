"""Passwords, sign-in tokens, OTP hashes and pass signatures. Standard library only."""

from __future__ import annotations

import base64
import hashlib
import hmac
import secrets

_N, _R, _P = 2**14, 8, 1


def _scrypt(password: str, salt: bytes) -> bytes:
    return hashlib.scrypt(password.encode(), salt=salt, n=_N, r=_R, p=_P, dklen=32)


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    return f"scrypt${salt.hex()}${_scrypt(password, salt).hex()}"


def verify_password(password: str, stored: str | None) -> bool:
    """False for a missing hash, after doing the same work, so timing does not reveal which IDs exist."""
    try:
        _, salt, digest = (stored or "").split("$")
        return hmac.compare_digest(_scrypt(password, bytes.fromhex(salt)).hex(), digest)
    except ValueError:
        _scrypt(password, b"no-such-account!")
        return False


def new_token() -> str:
    return secrets.token_urlsafe(32)


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def keyed_hash(secret: str, value: str) -> str:
    return hmac.new(secret.encode(), value.encode(), hashlib.sha256).hexdigest()


def pass_signature(secret: str, code: str) -> str:
    """Capital letters and digits only, so it survives a case-insensitive reader."""
    digest = hmac.new(secret.encode(), f"pass:{code}".encode(), hashlib.sha256).digest()
    return base64.b32encode(digest).decode()[:16]


def qr_value(secret: str, code: str) -> str:
    return f"TTDSQ|{code}|{pass_signature(secret, code)}"
