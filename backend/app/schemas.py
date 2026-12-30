"""What the API accepts. Anything outside these limits is refused before it is looked at."""

from __future__ import annotations

import datetime as dt
import unicodedata
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator

Zone = Literal[
    "gate", "security", "complex", "lines", "mahadwaram", "temple", "laddu",
    "annaprasadam", "medical", "tonsure", "pushkarini", "footpath", "busstand",
]  # fmt: skip
Darshan = Literal["ssd", "special", "divya", "priority"]
Preset = Literal["water", "children", "compartments", "dress", "wheelchair", "patience"]
Mobile = Annotated[str, StringConstraints(pattern=r"^\d{10}$")]
# a random value the browser keeps. In the demo it keeps what one visitor types away from the others
Device = Annotated[str, StringConstraints(max_length=64, pattern=r"^[A-Za-z0-9-]*$")]
# characters that reorder text on screen, so a name could be made to read as something else
REORDERING = set("\u202a\u202b\u202c\u202d\u202e\u2066\u2067\u2068\u2069")


def readable(value: object) -> None:
    """Refuse control characters (a NUL breaks the database) and characters that disguise text."""
    if isinstance(value, str):
        for char in value:
            if char in REORDERING or (char not in "\n\t" and unicodedata.category(char) in ("Cc", "Cs")):
                raise ValueError("has characters that cannot be used")
    elif isinstance(value, list):
        for item in value:
            readable(item)


class Text(BaseModel):
    @field_validator("*", mode="after")
    @classmethod
    def printable(cls, value):
        readable(value)
        return value


class Body(Text):
    model_config = ConfigDict(str_strip_whitespace=True)


class OtpRequest(Body):
    mobile: Mobile


class OtpVerify(Body):
    mobile: Mobile
    code: Annotated[str, StringConstraints(pattern=r"^\d{6}$")]
    name: str = Field("", max_length=60)
    device: Device = ""


class StaffLogin(Text):  # not stripped: spaces may be part of a password
    loginId: str = Field(min_length=1, max_length=32)
    password: str = Field(min_length=1, max_length=128)
    device: Device = ""


class GoogleLogin(Body):
    credential: str = Field(min_length=20, max_length=4096)  # a token Google signed, from its button
    device: Device = ""


class DemoLogin(Body):
    role: Literal["pilgrim", "staff", "admin"]
    device: Device = ""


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


class MemberZoneIn(Body):
    zone: Zone


class CheckinIn(Body):
    zone: Zone | None = None
    help: bool = False


class MissingIn(Body):
    missing: bool


class SosIn(Body):
    kind: Literal["Medical", "Lost person", "Safety"]
    zone: Zone


# the choices on the feedback screen: free text here would reach every control room, the demo's included
FeedbackTag = Literal["Short wait", "Kind volunteers", "Clean compartments", "Drinking water", "Toilets", "Crowding"]


class FeedbackIn(Body):
    rating: int = Field(ge=1, le=5)
    tags: list[FeedbackTag] = Field(default_factory=list, max_length=8)
    comment: str = Field("", max_length=500)


class JourneyIn(Body):
    action: Literal["start", "reset", "complete"]


class VerifyIn(Body):
    code: str = Field(min_length=1, max_length=200)
    gate: Literal["Gate 1", "Gate 2", "Gate 3", "Gate 4"] = "Gate 1"
    confirmed: bool = False  # staff checked the photo ID for a typed code
    offlineAt: int | None = Field(None, ge=0)  # when a gate phone checked this with no network


class Turn(Body):
    who: Literal["me", "bot"]
    text: str = Field(min_length=1, max_length=800)


class Waits(Body):
    """The waits shown on the screen, in minutes, so the answer matches what the person sees."""

    ssd: int = Field(ge=0, le=5000)
    special: int = Field(ge=0, le=5000)
    divya: int = Field(ge=0, le=5000)
    priority: int = Field(ge=0, le=5000)


class HelperIn(Body):
    text: str = Field(min_length=1, max_length=300)
    lang: Literal["en", "te", "hi"] = "en"
    history: list[Turn] = Field(default_factory=list, max_length=6)
    waits: Waits | None = None


class AlertIn(Body):
    level: Literal["info", "warning", "critical"]
    title: str = Field(min_length=1, max_length=120)
    zone: Zone


class AlertPatch(Body):
    status: Literal["open", "handling", "resolved"] | None = None
    assignee: str | None = Field(None, max_length=60)  # null clears it


class AnnouncementIn(Body):
    text: str = Field("", max_length=160)
    preset: Preset | None = None

    @model_validator(mode="after")
    def one_of(self) -> AnnouncementIn:
        if bool(self.text) == bool(self.preset):
            raise ValueError("send either your own text or a ready-made message")
        return self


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
