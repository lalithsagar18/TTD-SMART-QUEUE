# TTD Live Smart Queue Management System

An AI-powered digital queue management system designed for Tirumala Tirupati Devasthanams (TTD) to minimize physical waiting compartments wait-time for devotees.

---

## Project Objective
Instead of sitting in physical queue compartments for long hours, devotees receive a digital token, live waiting-time notifications, and are called to report at their assigned gate only when their slot is near. 

---

## Implemented Features
1. **Devotee Flow**: Register -> Dual Login (Mobile / Email) -> Book Darshan -> Auto smart queue allocation -> Generate Token -> Live status/countdown tracker -> In-app notifications & simulated Email/SMS alerts -> Scan manual/QR entry -> Complete -> Feedback survey.
2. **Queue Staff Panel**: Scan devotee QR pass -> Manual search -> Check entry window validation -> Mark entered -> Mark completed -> View historical entry log.
3. **Admin Telemetry Panel**: Live summary indicators -> Set capacity/rates for queues A/B/C -> Trigger Emergency hold -> Broadcast warning alert -> Interactive Recharts analytics graphs -> Export logs as CSV -> Dev simulator triggers.
4. **Dev Simulator**: Populate 500 devotees, 200 bookings, and 150 active tokens instantly to demonstrate system load and charts scalability.
5. **AI Wait Estimator**: Multimodel ML training (Linear Regression, Random Forest, and Gradient Boosting) evaluating MAE, RMSE, and $R^2$ scores. Saves the best model, falling back to formula-based calculation if ML fails.
6. **Senior Accessibility Options**: Toggle to increase font-scale and button sizing globally on the interface.

---

## Technology Stack
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, Recharts, Axios, HTML5 WebSockets.
- **Backend**: Python 3.10, FastAPI, SQLAlchemy, Pydantic, JWT Auth, WebSockets, background tasks.
- **Database**: PostgreSQL (using pgdata volume persistence) or SQLite.
- **AI/ML**: Pandas, NumPy, Scikit-learn.

---

## Folder Structure
```
ttd-smart-queue/
├── frontend/             # React + Vite + TS + Tailwind
├── backend/              # FastAPI + SQLAlchemy + ML
├── database/             # init scripts
├── docs/                 # detailed specs
├── docker-compose.yml    # multi-container orchestration
├── README.md             # setup instructions
├── .env.example          # env variables template
└── SECURITY.md           # vulnerability guidelines
```

---

## Demo Account Credentials

| Role | Mobile Number | Password |
| ---- | ------------- | -------- |
| Administrator | `9999999999` | `AdminSecurePassword123` |
| Queue Staff | `8888888881` | `StaffSecurePassword123` |
| Devotee (Seed) | `9000000001` | `DevoteeSecurePassword123` |

---

## Quick Start Commands

### Method A: Docker Compose (Recommended)
1. **Build and start services**:
   ```bash
   docker-compose up --build
   ```
2. **Access applications**:
   - Frontend: [http://localhost:5173](http://localhost:5173)
   - Backend APIs: [http://localhost:8000/docs](http://localhost:8000/docs)
3. **Shut down containers**:
   ```bash
   docker-compose down -v
   ```

### Method B: Native Local Running

#### 1. Start Backend FastAPI:
```bash
cd backend
python -m venv venv
# Windows activate:
venv\Scripts\activate
pip install -r requirements.txt
# Copy environment template
copy ..\.env.example .env
# Set DATABASE_URL in .env to DATABASE_URL=sqlite:///./ttd_queue.db
# Run server:
uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

#### 2. Start Frontend React:
```bash
cd frontend
npm install
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) in your browser.

#### 3. Run Backend pytest Tests:
```bash
cd backend
pytest app/tests
```
