"""The hill's weather: fetched at most once in a while, and left out when it cannot be had."""

from __future__ import annotations

import pytest

from app.api import weather

SAMPLE = {
    "current": {"temperature_2m": 22.4, "relative_humidity_2m": 81, "precipitation": 0.2, "wind_speed_10m": 9.5, "weather_code": 61},
    "hourly": {
        "time": ["2027-01-01T10:00", "2027-01-01T11:00"],
        "temperature_2m": [22.4, 23.1],
        "precipitation_probability": [70, 45],
        "weather_code": [61, 3],
    },
}


@pytest.fixture(autouse=True)
def nothing_kept(monkeypatch):
    monkeypatch.setattr(weather, "_kept", {"data": None, "at": None, "tried": None})


def test_weather_is_shaped_for_the_screens_and_fetched_once(client, monkeypatch):
    calls = []
    monkeypatch.setattr(weather, "fetch", lambda: calls.append(1) or SAMPLE)
    for _ in range(3):
        reply = client.get("/api/weather")
        assert reply.status_code == 200
    assert reply.json()["temp"] == 22.4 and reply.json()["hours"][1] == {"at": "2027-01-01T11:00", "temp": 23.1, "rainChance": 45, "code": 3}
    assert len(calls) == 1


def test_no_network_means_no_weather(client, monkeypatch):
    def down():
        raise OSError("no network")

    monkeypatch.setattr(weather, "fetch", down)
    assert client.get("/api/weather").json()["detail"]["code"] == "no_weather"
