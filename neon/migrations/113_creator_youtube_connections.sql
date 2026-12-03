-- Only server-side PostgreSQL credentials can read the connector. One grant per user/channel.
CREATE TABLE IF NOT EXISTS creator_youtube_connections (
  user_id text PRIMARY KEY,
  channel_id text NOT NULL UNIQUE,
  connection_id uuid NOT NULL UNIQUE,
  encrypted_token text NOT NULL,
  connected_at timestamptz NOT NULL DEFAULT now(),
  next_consent_check_at timestamptz NOT NULL DEFAULT (now()+interval '25 days'),
  revoking_at timestamptz
);
CREATE INDEX IF NOT EXISTS creator_youtube_consent_due ON creator_youtube_connections(next_consent_check_at);
CREATE TABLE IF NOT EXISTS creator_youtube_oauth_states (
  user_id text PRIMARY KEY, state_hash text NOT NULL UNIQUE, verifier text NOT NULL,
  expires_at timestamptz NOT NULL, consumed boolean NOT NULL DEFAULT false
);
CREATE INDEX IF NOT EXISTS creator_youtube_oauth_expires ON creator_youtube_oauth_states(expires_at);
ALTER TABLE creator_youtube_connections ENABLE ROW LEVEL SECURITY;
ALTER TABLE creator_youtube_oauth_states ENABLE ROW LEVEL SECURITY;
