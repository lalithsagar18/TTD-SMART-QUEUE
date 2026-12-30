"""Checks a "Sign in with Google" credential: a short-lived token Google signs for one web client."""

from __future__ import annotations

import jwt
from jwt import PyJWKClient

CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs"
ISSUERS = ["accounts.google.com", "https://accounts.google.com"]
# Google changes its keys now and then: they are kept for an hour, and fetched again for one not yet seen
_keys = PyJWKClient(CERTS_URL, cache_keys=True, lifespan=3600, timeout=8)


class NotGoogle(Exception):
    """The credential is not one Google signed for this site, or it has run out."""


class GoogleDown(Exception):
    """Google's public keys could not be fetched, so nothing can be checked just now."""


def signing_key(token: str):
    """The Google key this token says it was signed with. Tests put their own key here."""
    return _keys.get_signing_key_from_jwt(token).key


def claims_of(token: str, client_id: str) -> dict:
    """What Google says about the person, once the token is proven to be Google's and meant for this site."""
    try:
        claims = jwt.decode(
            token,
            signing_key(token),
            algorithms=["RS256"],
            audience=client_id,
            issuer=ISSUERS,
            leeway=30,
            options={"require": ["aud", "exp", "iat", "iss", "sub"]},
        )
    except jwt.PyJWKClientConnectionError as error:
        raise GoogleDown from error
    except jwt.PyJWTError as error:
        raise NotGoogle from error
    if claims.get("email_verified") not in (True, "true") or not claims.get("email"):
        raise NotGoogle
    return claims
