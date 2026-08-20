# TTD Live Smart Queue - Database Schema spec

This document details the PostgreSQL database tables, relationships, column types, and constraints implemented in the TTD Digital Queue system.

---

## 1. Entity Relationship Model

```mermaid
erDiagram
    users ||--o{ bookings : has
    users ||--o{ notifications : receives
    users ||--o{ token_scan_logs : scans
    users ||--o{ feedback : submits
    users ||--o{ audit_logs : logs
    bookings ||--o| queue_tokens : generates
    queues ||--o{ queue_tokens : assigns
    queues ||--o{ queue_events : tracks
    queues ||--o{ announcements : targets
    queues ||--o{ prediction_logs : records
```

---

## 2. Table Schemas

### `users`
Represents devotees, queue staff, and system administrators.
- `id` (SERIAL PRIMARY KEY)
- `full_name` (VARCHAR(100), NOT NULL)
- `mobile_number` (VARCHAR(20), UNIQUE, INDEX, NOT NULL)
- `email` (VARCHAR(100), UNIQUE, INDEX, NULLABLE)
- `password_hash` (VARCHAR(255), NOT NULL)
- `role` (VARCHAR(20), DEFAULT 'DEVOTEE') -- DEVOTEE, STAFF, ADMIN
- `preferred_language` (VARCHAR(10), DEFAULT 'en')
- `is_active` (BOOLEAN, DEFAULT TRUE)
- `created_at` (TIMESTAMP, DEFAULT timezone('utc', now()))
- `updated_at` (TIMESTAMP, DEFAULT timezone('utc', now()))

### `bookings`
Represents devotees' scheduled darshan visits.
- `id` (SERIAL PRIMARY KEY)
- `booking_reference` (VARCHAR(50), UNIQUE, INDEX, NOT NULL) -- Format: TTD-BK-XXXXXX
- `user_id` (INTEGER, FOREIGN KEY -> users.id, NOT NULL)
- `darshan_date` (DATE, NOT NULL)
- `darshan_type` (VARCHAR(50), NOT NULL)
- `number_of_people` (INTEGER, NOT NULL)
- `special_assistance_required` (BOOLEAN, DEFAULT FALSE)
- `assistance_details` (TEXT, NULLABLE)
- `booking_status` (VARCHAR(20), DEFAULT 'PENDING') -- PENDING, VERIFIED, TOKEN_GENERATED, COMPLETED, CANCELLED
- `created_at` (TIMESTAMP)
- `updated_at` (TIMESTAMP)

### `queues`
Represents the virtual compartments/queues (Queue A, Queue B, Queue C).
- `id` (SERIAL PRIMARY KEY)
- `queue_name` (VARCHAR(50), UNIQUE, INDEX, NOT NULL)
- `gate_number` (VARCHAR(10), NOT NULL)
- `maximum_capacity` (INTEGER, NOT NULL)
- `current_count` (INTEGER, DEFAULT 0)
- `processing_rate_per_minute` (DOUBLE PRECISION, DEFAULT 1.0)
- `status` (VARCHAR(20), DEFAULT 'OPEN') -- OPEN, BUSY, PAUSED, CLOSED, EMERGENCY
- `created_at`, `updated_at` (TIMESTAMP)

### `queue_tokens`
Represents the live entry pass ticket allocated for verified bookings.
- `id` (SERIAL PRIMARY KEY)
- `token_number` (VARCHAR(50), UNIQUE, INDEX, NOT NULL) -- Format: TTD-YYYYMMDD-XXXXXX
- `booking_id` (INTEGER, FOREIGN KEY -> bookings.id, UNIQUE, NOT NULL)
- `queue_id` (INTEGER, FOREIGN KEY -> queues.id, NULLABLE)
- `qr_code_value` (VARCHAR(100), UNIQUE, NOT NULL)
- `generated_at` (TIMESTAMP, DEFAULT now())
- `reporting_time` (TIMESTAMP, NULLABLE)
- `estimated_entry_time` (TIMESTAMP, NULLABLE)
- `estimated_darshan_time` (TIMESTAMP, NULLABLE)
- `actual_entry_time` (TIMESTAMP, NULLABLE)
- `actual_exit_time` (TIMESTAMP, NULLABLE)
- `token_status` (VARCHAR(20), DEFAULT 'GENERATED') -- GENERATED, WAITING, CALLED, ENTERED, COMPLETED, EXPIRED, CANCELLED, MISSED
- `people_ahead` (INTEGER, DEFAULT 0)
- `estimated_waiting_minutes` (DOUBLE PRECISION, DEFAULT 0.0)

### `notifications`
Stores devotee push, browser, SMS, and Email alert logs.
- `id` (SERIAL PRIMARY KEY)
- `user_id` (INTEGER, FOREIGN KEY -> users.id, NOT NULL)
- `token_id` (INTEGER, FOREIGN KEY -> queue_tokens.id, NULLABLE)
- `notification_type` (VARCHAR(50), NOT NULL) -- SMS, EMAIL, IN_APP, BROWSER
- `title` (VARCHAR(100), NOT NULL)
- `message` (TEXT, NOT NULL)
- `delivery_status` (VARCHAR(20), DEFAULT 'SENT') -- SENT, FAILED, DELIVERED
- `is_read` (BOOLEAN, DEFAULT FALSE)
- `sent_at` (TIMESTAMP)
- `read_at` (TIMESTAMP, NULLABLE)

### `token_scan_logs`
Records QR validation results at entry gates.
- `id` (SERIAL PRIMARY KEY)
- `token_id` (INTEGER, FOREIGN KEY -> queue_tokens.id, NOT NULL)
- `scanned_by_staff_id` (INTEGER, FOREIGN KEY -> users.id, NOT NULL)
- `scan_location` (VARCHAR(100), NOT NULL)
- `scan_result` (VARCHAR(20), NOT NULL) -- VALID, TOO_EARLY, LATE, WRONG_GATE, etc.
- `scan_message` (VARCHAR(255), NULLABLE)
- `scanned_at` (TIMESTAMP)

### `feedback`
Devotee rating surveys.
- `id` (SERIAL PRIMARY KEY)
- `user_id` (INTEGER, FOREIGN KEY -> users.id, NOT NULL)
- `token_id` (INTEGER, FOREIGN KEY -> queue_tokens.id, UNIQUE, NOT NULL)
- `overall_rating` (INTEGER, NOT NULL) -- 1 to 5
- `waiting_time_rating` (INTEGER, NOT NULL)
- `staff_support_rating` (INTEGER, NOT NULL)
- `cleanliness_rating` (INTEGER, NOT NULL)
- `comments` (TEXT, NULLABLE)
- `submitted_at` (TIMESTAMP)

### `audit_logs`
Tracks critical actions made by administrators and staff.
- `id` (SERIAL PRIMARY KEY)
- `user_id` (INTEGER, FOREIGN KEY -> users.id, NOT NULL)
- `action` (VARCHAR(100), NOT NULL) -- USER_REGISTRATION, UPDATE_QUEUE_SETTINGS, EMERGENCY_TRIGGERED
- `entity_type` (VARCHAR(50), NOT NULL)
- `entity_id` (INTEGER, NULLABLE)
- `previous_value` (TEXT, NULLABLE)
- `new_value` (TEXT, NULLABLE)
- `created_at` (TIMESTAMP)
