"""Sends sign-in codes through a Twilio-compatible SMS account.

Sending to Indian numbers also needs DLT sender registration with the provider.
Without an account set up, pilgrim sign-in works in demo mode only.
"""

from __future__ import annotations

import base64
import logging
import urllib.parse
import urllib.request

from .config import Config

log = logging.getLogger("ttdsq")


def send_otp(config: Config, mobile: str, code: str) -> bool:
    """Send `code` to `mobile`. Return False if it could not be sent."""
    if not (config.sms_account and config.sms_token and config.sms_sender):
        return False
    body = urllib.parse.urlencode(
        {"To": f"+91{mobile}", "From": config.sms_sender, "Body": f"{code} is your TTD Smart Queue code. It works for 5 minutes."}
    ).encode()
    login = base64.b64encode(f"{config.sms_account}:{config.sms_token}".encode()).decode()
    request = urllib.request.Request(
        f"https://api.twilio.com/2010-04-01/Accounts/{urllib.parse.quote(config.sms_account)}/Messages.json",
        data=body,
        headers={"Authorization": f"Basic {login}"},
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as reply:
            return 200 <= reply.status < 300
    except OSError as error:  # no network, or the provider refused
        log.warning("Could not send a sign-in code: %s", type(error).__name__)
        return False
