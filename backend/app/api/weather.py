"""The weather on the hill, from Open-Meteo (free, no key). Nothing about any visitor goes with the request."""

from __future__ import annotations

import json
import logging
import threading
import time
import urllib.request

from fastapi import APIRouter

from ..errors import ApiError

router = APIRouter(prefix="/api", tags=["weather"])
log = logging.getLogger("ttdsq")

# Tirumala, on the hill; twelve hours ahead, on India's clock
URL = (
    "https://api.open-meteo.com/v1/forecast?latitude=13.6833&longitude=79.3474&timezone=Asia%2FKolkata"
    "&current=temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m"
    "&hourly=temperature_2m,precipitation_probability,weather_code&forecast_hours=12"
)
FRESH_S = 15 * 60  # asked again after this long
OLD_S = 3 * 3600  # and no longer shown after this long

_fetching = threading.Lock()
_kept: dict = {"data": None, "at": None, "tried": None}


def fetch() -> dict:
    with urllib.request.urlopen(URL, timeout=4) as reply:
        return json.load(reply)


def shape(raw: dict) -> dict:
    now, hours = raw["current"], raw["hourly"]
    columns = (hours["time"], hours["temperature_2m"], hours["precipitation_probability"], hours["weather_code"])
    return {
        "temp": now["temperature_2m"],
        "humidity": now["relative_humidity_2m"],
        "rain": now["precipitation"],
        "wind": now["wind_speed_10m"],
        "code": now["weather_code"],
        "hours": [{"at": at, "temp": temp, "rainChance": rain, "code": code} for at, temp, rain, code in zip(*columns)],
    }


def _refresh() -> None:
    now = time.monotonic()
    fresh = _kept["at"] is not None and now - _kept["at"] <= FRESH_S
    if fresh or (_kept["tried"] is not None and now - _kept["tried"] <= 60):  # after a failure, not for a minute
        return
    _kept["tried"] = now
    try:
        _kept.update(data=shape(fetch()), at=now)
    except Exception as error:  # no network, or an answer in another shape
        log.warning("The weather could not be fetched: %s", error)


@router.get("/weather")
def weather():
    # with nothing kept yet, wait for whoever is fetching; otherwise answer with what there is meanwhile
    mine = _fetching.acquire(timeout=6) if _kept["data"] is None else _fetching.acquire(blocking=False)
    if mine:
        try:
            _refresh()
        finally:
            _fetching.release()
    if _kept["data"] is None or time.monotonic() - _kept["at"] > OLD_S:
        raise ApiError(503, "no_weather", "The weather is not available just now.")
    return _kept["data"]
