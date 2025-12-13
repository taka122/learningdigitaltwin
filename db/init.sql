-- Enable UUID generation.
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Initializes a simple table for behaviour logs.
CREATE TABLE IF NOT EXISTS activity_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  label TEXT,
  created_at TIMESTAMPTZ DEFAULT now()
);

-- Study sessions table for local dev parity with Supabase.
CREATE TABLE IF NOT EXISTS study_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL DEFAULT 'demo-user',
  start_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  end_time TIMESTAMPTZ,
  duration_min INTEGER,
  focus INTEGER CHECK (focus BETWEEN 1 AND 5),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT one_active_session_per_user UNIQUE (user_id, end_time) DEFERRABLE INITIALLY IMMEDIATE
);

CREATE TABLE IF NOT EXISTS break_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id TEXT NOT NULL DEFAULT 'demo-user',
  start_time TIMESTAMPTZ NOT NULL DEFAULT now(),
  end_time TIMESTAMPTZ,
  duration_min INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT one_active_break_per_user UNIQUE (user_id, end_time) DEFERRABLE INITIALLY IMMEDIATE
);

CREATE OR REPLACE VIEW daily_activity_totals AS
WITH study AS (
  SELECT
    user_id,
    DATE(start_time) AS day,
    SUM(
      COALESCE(
        duration_min,
        GREATEST(0, ROUND(EXTRACT(EPOCH FROM COALESCE(end_time, now()) - start_time) / 60))
      )
    )::INT AS study_minutes,
    COUNT(*) AS study_sessions
  FROM study_sessions
  GROUP BY 1, 2
),
breaks AS (
  SELECT
    user_id,
    DATE(start_time) AS day,
    SUM(
      COALESCE(
        duration_min,
        GREATEST(0, ROUND(EXTRACT(EPOCH FROM COALESCE(end_time, now()) - start_time) / 60))
      )
    )::INT AS break_minutes,
    COUNT(*) AS break_sessions
  FROM break_sessions
  GROUP BY 1, 2
)
SELECT
  COALESCE(s.user_id, b.user_id) AS user_id,
  COALESCE(s.day, b.day) AS day,
  COALESCE(s.study_minutes, 0) AS study_minutes,
  COALESCE(b.break_minutes, 0) AS break_minutes,
  COALESCE(s.study_sessions, 0) AS study_sessions,
  COALESCE(b.break_sessions, 0) AS break_sessions
FROM study s
FULL OUTER JOIN breaks b
  ON s.user_id = b.user_id AND s.day = b.day;

-- Optional seed row to verify connectivity.
INSERT INTO activity_logs (label)
VALUES ('hello from docker compose')
ON CONFLICT DO NOTHING;
