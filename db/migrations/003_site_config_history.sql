-- History snapshots for shared admin-curated site configuration
-- Keeps the last 20 entries per key (pruned on every publish, reset, or restore)

CREATE TABLE IF NOT EXISTS site_config_history (
  id bigserial PRIMARY KEY,
  key text NOT NULL,
  value jsonb NOT NULL,
  action text NOT NULL CHECK (action IN ('publish', 'reset', 'restore')),
  created_at timestamptz NOT NULL DEFAULT now(),
  ip_hash text NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_site_config_history_key_time
  ON site_config_history (key, created_at DESC, id DESC);
