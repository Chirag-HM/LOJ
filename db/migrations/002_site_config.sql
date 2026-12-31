-- Shared admin-curated site configuration (recommended teams, etc.)
-- Run via: npm run db:migrate

CREATE TABLE IF NOT EXISTS site_config (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
