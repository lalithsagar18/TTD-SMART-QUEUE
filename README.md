# TTD Smart Queue

A queue management concept for Tirumala Tirupati Devasthanams: book a darshan slot, get a golden QR pass, and watch the queue instead of sitting in it. One server holds the data, pushes live updates and serves the website.

This is a concept build. It is not an official TTD service.

## What is in it

- **Pilgrims** (English, Telugu, Hindi): sign in by mobile OTP, book a slot, show or cancel the pass, live queue and compartments, temple map, family tracking, visit planner, emergency help, feedback, a rule-based help assistant and voice commands.
- **Gate staff:** check a pass by camera or code, with history.
- **Control room:** command centre, forecast, digital twin, alerts, bookings, team, reports, announcements, settings and a log of changes.

The server decides what is allowed: one pass per mobile number per day, a limit on every slot, signed QR passes that admit once, and separate rights for pilgrims, staff and the control room.

## Run it on your computer

Needs Python 3.11 or newer and Node 20 or newer.

In one terminal:

```
cd backend
pip install -r requirements.txt
copy .env.example .env
python -m uvicorn app.main:app --port 8000
```

In a second terminal:

```
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. To run it as one server instead, run `npm run build` in `frontend`, start only the backend, and open http://localhost:8000. On macOS or Linux use `cp` in place of `copy`.

## Demo accounts

With `DEMO_MODE=true` (as in `.env.example`) the sign-in page has a button for each role, and the OTP for any mobile number is shown on screen.

| Role | Account |
| --- | --- |
| Pilgrim | 9000000001 |
| Gate staff | SEVA-104 |
| Control room | CTRL-001 |

The queue figures include a made-up crowd in demo mode. The control room can switch it off under Settings.

## Put it online (Render)

The repository has a `Dockerfile` and a `render.yaml`.

1. Sign in at render.com with your GitHub account.
2. Choose New, then Blueprint, and pick this repository.
3. Wait for the first build and open the address Render gives you.

It starts in **demo mode**: anyone with the link can sign in as the control room, so enter only made-up data.

On Render's free plan the service sleeps after 15 minutes without visitors and takes about a minute to wake. Its disk is also wiped on every sleep, restart and new deploy, so bookings and sign-ins go back to the starting demo data. To keep data, set `DATABASE_URL` to a Postgres database.

The app needs one always-running server, so it is not set up for serverless hosts.

## Turning demo mode off

Do this on a fresh database (locally, delete `backend/data`). Set:

| Name | Value |
| --- | --- |
| `DEMO_MODE` | remove it, or `false` |
| `SECRET_KEY` | 32 or more random characters |
| `INITIAL_ADMIN_PASSWORD` | first password for CTRL-001 |
| `INITIAL_STAFF_PASSWORD` | first password for SEVA-104 |

Pilgrims cannot sign in until an SMS provider is added to `backend/app/sms.py`. More accounts: `python -m app.manage NEW-ID staff "Name"`. All settings are listed in `backend/.env.example`.

## Tests

```
cd backend
pip install -r requirements-dev.txt
python -m pytest
```

## Limits

- The demo crowd, forecast and digital twin are simple rules, not TTD data or a trained model.
- No payments are taken and no SMS is sent.
- Run a single server process: live updates and sign-in limits are kept in memory.
- Camera scanning needs a browser that can read QR codes, such as Chrome on Android. Otherwise type the pass code.
- Voice input needs a browser with speech recognition, such as Chrome or Edge.
- The Docker image and the Postgres option have not been tested yet.

The other documents at the top level and the `database` folder come from the first version and do not describe this code.
