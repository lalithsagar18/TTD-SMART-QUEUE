# TTD Live Smart Queue - System Architecture

This document describes the technical architecture and modular code design patterns implemented in the Tirumala Tirupati Devasthanams (TTD) Digital Queue system.

---

## 1. High-Level System Flow

```mermaid
graph TD
    Devotee[Devotee Web Client] -->|HTTP Bookings/Tokens| Backend[FastAPI Backend]
    Staff[Staff QR Scanner] -->|HTTP Verify Scan| Backend
    Admin[Admin Console] -->|HTTP Controls/Simulator| Backend
    Backend -->|WebSockets Live Feed| Devotee
    Backend -->|WebSockets Live Telemetry| Admin
    Backend -->|SQL Transactions| Database[(PostgreSQL/SQLite)]
    Backend -->|Model Pipeline| ML[Scikit-Learn ML Predictor]
```

---

## 2. Smart Queue Allocation scoring
When a devotee requests a token, the backend runs a smart allocation routine to assign the best queue (Queue A, B, or C). It calculates a score for each available queue and selects the lowest:
$$\text{estimated\_waiting\_minutes} = \frac{\text{current\_count}}{\text{processing\_rate\_per\_minute}}$$
$$\text{capacity\_percentage} = \frac{\text{current\_count}}{\text{maximum\_capacity}} \times 100$$
$$\text{queue\_score} = \text{estimated\_waiting\_minutes} + (\text{capacity\_percentage} \times \text{configurable\_weight})$$
- **Weight**: Configured via `.env` environment variables (`ALLOCATION_WEIGHT_CAPACITY`, default `0.5`).
- **Capacity Guard**: Booking group sizes are matched against remaining queue space. Devotees are not assigned to paused, closed, or emergency queues.

---

## 3. Waiting-Time Estimation Engine
The system uses a dual-engine prediction model:

### Engine 1: Formula-Based Estimator (Primary & Fallback)
Calculates timelines sequentially for all devotees currently waiting in the FIFO token pipeline:
$$\text{base\_waiting\_time} = \frac{\text{people\_ahead}}{\text{effective\_processing\_rate}}$$
$$\text{estimated\_waiting\_time} = \text{base\_waiting\_time} + \text{operational\_delay}$$
- Prevents division by zero by clamping processing rates to a minimum of `0.1`.
- Accounts for devotee group size and adds minor scaling padding based on current compartment crowd levels.

### Engine 2: Machine Learning Predictor
- Features: Queue ID, hour of day, day of week, weekend indicator, festival flags, queue count, max capacity, processing rate, rolling average processing rate, active gates count, recent delays, and recent token generation velocities.
- When an administrator runs the simulator, a synthetic training dataset is compiled. The system fits Linear Regression, Random Forest, and Gradient Boosting models, evaluates validation scores, and loads the best performer.
- **Fallback Policy**: If the model file is not found, confidence bounds are violated, or input features are outside standard scaling ranges, the system falls back to the formula estimator.
