-- A single short-lived scheduling window per canonical image engine.
-- No prompts, media, wallet data or runnable requests. Old state is ignored on read.
CREATE TABLE IF NOT EXISTS image_dispatch_windows (
  engine_id text PRIMARY KEY,
  state jsonb NOT NULL DEFAULT '{}'::jsonb,
  limited_at timestamptz
);
