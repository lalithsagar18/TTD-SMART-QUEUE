"""Sign-in codes by SMS, through Twilio.

With an account SID and auth token, Twilio Verify makes the code, texts it and checks it with its own
templates, so no DLT registration is needed here. The Verify service is the one TWILIO_VERIFY_SERVICE_SID
names; left unset, the app finds the one it made before, or makes it. A trial account reaches only the numbers
its owner has verified there. With TWILIO_FROM and no service named, real mode texts its own code instead, and
sending that to Indian numbers needs DLT sender registration. With no account, pilgrim sign-in by mobile works
in demo mode only.
"""

from __future__ import annotations

import base64
import json
import logging
import urllib.error
import urllib.parse
import urllib.request

from .config import Config

log = logging.getLogger("ttdsq")

SERVICES = "https://verify.twilio.com/v2/Services"
SERVICE_NAME = "TTD Smart Queue"  # the Verify service the app makes. The text message carries this name
_own_service: dict[str, str] = {}  # account SID -> that service's SID, so it is looked up once per process


class NotVerified(Exception):
    """A trial account may only text numbers its owner has verified."""


class TooMany(Exception):
    """Twilio has sent this number as many codes as it will for now."""


class Gone(Exception):
    """Twilio no longer holds a code for this number: used, run out, or tried too often."""


class Failed(Exception):
    """Twilio could not be reached, or refused for another reason."""


class Rejected(Failed):
    """Twilio turned the account itself away: a wrong account SID or auth token."""


def _call(config: Config, url: str, fields: dict[str, str] | None = None) -> bytes:
    """One request to Twilio: a POST of `fields`, or a GET when there are none."""
    login = base64.b64encode(f"{config.sms_account}:{config.sms_token}".encode()).decode()
    data = None if fields is None else urllib.parse.urlencode(fields).encode()
    request = urllib.request.Request(url, data=data, headers={"Authorization": f"Basic {login}"})
    with urllib.request.urlopen(request, timeout=10) as reply:
        return reply.read()


def _service(config: Config) -> str:
    """The Verify service to use: the one named in the settings, or else the app's own, made on first need."""
    if config.sms_verify_service:
        return config.sms_verify_service
    if config.sms_account not in _own_service:
        listed = json.loads(_call(config, f"{SERVICES}?PageSize=100"))["services"]
        ours = [service for service in listed if service["friendly_name"] == SERVICE_NAME]
        if ours:  # the oldest, so every server picks the same one if two were ever made at once
            service = min(ours, key=lambda service: service["date_created"])
        else:
            service = json.loads(_call(config, SERVICES, {"FriendlyName": SERVICE_NAME, "CodeLength": "6"}))
        _own_service[config.sms_account] = service["sid"]
    return _own_service[config.sms_account]


def _verify(config: Config, action: str, fields: dict[str, str]) -> bytes:
    return _call(config, f"{SERVICES}/{urllib.parse.quote(_service(config))}/{action}", fields)


def _reason(error: urllib.error.HTTPError) -> tuple[int, str]:
    """Twilio's own error number and words, when it sent any."""
    try:
        body = json.loads(error.read())
        return int(body.get("code") or 0), str(body.get("message") or "")
    except (ValueError, TypeError, AttributeError, OSError):
        return 0, ""


def start_verification(config: Config, mobile: str) -> None:
    """Have Twilio text a code to `mobile`."""
    try:
        _verify(config, "Verifications", {"To": f"+91{mobile}", "Channel": "sms"})
    except urllib.error.HTTPError as error:
        number, words = _reason(error)
        # Twilio's numbers tell what is wrong; the phone number itself stays out of the log
        log.warning("Twilio did not send a sign-in code: HTTP %s, error %s", error.code, number)
        if number == 21608 or "unverified" in words.lower():
            raise NotVerified from error
        if number == 60203:
            raise TooMany from error
        if error.code == 401:
            raise Rejected from error
        raise Failed from error
    except (OSError, ValueError, KeyError, TypeError) as error:
        log.warning("Could not send a sign-in code: %s", type(error).__name__)
        raise Failed from error


def check_verification(config: Config, mobile: str, code: str) -> bool:
    """Whether `code` is the one Twilio texted to `mobile`."""
    try:
        return json.loads(_verify(config, "VerificationCheck", {"To": f"+91{mobile}", "Code": code})).get("status") == "approved"
    except urllib.error.HTTPError as error:
        number, _ = _reason(error)
        if error.code == 404 or number == 60202:
            raise Gone from error
        log.warning("Twilio did not check a sign-in code: HTTP %s, error %s", error.code, number)
        raise Failed from error
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as error:
        log.warning("Could not check a sign-in code: %s", type(error).__name__)
        raise Failed from error


def send_otp(config: Config, mobile: str, code: str) -> bool:
    """Text our own `code` to `mobile` from TWILIO_FROM. Return False if it could not be sent."""
    if not (config.sms_account and config.sms_token and config.sms_sender):
        return False
    url = f"https://api.twilio.com/2010-04-01/Accounts/{urllib.parse.quote(config.sms_account)}/Messages.json"
    body = f"{code} is your TTD Smart Queue code. It works for 5 minutes."
    try:
        _call(config, url, {"To": f"+91{mobile}", "From": config.sms_sender, "Body": body})
        return True
    except OSError as error:  # no network, or the provider refused
        log.warning("Could not send a sign-in code: %s", type(error).__name__)
        return False
