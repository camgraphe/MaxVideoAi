-- Separate provider receipts. No customer credit, wallet or generation changes.
-- The primary key is the root message (not a worker lease or a retry segment).
CREATE TABLE IF NOT EXISTS studio_source_settings (
  kind text PRIMARY KEY CHECK (kind IN ('page','search','youtube')),
  enabled boolean NOT NULL,
  revision integer NOT NULL DEFAULT 0 CHECK (revision >= 0),
  changed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  changed_by text
);
INSERT INTO studio_source_settings (kind,enabled) VALUES
  ('page',true),('search',true),('youtube',true) ON CONFLICT DO NOTHING;

CREATE TABLE IF NOT EXISTS studio_source_reads (
  user_id text NOT NULL,
  project_id text NOT NULL,
  request_id uuid NOT NULL,
  segment_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('page','search','youtube')),
  provider text NOT NULL CHECK (provider IN ('site','openai','google')),
  requested_model text,
  fingerprint text NOT NULL CHECK (fingerprint ~ '^[0-9a-f]{64}$'),
  state text NOT NULL DEFAULT 'reading' CHECK (state IN ('reading','ok','failed','unknown')),
  created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  finished_at timestamptz,
  outcome_code text CHECK (outcome_code IN ('unavailable','timeout','inaccessible','no_evidence','rejected','incomplete','unverified','upstream')),
  provider_request_id text,
  returned_model text,
  tariff text,
  input_tokens integer CHECK (input_tokens>=0),
  output_tokens integer CHECK (output_tokens>=0),
  video_tokens integer CHECK (video_tokens>=0),
  audio_tokens integer CHECK (audio_tokens>=0),
  cached_tokens integer CHECK (cached_tokens>=0),
  cache_write_tokens integer CHECK (cache_write_tokens>=0),
  cached_audio_tokens integer CHECK (cached_audio_tokens>=0),
  search_calls integer CHECK (search_calls>=0),
  min_nano_usd bigint CHECK (min_nano_usd>=0),
  max_nano_usd bigint CHECK (max_nano_usd>=min_nano_usd),
  notes jsonb,
  PRIMARY KEY (user_id,project_id,request_id),
  CHECK ((min_nano_usd IS NULL)=(max_nano_usd IS NULL)),
  CHECK ((state='reading')=(finished_at IS NULL)),
  CHECK (notes IS NULL OR state='ok'),
  CHECK (notes IS NULL OR (jsonb_typeof(notes)='object' AND octet_length(notes::text)<=32768)),
  CHECK ((kind='page' AND provider='site') OR (kind='youtube' AND provider='google') OR (kind='search' AND provider='openai'))
);
CREATE INDEX IF NOT EXISTS studio_source_reads_period ON studio_source_reads (created_at DESC,kind);
CREATE INDEX IF NOT EXISTS studio_source_reads_retention ON studio_source_reads (created_at) WHERE notes IS NOT NULL;
