# TTD Live Smart Queue - Requirements Spec

## Core Functional Specifications

### 1. Devotee Portal
- **Devotee Registration**: Full name, mobile, email, preferred language, password.
- **Login Switch**: Sign in using mobile/password or email/password.
- **Darshan Booking**: Unique reference code generation. Pilgrim size limit is 1-10. special assistance options require explanation comments.
- **Token Pass**: Digital token generated with format `TTD-YYYYMMDD-XXXXXX`. Secure QR-code value matches random SHA256 hashes instead of plain devotee identities to maintain privacy.
- **Countdown Tracker**: Displays minutes remaining until slot reporting. Live WebSocket updates feed telemetry details.

### 2. Queue Staff Portal
- **QR Validator**: Camera scan support or manual code entry. Checks if token exists, is WAITING or CALLED, belongs to Gate 1 (or assigned gate), and falls within +/-30 minute reporting bounds.
- **Gate Entry**: Successful validation switches token status to ENTERED, stores entry timestamp, and recalculates queue wait positions.
- **Devotee Exit**: Exiting devotee is marked COMPLETED, reducing the active occupant counts in the queue.

### 3. Chief Administrator Console
- **Telemetry Indicators**: Real-time cards displaying total bookings, active wait groups, critical capacities, and average throughput rates.
- **Settings Overrides**: Alter max capacities, change processing rate per minute, adjust gate number, or toggle statuses (OPEN, BUSY, PAUSED, CLOSED, EMERGENCY).
- **Emergency hold**: Instantly pauses all active queues, issues red warning alerts, and locks new token generations.
- **Demo simulator controls**: Seed simulated databases with 500 devotees, 200 bookings, and 150 active tokens instantly.
- **Data Export**: Downloads system logs, bookings, and entry logs as spreadsheet CSVs.
- **Machine Learning Analysis**: Visualizes prediction error statistics (MAE, RMSE, $R^2$) across all three tested regression models.
