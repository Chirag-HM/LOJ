-- Shared Reports Feed schema for Neon Postgres
-- Run via: npm run db:migrate

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  created_at timestamptz NOT NULL DEFAULT now(),
  author_name text NOT NULL CHECK (char_length(author_name) BETWEEN 1 AND 24),
  kind text NOT NULL CHECK (kind IN ('win', 'loss', 'alliance')),
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  body text NOT NULL DEFAULT '' CHECK (char_length(body) <= 800),
  stats jsonb NOT NULL DEFAULT '{}'::jsonb,
  tags text[] NOT NULL DEFAULT '{}'::text[],
  device_hash text NOT NULL,
  flag_count int NOT NULL DEFAULT 0,
  hidden bool NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS idx_reports_public_feed
  ON reports (hidden, created_at DESC, id DESC);

CREATE INDEX IF NOT EXISTS idx_reports_device_hash
  ON reports (device_hash);

CREATE TABLE IF NOT EXISTS reactions (
  report_id uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  device_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (report_id, device_hash)
);

CREATE TABLE IF NOT EXISTS flags (
  report_id uuid NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  device_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (report_id, device_hash)
);

CREATE TABLE IF NOT EXISTS rate_events (
  id bigserial PRIMARY KEY,
  device_hash text NOT NULL,
  ip_hash text NOT NULL,
  action text NOT NULL CHECK (action IN ('post', 'like', 'flag', 'admin_fail')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_rate_events_device
  ON rate_events (device_hash, action, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_rate_events_ip
  ON rate_events (ip_hash, action, created_at DESC);

CREATE TABLE IF NOT EXISTS blocked_devices (
  device_hash text PRIMARY KEY,
  reason text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
