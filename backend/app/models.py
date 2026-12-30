"""Tables. Timestamps are UTC milliseconds, the form the screens use."""

from __future__ import annotations

import datetime as dt
import secrets

from sqlalchemy import JSON, BigInteger, Boolean, Date, ForeignKey, Index, Integer, String, false, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .clock import now_ms
from .db import Base


def new_id() -> str:
    # random, so one record's id says nothing about another's
    return secrets.token_hex(8)


class Account(Base):
    __tablename__ = "accounts"
    __table_args__ = (Index("uq_accounts_google_sub", "google_sub", unique=True),)

    id: Mapped[str] = mapped_column(String(16), primary_key=True, default=new_id)
    role: Mapped[str] = mapped_column(String(10))  # pilgrim | staff | admin
    mobile: Mapped[str | None] = mapped_column(String(10), unique=True)  # pilgrims
    login_id: Mapped[str | None] = mapped_column(String(32), unique=True)  # staff, control room and demo guests
    name: Mapped[str] = mapped_column(String(60))
    password_hash: Mapped[str | None] = mapped_column(String(255))
    google_sub: Mapped[str | None] = mapped_column(String(64))  # Google's own id, for pilgrims who use it
    email: Mapped[str | None] = mapped_column(String(254))  # from Google, and only ever sent to its owner
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)


class OtpCode(Base):
    __tablename__ = "otp_codes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    mobile: Mapped[str] = mapped_column(String(10), index=True)
    code_hash: Mapped[str] = mapped_column(String(64))
    expires_at: Mapped[int] = mapped_column(BigInteger)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)


class LoginSession(Base):
    __tablename__ = "sessions"

    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)
    expires_at: Mapped[int] = mapped_column(BigInteger)
    # made while anyone could sign in as anyone, so it stops working if demo mode is turned off
    demo: Mapped[bool] = mapped_column(Boolean, default=False, server_default=false())
    device: Mapped[str | None] = mapped_column(String(16))  # demo mode: which browser signed in


class Booking(Base):
    __tablename__ = "bookings"
    __table_args__ = (
        # one pass per person per day, held by the database itself so two requests cannot race past it
        Index(
            "uq_one_pass_per_day",
            "account_id",
            "date",
            unique=True,
            sqlite_where=text("status != 'cancelled'"),
            postgresql_where=text("status != 'cancelled'"),
        ),
    )

    id: Mapped[str] = mapped_column(String(16), primary_key=True, default=new_id)
    code: Mapped[str] = mapped_column(String(12), unique=True)
    account_id: Mapped[str | None] = mapped_column(ForeignKey("accounts.id"), index=True)  # none for sample records
    type: Mapped[str] = mapped_column(String(10))
    date: Mapped[dt.date] = mapped_column(Date, index=True)
    hour: Mapped[int] = mapped_column(Integer)
    amount: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(10), index=True, default="booked")
    compartment: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)
    journey_start: Mapped[int | None] = mapped_column(BigInteger)
    journey_speed: Mapped[int] = mapped_column(Integer, default=1)  # above 1 only for demo journeys

    account: Mapped[Account | None] = relationship(lazy="joined")
    people: Mapped[list[BookingPerson]] = relationship(
        cascade="all, delete-orphan", order_by="BookingPerson.position", lazy="selectin"
    )


class BookingPerson(Base):
    __tablename__ = "booking_people"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    booking_id: Mapped[str] = mapped_column(ForeignKey("bookings.id", ondelete="CASCADE"), index=True)
    position: Mapped[int] = mapped_column(Integer)
    name: Mapped[str] = mapped_column(String(60))
    age: Mapped[int] = mapped_column(Integer)
    gender: Mapped[str] = mapped_column(String(1))


class SlotUsage(Base):
    """How many places of one darshan slot are taken. Updated in a single statement."""

    __tablename__ = "slot_usage"

    date: Mapped[dt.date] = mapped_column(Date, primary_key=True)
    hour: Mapped[int] = mapped_column(Integer, primary_key=True)
    type: Mapped[str] = mapped_column(String(10), primary_key=True)
    booked: Mapped[int] = mapped_column(Integer, default=0)


class Alert(Base):
    __tablename__ = "alerts"

    id: Mapped[str] = mapped_column(String(16), primary_key=True, default=new_id)
    level: Mapped[str] = mapped_column(String(10))
    title: Mapped[str] = mapped_column(String(160))
    zone: Mapped[str] = mapped_column(String(20))
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, index=True)
    status: Mapped[str] = mapped_column(String(10), default="open")
    source: Mapped[str] = mapped_column(String(10))
    assignee: Mapped[str | None] = mapped_column(String(60))
    # for alerts the system writes itself, so screens can say them in the reader's language
    code: Mapped[str | None] = mapped_column(String(20))
    subject: Mapped[str | None] = mapped_column(String(60))
    device: Mapped[str | None] = mapped_column(String(16))  # demo mode: typed by the visitor on this browser


class Announcement(Base):
    __tablename__ = "announcements"

    id: Mapped[str] = mapped_column(String(16), primary_key=True, default=new_id)
    text: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, index=True)
    preset: Mapped[str | None] = mapped_column(String(20))  # a ready-made message, known in every language
    text_te: Mapped[str | None] = mapped_column(String(400))
    text_hi: Mapped[str | None] = mapped_column(String(400))
    device: Mapped[str | None] = mapped_column(String(16))


class Scan(Base):
    __tablename__ = "scans"

    id: Mapped[str] = mapped_column(String(16), primary_key=True, default=new_id)
    code: Mapped[str] = mapped_column(String(40))
    at: Mapped[int] = mapped_column(BigInteger, default=now_ms, index=True)
    ok: Mapped[bool] = mapped_column(Boolean)
    note: Mapped[str] = mapped_column(String(200))
    gate: Mapped[str] = mapped_column(String(20))
    staff_id: Mapped[str | None] = mapped_column(ForeignKey("accounts.id"))
    reason: Mapped[str | None] = mapped_column(String(20))
    params: Mapped[dict | None] = mapped_column(JSON)


class FamilyMember(Base):
    __tablename__ = "family_members"

    id: Mapped[str] = mapped_column(String(16), primary_key=True, default=new_id)
    account_id: Mapped[str] = mapped_column(ForeignKey("accounts.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(60))
    relation: Mapped[str] = mapped_column(String(30), default="")
    zone: Mapped[str] = mapped_column(String(20), default="gate")
    missing: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms)
    seen_at: Mapped[int | None] = mapped_column(BigInteger)  # when the place was last reported


class StaffDuty(Base):
    """Who is where on the hill, as the control room sees it."""

    __tablename__ = "staff_duties"

    id: Mapped[str] = mapped_column(String(16), primary_key=True, default=new_id)
    name: Mapped[str] = mapped_column(String(60))
    duty: Mapped[str] = mapped_column(String(60))
    zone: Mapped[str] = mapped_column(String(20))
    on_duty: Mapped[bool] = mapped_column(Boolean, default=True)
    position: Mapped[int] = mapped_column(Integer, default=0)


class Feedback(Base):
    __tablename__ = "feedback"

    id: Mapped[str] = mapped_column(String(16), primary_key=True, default=new_id)
    account_id: Mapped[str | None] = mapped_column(ForeignKey("accounts.id", ondelete="SET NULL"))
    rating: Mapped[int] = mapped_column(Integer)
    tags: Mapped[list] = mapped_column(JSON, default=list)
    comment: Mapped[str] = mapped_column(String(500), default="")
    created_at: Mapped[int] = mapped_column(BigInteger, default=now_ms, index=True)


class QueueSettings(Base):
    """The control room's settings. There is exactly one row."""

    __tablename__ = "queue_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    gates_open: Mapped[int] = mapped_column(Integer, default=3)
    throughput: Mapped[int] = mapped_column(Integer, default=4000)
    arrivals: Mapped[int] = mapped_column(Integer, default=3700)
    festival: Mapped[bool] = mapped_column(Boolean, default=False)
    shares: Mapped[dict] = mapped_column(JSON)
    demo_crowd: Mapped[bool] = mapped_column(Boolean, default=False)
    revision: Mapped[int] = mapped_column(Integer, default=0, server_default=text("0"))  # goes up on every change
    seeded_for: Mapped[str | None] = mapped_column(String(20))  # demo sample records: the day and slot they are for


class RateHit(Base):
    """One counted try, for limits that every copy of the server shares."""

    __tablename__ = "rate_hits"
    __table_args__ = (Index("ix_rate_hits_key_at", "key", "at"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    key: Mapped[str] = mapped_column(String(120))
    at: Mapped[int] = mapped_column(BigInteger)


class AuditEntry(Base):
    """Who changed what from the control room."""

    __tablename__ = "audit_log"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    at: Mapped[int] = mapped_column(BigInteger, default=now_ms, index=True)
    actor: Mapped[str] = mapped_column(String(60))
    action: Mapped[str] = mapped_column(String(60))
    detail: Mapped[str] = mapped_column(String(300), default="")
    device: Mapped[str | None] = mapped_column(String(16))
