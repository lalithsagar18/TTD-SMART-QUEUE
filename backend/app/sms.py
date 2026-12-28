"""Where a real SMS provider plugs in.

Sending OTPs to Indian numbers needs a paid provider and DLT sender registration.
Until one is set up here, pilgrim sign-in works in demo mode only.
"""

from __future__ import annotations


def send_otp(mobile: str, code: str) -> bool:
    """Send `code` to `mobile`. Return False if it could not be sent."""
    return False
