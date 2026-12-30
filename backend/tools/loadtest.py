"""Load test: a rush for one small darshan slot, a rush at the gate, then many screens watching.

    pip install -r requirements-dev.txt
    python tools/loadtest.py                                   # a throwaway SQLite file
    python tools/loadtest.py --database postgresql://user:password@localhost:5432/postgres

It starts its own server on a spare port with a new, empty database, and removes both afterwards,
so it never touches real data. The load generator, server and database share one machine: read the
numbers as what one small server process does, not as a promise about a deployment.
"""

from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import os
import secrets
import socket
import subprocess
import sys
import tempfile
import time
from collections import Counter
from pathlib import Path

import httpx
from sqlalchemy import create_engine, text
from sqlalchemy.engine import make_url

BACKEND = Path(__file__).resolve().parent.parent
PLACES = 40  # in the one slot everybody rushes for


def phone(i: int) -> dict:
    """Each pretend phone has its own address, as it would behind a real proxy."""
    return {"X-Forwarded-For": f"10.{i // 62500}.{i // 250 % 250}.{i % 250}"}


def signed(token: str, i: int) -> dict:
    return {"Authorization": f"Bearer {token}", **phone(i)}


def ms(seconds: list[float], share: float) -> float:
    ordered = sorted(seconds)
    return ordered[min(len(ordered) - 1, int(share * len(ordered)))] * 1000


async def timed(call):
    started = time.perf_counter()
    reply = await call
    return reply, time.perf_counter() - started


async def sign_in(http: httpx.AsyncClient, i: int, gate: asyncio.Semaphore) -> str:
    mobile = f"7{i:09d}"
    async with gate:
        (await http.post("/api/auth/otp", json={"mobile": mobile}, headers=phone(i))).raise_for_status()
        reply = await http.post("/api/auth/verify", json={"mobile": mobile, "code": "108108", "name": f"Pilgrim {i}"}, headers=phone(i))
        reply.raise_for_status()
        return reply.json()["token"]


async def demo_sign_in(http: httpx.AsyncClient, role: str) -> str:
    reply = await http.post("/api/auth/demo", json={"role": role, "device": f"loadtest-{role}"})
    reply.raise_for_status()
    return reply.json()["token"]


def row(what: str, result: str) -> None:
    print(f"| {what} | {result} |", flush=True)  # as it is measured, so a hang shows where


async def run(base: str, database_url: str, pilgrims: int, screens: int, seconds: int) -> list[str]:
    broken: list[str] = []  # promises the server did not keep
    # the server drops an idle connection after 5 s, so give one up first rather than send into it
    limits = httpx.Limits(max_connections=max(pilgrims, screens) + 20, max_keepalive_connections=screens, keepalive_expiry=3)
    async with httpx.AsyncClient(base_url=base, limits=limits, timeout=90) as http:
        admin = await demo_sign_in(http, "admin")
        reply = await http.patch(
            "/api/admin/settings",
            json={"throughput": 2000, "demoCrowd": False, "shares": {"ssd": 1, "special": 39, "divya": 30, "priority": 30}},
            headers=signed(admin, 0),
        )
        reply.raise_for_status()

        started = time.perf_counter()
        door = asyncio.Semaphore(25)
        tokens = await asyncio.gather(*(sign_in(http, i, door) for i in range(pilgrims)))
        row("Pilgrims signed in by OTP", f"{pilgrims} at {pilgrims / (time.perf_counter() - started):.0f} a second")

        # everyone asks for the same slot at the same moment, two people each
        day = (dt.datetime.now(dt.timezone(dt.timedelta(hours=5, minutes=30))).date() + dt.timedelta(days=1)).isoformat()
        people = [{"name": "Asha", "age": 34, "gender": "F"}, {"name": "Ravi", "age": 36, "gender": "M"}]
        wanted = {"type": "ssd", "date": day, "hour": 10, "people": people}
        rush = await asyncio.gather(*(timed(http.post("/api/bookings", json=wanted, headers=signed(token, i))) for i, token in enumerate(tokens)))
        codes = Counter(reply.status_code for reply, _ in rush)
        took = [t for _, t in rush]
        engine = create_engine(database_url)
        with engine.connect() as db:
            sold = db.scalar(
                # the demo's sample records have no account and never took a place
                text("SELECT COUNT(*) FROM booking_people p JOIN bookings b ON b.id = p.booking_id WHERE b.account_id IS NOT NULL AND b.date = :day AND b.hour = 10 AND b.type = 'ssd' AND b.status != 'cancelled'"),
                {"day": day},
            )
        engine.dispose()
        row(f"{pilgrims} requests at once for {PLACES} places", f"{codes[201]} passes, {codes[409]} told it is full, {sum(codes.values()) - codes[201] - codes[409]} errors")
        row("Places sold, counted in the database", f"{sold} of {PLACES}" + (" (OVERSOLD)" if sold > PLACES else ", never more"))
        if sold > PLACES or set(codes) - {201, 409}:
            broken.append("the rush oversold or failed")
        row("Booking answer time in that rush", f"middle {ms(took, 0.5):.0f} ms, 95th percentile {ms(took, 0.95):.0f} ms")

        # one impatient pilgrim taps "Book" ten times at once
        lone = await sign_in(http, pilgrims + 1, door)
        other = {**wanted, "hour": 12}
        taps = await asyncio.gather(*(http.post("/api/bookings", json=other, headers=signed(lone, pilgrims + 1)) for _ in range(10)))
        made = sum(r.status_code == 201 for r in taps)
        row("Ten taps at once by one pilgrim", f"{made} pass")
        if made != 1:
            broken.append("one pilgrim did not get exactly one pass for the day")

        # one pass shown at twenty gate phones at once
        guest, staff = await demo_sign_in(http, "pilgrim"), await demo_sign_in(http, "staff")
        passes = (await http.get("/api/state", headers=signed(guest, 1))).json()["bookings"]
        ready = next((b for b in passes if b["status"] == "booked" and b.get("qr")), None)
        if ready:
            scans = await asyncio.gather(*(http.post("/api/gate/verify", json={"code": ready["qr"], "gate": "Gate 1"}, headers=signed(staff, 2)) for _ in range(20)))
            answers = Counter(r.json().get("reason", r.status_code) for r in scans)
            if answers["early"] or answers["late"]:
                row("One pass at twenty gates at once", "skipped: no darshan slot is open at this hour")
            else:
                row("One pass at twenty gates at once", f"admitted {answers['admit']} time, refused {20 - answers['admit']}")
                if answers["admit"] != 1:
                    broken.append("one pass was not admitted exactly once")

        # screens asking "anything new?" as fast as they can
        times: list[float] = []
        seen: Counter = Counter()
        until = time.perf_counter() + seconds

        async def watch(i: int) -> None:
            headers = signed(tokens[i % len(tokens)], i)
            while time.perf_counter() < until:
                reply, took_now = await timed(http.get("/api/state", headers=headers))
                times.append(took_now)
                seen[reply.status_code] += 1
                if reply.status_code == 200:
                    headers["If-None-Match"] = reply.headers["ETag"]

        started = time.perf_counter()
        await asyncio.gather(*(watch(i) for i in range(screens)))
        rate = len(times) / (time.perf_counter() - started)
        bad = sum(count for status, count in seen.items() if status not in (200, 304))
        row(f"{screens} screens polling for {seconds} s", f"{rate:.0f} answers a second, {bad} errors")
        row("Poll answer time at that full speed", f"middle {ms(times, 0.5):.0f} ms, 95th percentile {ms(times, 0.95):.0f} ms")
        row("Screens that rate covers at one poll per 10 s", f"about {rate * 10:,.0f}")
        if bad:
            broken.append("polling returned errors")
    return broken


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--database", help="a Postgres server to make the throwaway database on (default: SQLite)")
    parser.add_argument("--pilgrims", type=int, default=300)
    parser.add_argument("--screens", type=int, default=200)
    parser.add_argument("--seconds", type=int, default=15)
    args = parser.parse_args()

    folder = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
    name = f"loadtest_{secrets.token_hex(6)}"
    postgres = None
    if args.database:
        postgres = create_engine(args.database, isolation_level="AUTOCOMMIT")
        with postgres.connect() as db:
            db.execute(text(f'CREATE DATABASE "{name}"'))
        database_url = make_url(args.database).set(database=name).render_as_string(hide_password=False)
    else:
        database_url = f"sqlite:///{(Path(folder.name) / 'load.db').as_posix()}"

    with socket.socket() as spare:
        spare.bind(("127.0.0.1", 0))
        port = spare.getsockname()[1]
    env = {
        **os.environ,
        "DATABASE_URL": database_url,
        "DEMO_MODE": "true",
        "SECRET_KEY": secrets.token_hex(32),
        "TRUSTED_PROXY_HOPS": "1",
        "HELPER_AI": "false",
        "FRONTEND_DIST": folder.name,
    }
    log = open(Path(folder.name) / "server.log", "w+", encoding="utf-8")
    server = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(port), "--log-level", "warning", "--backlog", "2048"],
        cwd=BACKEND,
        env=env,
        stdout=log,
        stderr=subprocess.STDOUT,
    )
    base = f"http://127.0.0.1:{port}"
    try:
        for _ in range(100):
            try:
                if httpx.get(f"{base}/api/health", timeout=2).status_code == 200:
                    break
            except httpx.HTTPError:
                time.sleep(0.3)
        else:
            log.seek(0)
            raise SystemExit("The server did not start:\n" + log.read()[-3000:])
        print(f"\nDatabase: {'PostgreSQL' if args.database else 'SQLite'}; one server process; {os.cpu_count()} logical processors\n")
        print("| What was tried | Result |\n| --- | --- |", flush=True)
        try:
            broken = asyncio.run(run(base, database_url, args.pilgrims, args.screens, args.seconds))
        except httpx.HTTPError as error:
            broken = [f"{type(error).__name__}: the server did not answer"]
        log.seek(0)
        lines = log.read().splitlines()
        errors = sum("Traceback" in line for line in lines)
        print(f"\nServer errors logged: {errors}")
        if broken or errors:
            print("\n".join(line[:200] for line in lines[-25:]))
            raise SystemExit("FAILED: " + "; ".join(broken or ["the server logged errors"]))
    finally:
        server.terminate()
        server.wait(timeout=20)
        log.close()
        if postgres is not None:
            with postgres.connect() as db:
                db.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
            postgres.dispose()
        folder.cleanup()


if __name__ == "__main__":
    main()
