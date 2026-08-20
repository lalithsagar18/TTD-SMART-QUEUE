# TTD Live Smart Queue - API Endpoints Reference

All routes are prefix-grouped and enforce strict Role-Based Access Control (RBAC) server-side.

---

## 1. Authentication (`/auth`)

### `POST /auth/register`
Creates a devotee profile. Returns user details.
- **Request Body**:
  ```json
  {
    "full_name": "Devotee Name",
    "mobile_number": "9000000001",
    "email": "devotee@gmail.com",
    "password": "Password123",
    "confirm_password": "Password123",
    "preferred_language": "en"
  }
  ```

### `POST /auth/login/mobile`
Generates access and refresh tokens.
- **Request Body**:
  ```json
  {
    "mobile_number": "9000000001",
    "password": "Password123"
  }
  ```
- **Response**:
  ```json
  {
    "access_token": "eyJhbG...",
    "refresh_token": "eyJhbG...",
    "token_type": "bearer"
  }
  ```

### `POST /auth/refresh`
Refreshes access tokens.
- **Request Body**:
  ```json
  {
    "refresh_token": "eyJhbG..."
  }
  ```

### `GET /auth/me`
Retrieves authenticated user profile. Enforces Bearer token header.

---

## 2. Darshan Bookings (`/bookings`)

### `POST /bookings`
Creates a Darshan reservation. Devotee only.
- **Request Body**:
  ```json
  {
    "darshan_date": "2026-08-15",
    "darshan_type": "Special Entry Darshan",
    "number_of_people": 3,
    "special_assistance_required": false,
    "assistance_details": null
  }
  ```

### `GET /bookings`
Retrieves bookings list. Devotees see only theirs; staff and admins see all.

### `POST /bookings/{booking_id}/cancel`
Cancels booking. If an active token was generated, marks token CANCELLED, decrements queue count, and triggers WebSocket recalculation.

---

## 3. Queue Tokens (`/tokens`)

### `POST /tokens/generate/{booking_id}`
Allocates best queue dynamically and generates entry pass pass-code.
- **Response**:
  ```json
  {
    "id": 1,
    "token_number": "TTD-20260807-X1Y2Z3",
    "queue_id": 2,
    "qr_code_value": "90f5a9...",
    "reporting_time": "2026-08-07T14:30:00",
    "token_status": "GENERATED"
  }
  ```

### `POST /tokens/verify/qr`
Staff scanner interface. Validates QR code hashes.
- **Query Params**: `qr_code_value` (str), `scan_location` (str)
- **Response Result Statuses**: `VALID`, `TOO_EARLY`, `LATE`, `WRONG_GATE`, `ALREADY_USED`, `EXPIRED`, `CANCELLED`, `INVALID_TOKEN`

---

## 4. Admin telemetry controls (`/queues`, `/reports`, `/demo`)

### `PUT /queues/{queue_id}`
Admin modifications.
- **Request Body**:
  ```json
  {
    "maximum_capacity": 500,
    "processing_rate_per_minute": 4.5,
    "gate_number": "Gate 1-A",
    "status": "PAUSED"
  }
  ```

### `POST /demo/simulate`
Simulation adapter controls.
- **Request Body**:
  ```json
  {
    "action": "START", // RESET, CROWD_UP, CROWD_DOWN, EMERGENCY, NEXT_GROUP, DELAY
    "queue_id": 1,
    "delay_minutes": 20
  }
  ```
