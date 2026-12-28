"""What the API accepts. Anything outside these limits is refused before it is looked at."""

from __future__ import annotations

import datetime as dt
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Zone = Literal[
    "gate", "security", "complex", "lines", "mahadwaram", "temple", "laddu",
    "annaprasadam", "medical", "tonsure", "pushkarini", "footpath", "busstand",
]  # fmt: skip
Darshan = Literal["ssd", "special", "divya", "priority"]
Mobile = Annotated[str, StringConstraints(pattern=r"^\d{10}$")]


class Body(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)


class OtpRequest(Body):
    mobile: Mobile


class OtpVerify(Body):
    mobile: Mobile
    code: Annotated[str, StringConstraints(pattern=r"^\d{6}$")]
    name: str = Field("", max_length=60)


class StaffLogin(BaseModel):  # not stripped: spaces may be part of a password
    loginId: str = Field(min_length=1, max_length=32)
    password: str = Field(min_length=1, max_length=128)


class DemoLogin(Body):
    role: Literal["pilgrim", "staff", "admin"]


class PersonIn(Body):
    name: str = Field(min_length=1, max_length=60)
    age: int = Field(ge=1, le=120)
    gender: Literal["F", "M", "O"]


class BookingIn(Body):
    type: Darshan
    date: dt.date
    hour: int = Field(ge=0, le=23)
    people: list[PersonIn] = Field(min_length=1, max_length=6)


class MemberIn(Body):
    name: str = Field(min_length=1, max_length=60)
    relation: str = Field("", max_length=30)
    zone: Zone = "gate"


class MissingIn(Body):
    missing: bool


class SosIn(Body):
    kind: Literal["Medical", "Lost person", "Safety"]
    zone: Zone


class FeedbackIn(Body):
    rating: int = Field(ge=1, le=5)
    tags: list[Annotated[str, StringConstraints(max_length=40)]] = Field(default_factory=list, max_length=8)
    comment: str = Field("", max_length=500)


class JourneyIn(Body):
    action: Literal["start", "reset", "complete"]


class VerifyIn(Body):
    code: str = Field(min_length=1, max_length=120)
    gate: Literal["Gate 1", "Gate 2", "Gate 3", "Gate 4"] = "Gate 1"


class AlertIn(Body):
    level: Literal["info", "warning", "critical"]
    title: str = Field(min_length=1, max_length=120)
    zone: Zone


class AlertPatch(Body):
    status: Literal["open", "handling", "resolved"] | None = None
    assignee: str | None = Field(None, max_length=60)  # null clears it


class AnnouncementIn(Body):
    text: str = Field(min_length=1, max_length=160)


class Shares(Body):
    ssd: int = Field(ge=0, le=100)
    special: int = Field(ge=0, le=100)
    divya: int = Field(ge=0, le=100)
    priority: int = Field(ge=0, le=100)

    @model_validator(mode="after")
    def adds_up(self) -> Shares:
        if self.ssd + self.special + self.divya + self.priority != 100:
            raise ValueError("the four shares must add up to 100")
        return self


class SettingsPatch(Body):
    gatesOpen: int | None = Field(None, ge=1, le=6)
    throughput: int | None = Field(None, ge=2000, le=6000)
    arrivals: int | None = Field(None, ge=1500, le=7000)
    festival: bool | None = None
    shares: Shares | None = None
    demoCrowd: bool | None = None


class TeamPatch(Body):
    zone: Zone | None = None
    onDuty: bool | None = None
