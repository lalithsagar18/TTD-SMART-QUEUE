"""Time. Darshan days and slots are in India time, whatever zone the server is in."""

from __future__ import annotations

import time
from datetime import date, datetime, timedelta, timezone

IST = timezone(timedelta(hours=5, minutes=30))  # India has no daylight saving


def now_ms() -> int:
    return int(time.time() * 1000)


def now_ist() -> datetime:
    return datetime.now(IST)


def today() -> date:
    return now_ist().date()


def start_of_day_ms(day: date) -> int:
    return int(datetime(day.year, day.month, day.day, tzinfo=IST).timestamp() * 1000)
