"""Passwords, sign-in tokens, OTP hashes and the signatures on passes and family links."""

from __future__ import annotations

import base64
import datetime as dt
import hashlib
import hmac
import secrets
from functools import lru_cache

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature, encode_dss_signature

_N, _R, _P = 2**14, 8, 1
# the number of points on the P-256 curve; a private key is a number below it
_CURVE_ORDER = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551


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


# ---------- passes ----------
#
# A pass QR is signed with a private key that never leaves the server. Gate phones hold only the
# public half, so they can tell a real pass from a made-up one even with no network.


@lru_cache(maxsize=4)
def _pass_key(secret: str) -> ec.EllipticCurvePrivateKey:
    # made from the server's secret, so there is no second secret to keep
    seed = hmac.new(secret.encode(), b"ttd pass signing key", hashlib.sha512).digest()
    return ec.derive_private_key(int.from_bytes(seed, "big") % (_CURVE_ORDER - 1) + 1, ec.SECP256R1())


def public_key(secret: str) -> str:
    """The half a gate phone needs, as base64 of the standard (SPKI) form browsers read."""
    der = _pass_key(secret).public_key().public_bytes(serialization.Encoding.DER, serialization.PublicFormat.SubjectPublicKeyInfo)
    return base64.b64encode(der).decode()


@lru_cache(maxsize=4096)
def sign(secret: str, text: str) -> str:
    """Capital letters and digits only, so it fits the compact kind of QR code."""
    # deterministic, so a pass shows the same picture every time
    der = _pass_key(secret).sign(text.encode(), ec.ECDSA(hashes.SHA256(), deterministic_signing=True))
    r, s = decode_dss_signature(der)
    return base64.b32encode(r.to_bytes(32, "big") + s.to_bytes(32, "big")).decode().rstrip("=")


def signed_by_us(secret: str, text: str, signature: str) -> bool:
    try:
        raw = base64.b32decode(signature + "=" * (-len(signature) % 8))
        if len(raw) != 64:
            return False
        der = encode_dss_signature(int.from_bytes(raw[:32], "big"), int.from_bytes(raw[32:], "big"))
        _pass_key(secret).public_key().verify(der, text.encode(), ec.ECDSA(hashes.SHA256()))
    except (InvalidSignature, ValueError):
        return False
    return True


def qr_value(secret: str, code: str, day: dt.date, hour: int, people: int, compartment: int) -> str:
    body = f"TTDSQ2:{code}:{day:%Y%m%d}:{hour}:{people}:{compartment}"
    return f"{body}:{sign(secret, body)}"


def family_key(secret: str, member_id: str) -> str:
    """The private part of a family member's check-in link. Removing the member ends the link."""
    return f"{member_id}.{keyed_hash(secret, f'family:{member_id}')[:20]}"
