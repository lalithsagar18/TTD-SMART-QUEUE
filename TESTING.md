# TTD Live Smart Queue - Testing Documentation

This document explains the testing strategy and execution commands for verification.

---

## 1. Backend Testing (`pytest`)

We implement isolated unit and integration tests inside `backend/app/tests/test_backend.py`.

### Testing Configurations
- **Database**: Uses an isolated SQLite in-memory instance (`sqlite:///./test_ttd_queue.db`) created and destroyed automatically for each run, leaving the development PostgreSQL database untouched.
- **Client**: Uses FastAPI's `TestClient`.

### Testing Command
To run backend tests locally:
```bash
cd backend
pytest app/tests -v
```

### Key Scenarios Verified
1. **Devotee workflow**: Profile registration, JWT login attempt, bookings creation, automatic best queue score selection, tokens generation, and entry scans.
2. **Staff scanner checks**: Verification results for scanned QR codes, returning `VALID`, check constraints for late entry warnings, and incorrect gate alerts.
3. **Admin controls**: Role-based access blocking, queue capacity setting modification, and dashboard KPI calculations.
4. **Validations**: Max groups sizing limits (1 to 10), dates in the past rejection, and duplicate token generation guards.

---

## 2. Manual Frontend Testing

### Step-by-Step Hackathon Verification Guide

#### Phase 1: Setup
1. Spin up application containers: `docker-compose up --build`
2. Open browser: [http://localhost:5173](http://localhost:5173)

#### Phase 2: Devotee Loop
1. Click **Register Here** and create a new devotee account. Set preferred language to **English** or **Telugu**.
2. Log in with the registered credentials.
3. Click **Book Srivari Darshanam**. Select a future date, category, and enter pilgrim count (e.g. 4). Tick special assistance check.
4. Click **My Bookings**. Check your pending booking.
5. Click **Generate Token**. The loading card indicates that the system is running the scoring algorithm.
6. Once allocated, review your reporting countdown hour and assigned gate on the card.
7. Observe the mock SVG QR code showing your entry pass.

#### Phase 3: Administrator Simulation
1. Click **Log Out** and sign in as Administrator (`9999999999` / `AdminSecurePassword123`).
2. Click **Populate Devotees** on the Demo Simulator card. Check how the database is seeded with 150 active tokens and Recharts occupancy graphs scale instantly.
3. Click **Broadcast Alert**. Type a compartment delay alert and select Queue A.
4. Click **Trigger Emergency Hold**. Check how all queues shift to red `EMERGENCY` status badges and broadcast alerts appear.

#### Phase 4: Queue Staff Scanning
1. Sign in as Staff (`8888888881` / `StaffSecurePassword123`).
2. Click **Launch Camera QR Scanner** and trigger **Simulate Valid Scan**.
3. Observe the green **ACCESS GRANTED** screen indicating successful validation.
4. Click **Devotee Exited Queue** to complete the visit.
5. Review the updated scans history in the log list.
