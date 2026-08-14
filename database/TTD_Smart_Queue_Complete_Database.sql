-- TTD Smart Queue Complete Database Schema for Supabase PostgreSQL

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. USERS Table
CREATE TABLE IF NOT EXISTS users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL,
  role text NOT NULL CHECK (role IN ('ADMIN', 'STAFF', 'PILGRIM')),
  full_name text NOT NULL,
  mobile_number text UNIQUE,
  preferred_language text DEFAULT 'en',
  is_active boolean DEFAULT true,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 2. LOCATIONS Table
CREATE TABLE IF NOT EXISTS locations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  latitude double precision NOT NULL,
  longitude double precision NOT NULL,
  capacity int NOT NULL DEFAULT 1000,
  created_at timestamptz DEFAULT now()
);

-- 3. QUEUES Table
CREATE TABLE IF NOT EXISTS queues (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text UNIQUE NOT NULL,
  location_id uuid REFERENCES locations(id) ON DELETE SET NULL,
  capacity int NOT NULL DEFAULT 500,
  current_count int DEFAULT 0,
  processing_rate_per_minute double precision DEFAULT 2.0,
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'BUSY', 'PAUSED', 'CLOSED', 'EMERGENCY')),
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 4. PILGRIMS Table
CREATE TABLE IF NOT EXISTS pilgrims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_number text UNIQUE NOT NULL,
  name text NOT NULL,
  mobile text NOT NULL,
  email text,
  queue_id uuid REFERENCES queues(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING', 'CALLED', 'ENTERED', 'COMPLETED', 'EXPIRED', 'CANCELLED')),
  darshan_type text DEFAULT 'General Darshan',
  reporting_time timestamptz,
  estimated_entry_time timestamptz,
  estimated_darshan_time timestamptz,
  actual_entry_time timestamptz,
  actual_exit_time timestamptz,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 5. CROWD_DATA Table
CREATE TABLE IF NOT EXISTS crowd_data (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp timestamptz NOT NULL DEFAULT now(),
  location_id uuid REFERENCES locations(id) ON DELETE CASCADE,
  crowd_count int NOT NULL DEFAULT 0,
  occupancy_percent numeric NOT NULL DEFAULT 0.0,
  created_at timestamptz DEFAULT now()
);

-- 6. CROWD_PREDICTIONS Table
CREATE TABLE IF NOT EXISTS crowd_predictions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timestamp timestamptz NOT NULL DEFAULT now(),
  location_id uuid REFERENCES locations(id) ON DELETE CASCADE,
  horizon text NOT NULL CHECK (horizon IN ('1h', '3h', '6h', '12h')),
  predicted_count int NOT NULL DEFAULT 0,
  confidence numeric NOT NULL DEFAULT 1.0,
  risk_level text NOT NULL DEFAULT 'LOW',
  recommended_action text,
  created_at timestamptz DEFAULT now()
);

-- 7. QUEUE_ALLOCATIONS Table
CREATE TABLE IF NOT EXISTS queue_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  pilgrim_id uuid REFERENCES pilgrims(id) ON DELETE CASCADE,
  queue_id uuid REFERENCES queues(id) ON DELETE CASCADE,
  estimated_wait_minutes int NOT NULL DEFAULT 0,
  reason text,
  score numeric NOT NULL DEFAULT 0.0,
  created_at timestamptz DEFAULT now()
);

-- 8. ALERTS Table
CREATE TABLE IF NOT EXISTS alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  type text NOT NULL CHECK (type IN ('CROWD_SURGE', 'QUEUE_OVERFLOW', 'MEDICAL_EMERGENCY', 'GATE_CONGESTION', 'SECURITY_ALERT', 'INFRASTRUCTURE_ISSUE')),
  severity text NOT NULL CHECK (severity IN ('INFO', 'WARNING', 'HIGH', 'CRITICAL')),
  message text NOT NULL,
  location_id uuid REFERENCES locations(id) ON DELETE SET NULL,
  resolved boolean DEFAULT false,
  created_at timestamptz DEFAULT now(),
  resolved_at timestamptz
);

-- 9. STAFF Table
CREATE TABLE IF NOT EXISTS staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  name text NOT NULL,
  department text NOT NULL,
  location_id uuid REFERENCES locations(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'BUSY', 'EMERGENCY', 'OFFLINE')),
  current_task text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

-- 10. NOTIFICATIONS Table
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  type text NOT NULL CHECK (type IN ('QUEUE', 'CROWD', 'ALERT', 'TOKEN', 'SYSTEM', 'STAFF')),
  title text NOT NULL,
  message text NOT NULL,
  is_read boolean DEFAULT false,
  created_at timestamptz DEFAULT now()
);

-- 11. AI_CONVERSATIONS Table
CREATE TABLE IF NOT EXISTS ai_conversations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  language text NOT NULL,
  message text NOT NULL,
  response text NOT NULL,
  metadata jsonb DEFAULT '{}'::jsonb,
  created_at timestamptz DEFAULT now()
);

-- 12. SYSTEM_METRICS Table
CREATE TABLE IF NOT EXISTS system_metrics (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  metric_name text NOT NULL,
  metric_value numeric NOT NULL,
  timestamp timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz DEFAULT now()
);

-- Indexes for performance optimization
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_mobile ON users(mobile_number);
CREATE INDEX IF NOT EXISTS idx_pilgrims_token ON pilgrims(token_number);
CREATE INDEX IF NOT EXISTS idx_crowd_data_location ON crowd_data(location_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_crowd_predictions_location ON crowd_predictions(location_id, timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_alerts_resolved ON alerts(resolved);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_system_metrics_name ON system_metrics(metric_name, timestamp DESC);
