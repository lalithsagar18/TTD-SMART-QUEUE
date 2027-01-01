# TTD Smart Queue

**Book a darshan slot, keep a golden pass on your phone, and watch the queue instead of standing in it.** In English, తెలుగు and हिन्दी, with gates that keep working when the network does not.

**Live demo: https://ttd-smart-queue-live.vercel.app** (one tap signs you in as a pilgrim, gate staff or the control room)

A concept build for Tirumala Tirupati Devasthanams. It is **not** an official TTD service, and its queue figures are made up or estimated.

![The front page: a 3D model of the hill-top with live waiting times and weather](docs/screenshots/landing.jpg)

<table>
<tr>
<td align="center"><img src="docs/screenshots/pass.jpg" width="240" alt="A pilgrim's pass with its QR code"><br>The pass, kept on the phone</td>
<td align="center"><img src="docs/screenshots/home-telugu.jpg" width="240" alt="The pilgrim home screen in Telugu"><br>Home screen in Telugu</td>
<td align="center"><img src="docs/screenshots/gate-offline.jpg" width="240" alt="A gate phone admitting a pass with no network"><br>A gate with no network</td>
</tr>
</table>

<img src="docs/screenshots/control-room.jpg" width="49%" alt="The control room"> <img src="docs/screenshots/digital-twin.jpg" width="49%" alt="The digital twin">
<img src="docs/screenshots/sign-in.jpg" width="49%" alt="Sign-in with Google or a mobile number">

## What it does

| Who | What they get |
| --- | --- |
| **Anyone** | A front page with the 3D hill-top, the wait for each darshan and Tirumala's weather, without signing in |
| **Pilgrim** | Sign in with Google or a mobile OTP, see the places left and the calmest hour, book for up to 6 people, a signed QR pass, live queue and compartments, temple map in 2D or 3D with the nearest food, medical help and laddu counter, notifications, family tracking with a no-login check-in link, visit planner, SOS, feedback, a helper they can talk to |
| **Gate staff** | Scan by camera or type the code, admit once, keep checking with no network and report afterwards |
| **Control room** | Command centre with last-hour trends, a card for each queue and a suggestion that applies in one tap, the next hours and days forecast, a 3D digital twin that follows the what-if sliders, alerts, booking search, team, reports, ready-made announcements in three languages, settings and an audit log. Orders by voice, confirmed before they act |

What makes it different:

- **A digital twin you can turn.** The hill-top is a 3D model drawn in SVG, with no 3D library: queues move, busy places glow, and a slider runs the model 12 hours ahead.
- **The gate works offline.** A gate phone holds the public half of the signing key, so it tells a real pass from a forged one with no network, refuses a second use at that gate, and reports to the server later. If two gates with no network both let one pass in, the control room is alerted when they report.
- **The pass works offline too.** The app installs on the phone and opens without a network, with the pilgrim's passes.
- **Voice and three languages**, for booking and for the control room. Claude answers what the built-in rules cannot (optional, off without a key).

## Under a rush

`python backend/tools/loadtest.py` starts a server with an empty database and throws a crowd at it. One server process on a 12-thread laptop with PostgreSQL, the load generator on the same machine:

| What was tried | Result |
| --- | --- |
| 300 booking requests at once for 40 places | 20 passes of two people, 280 told it is full, 0 errors |
| Places sold, counted in the database | 40 of 40, never more |
| Ten taps at once by one pilgrim | 1 pass |
| One pass shown at 20 gates at once | admitted once, refused 19 times |
| 200 screens polling flat out | 66 answers a second, 0 errors (about 650 screens at one poll each 10 s) |

This test found a real fault, now fixed: a request kept its database connection while waiting for a free worker, so a rush locked the server up. [`test_rush.py`](backend/tests/test_rush.py) keeps it fixed.

## How it is built

```mermaid
flowchart LR
  phone["Phone or computer<br/>React app, installable<br/>keeps passes and gate key offline"]
  api["FastAPI server<br/>rules, sign-in, limits, signing"]
  db[("PostgreSQL<br/>or SQLite")]
  claude["Claude<br/>(optional helper)"]
  sms["Twilio SMS<br/>(optional)"]
  google["Google sign-in<br/>(optional)"]
  weather["Open-Meteo<br/>weather"]
  phone -- "HTTPS /api (poll with ETag)" --> api
  api -. "WebSocket: something changed" .-> phone
  api --> db
  api -.-> claude
  api -.-> sms
  phone -. "Continue with Google" .-> google
  api -. "public keys" .-> google
  api -.-> weather
```

- `frontend/`: React 18, TypeScript, Vite, Tailwind. The screens never decide anything that matters.
- `backend/`: FastAPI and SQLAlchemy. `app/rules.py` holds the booking and gate rules, `app/api/` one file per role, `migrations/` the tables (accounts, sessions, OTP codes, bookings and their people, places taken per slot, scans, alerts, announcements, family, team, feedback, settings, rate limits, audit log).
- The promises are kept by the database: one pass per person per day is a unique index, places are reserved in a single `UPDATE`, and a pass is admitted by another.

## Sign-in and security

- Staff and control room passwords are stored with scrypt. Sessions are random tokens, stored only as hashes, ending after 7 days (pilgrims) or 12 hours (workers).
- Continue with Google is for pilgrims. The server accepts only a token Google signed for this site (signature, audience, issuer and expiry are checked), and each token once. It keeps the name and email address, not the photo, and needs no client secret.
- OTP codes are stored as keyed hashes, last 5 minutes and allow 5 tries. Sending and guessing are limited per caller and per number, with daily caps on the codes sent to one number, and staff sign-in is limited per account.
- Pass QR codes are signed with ECDSA P-256. The private key never leaves the server.
- Requests are size-limited and checked, pages carry a Content Security Policy, the interactive API pages are off unless asked for, and control room changes go into an audit log.
- **Demo mode** (the live demo) lets anyone sign in as any role. It hides other visitors' names, codes and messages from you and deletes guest accounts after 48 hours. Still, enter only made-up data.
- On the phone: a pilgrim's unused passes are stored for offline use and removed on sign-out. A gate phone stores the public key and the codes already used or cancelled, no names. The installed app keeps a pilgrim's or gate phone's sign-in until sign-out, so it can be closed and reopened (install it on gate phones); a browser tab forgets it when closed. The control room's is never kept.
- The AI helper is sent the question, queue figures, announcements and the asker's own slot time. No names, mobile numbers or pass codes.

## API

Errors look like `{"detail": {"code": "...", "message": "..."}}`. Signed-in calls send `Authorization: Bearer <token>`. Set `API_DOCS=true` to browse everything at `/api/docs`.

| Who | Calls |
| --- | --- |
| Anyone | `GET /api/health`, `GET /api/state` (public data only without a token), `WS /api/live`, `GET /api/weather`, `GET` and `POST /api/checkin/{key}` (family link) |
| Sign-in | `POST /api/auth/google`, `/auth/otp`, `/auth/verify`, `/auth/staff`, `/auth/demo` (demo mode only), `/auth/signout` |
| Pilgrim | `GET /api/slots`; `POST /api/bookings`, `/bookings/{id}/cancel`, `/family`, `/family/{id}/zone`, `/family/{id}/missing`, `/sos`, `/feedback`; `DELETE /api/family/{id}` |
| Gate | `POST /api/gate/verify`, `GET /api/gate/key` |
| Control room | `PATCH /api/admin/settings`, `/admin/alerts/{id}`, `/admin/team/{id}`; `POST /api/admin/alerts`, `/admin/announcements`, `/admin/settings/reset`, `/admin/reset` (demo); `GET /api/admin/bookings` |
| Signed in | `POST /api/helper` |

## Run it on your computer

Needs Python 3.11 or newer and Node 20 or newer. In one terminal:

```
cd backend
pip install -r requirements.txt
copy .env.example .env
python -m uvicorn app.main:app --port 8000
```

In a second one:

```
cd frontend
npm install
npm run dev
```

Open http://localhost:5173. On macOS or Linux use `cp` in place of `copy`. Or with Docker: `docker compose up --build`, then http://localhost:8000.

## Tests

```
cd backend
pip install -r requirements-dev.txt
python -m pytest
python tools/loadtest.py
```

Set `TEST_DATABASE_URL` to a PostgreSQL server to run the same tests there. On every push GitHub runs both, the load test, the website build with an advisory check, and a start of the Docker image ([`ci.yml`](.github/workflows/ci.yml)).

## Put it online (Vercel)

`vercel.json` builds the website and the server as two parts of one Vercel project.

1. At vercel.com choose New Project and import this repository, leaving the root directory as it is.
2. Add `DEMO_MODE` = `true` and deploy. In the project's Storage, create a Postgres database (Neon has a free plan) and connect it, which sets `DATABASE_URL`.
3. Deploy again. `/api/health` should answer `{"status":"ok","demo":true,...}`.

Vercel keeps no disk, so the database is required. It may run several copies of the server: a screen can then take up to 10 seconds to show someone else's change.

| Setting | What it does |
| --- | --- |
| `DEMO_MODE` | `true` for the demo. Remove it for anything real |
| `SECRET_KEY` | 32 or more random characters, required outside demo mode |
| `INITIAL_ADMIN_PASSWORD`, `INITIAL_STAFF_PASSWORD` | first passwords for CTRL-001 and SEVA-104 outside demo mode. More accounts: `python -m app.manage ID staff "Name"` |
| `GOOGLE_CLIENT_ID` | turns on Continue with Google (below) |
| `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` | text real sign-in codes, in demo mode too (below). `SMS_DAILY_MAX` (default 30) caps the texts a day. `TWILIO_VERIFY_SERVICE_SID` names a Verify service of your own |
| `TWILIO_FROM` | without `TWILIO_VERIFY_SERVICE_SID` and outside demo mode: text the site's own code from this sender (India then needs DLT registration) |
| `ANTHROPIC_API_KEY` | turns on the AI helper. `HELPER_MODEL` (default `claude-opus-5-6`, which needs 30-day data retention; `claude-haiku-5-5` costs far less), `HELPER_DAILY_LIMIT` (default 200), `HELPER_AI=false` to switch it off |

## Turn on Google sign-in

The button is there from the start and says it is not switched on until the site has a Google client ID. Creating one is free.

1. In the [Google Cloud console](https://console.cloud.google.com/auth/overview) (the account needs 2-Step Verification), make a project and open Google Auth Platform. Under **Branding** give the app a name, a support email, the site as its home page and `/privacy` as its privacy policy; under **Audience** choose External and publish the app, so that any Google account can sign in.
2. Under **Clients**, create a client of type **Web application**. Add the site's address to **Authorized JavaScript origins** (for this demo `https://ttd-smart-queue-live.vercel.app`; to try it on your computer, `http://localhost` and `http://localhost:5173`). No redirect address is needed, and the secret is not used.
3. In Vercel, add `GOOGLE_CLIENT_ID` with that client ID under Settings > Environment Variables, and redeploy. Locally, put it in `backend/.env`.

## Turn on SMS codes

Until this is set up, the demo shows the code on screen. [Twilio Verify](https://www.twilio.com/docs/usage/trials/try-out-verify) makes the code, texts it and checks it.

1. Create a Twilio account. The trial needs no card, lasts 30 days and covers 40 sign-ins. It texts only numbers verified there (up to 5), and only in the country you signed up from, so sign up with an Indian mobile number.
2. In Vercel, add `TWILIO_ACCOUNT_SID` and `TWILIO_AUTH_TOKEN` (both on the Console's home page) under Settings > Environment Variables, and redeploy. Locally, put them in `backend/.env`.
3. Nothing else to make: at the first code asked for, the app makes a Verify service called TTD Smart Queue, or finds the one it made before. To use one of your own, set `TWILIO_VERIFY_SERVICE_SID`. If codes do not arrive and the server log shows Twilio error 60605, allow SMS to India in the Console under **Verify > Settings > Geo permissions**.

The sample number 9000000001 is never texted: in demo mode its code stays on screen. A demo whose Twilio account SID or token is wrong does the same for every number, and the server log says why.

## What it is not yet

- The forecast and digital twin are simple rules, not a model trained on TTD's data.
- No payments are taken. Without an SMS account, a mobile sign-in code is shown on screen, in demo mode only.
- Instant updates need a single server process; with several, screens catch up within 10 seconds.
- Voice input needs a browser with speech recognition (Chrome, Edge, Safari), and how well it hears Telugu and Hindi depends on the browser.

The 90-second demo is in [DEMO_GUIDE.md](DEMO_GUIDE.md).
