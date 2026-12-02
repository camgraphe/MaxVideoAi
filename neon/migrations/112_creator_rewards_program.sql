-- Private submissions and review evidence. Only the approved projection is public.
CREATE TABLE IF NOT EXISTS creator_reward_members (
  user_id text PRIMARY KEY, tracking_code text NOT NULL UNIQUE,
  joined_at timestamptz NOT NULL DEFAULT now(),
  inspection_day date, inspection_count integer NOT NULL DEFAULT 0,
  admitted_at timestamptz, admitted_by text, policy_version text,policy jsonb,
  CHECK ((admitted_at IS NULL) = (admitted_by IS NULL) AND (admitted_at IS NULL) = (policy_version IS NULL) AND (admitted_at IS NULL) = (policy IS NULL))
);
CREATE TABLE IF NOT EXISTS creator_reward_posts (
  id uuid PRIMARY KEY, user_id text NOT NULL REFERENCES creator_reward_members(user_id),
  platform text NOT NULL CHECK (platform IN ('youtube','instagram','tiktok','x')),
  original_post_id uuid REFERENCES creator_reward_posts(id),
  CHECK (original_post_id IS DISTINCT FROM id),
  post_key text NOT NULL, canonical_url text NOT NULL, proof_note text NOT NULL,
  submitted_at timestamptz NOT NULL DEFAULT now(), evidence jsonb NOT NULL, recheck_note text, recheck_at timestamptz,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','approved','rejected','withdrawn')),
  UNIQUE (user_id,platform,post_key)
);
CREATE UNIQUE INDEX IF NOT EXISTS creator_reward_verified_post
  ON creator_reward_posts(platform,post_key) WHERE status = 'approved';
CREATE INDEX IF NOT EXISTS creator_reward_posts_queue ON creator_reward_posts(submitted_at DESC,id);
CREATE TABLE IF NOT EXISTS creator_reward_verified_accounts (
  platform text NOT NULL, handle text NOT NULL, user_id text NOT NULL REFERENCES creator_reward_members(user_id),
  verified_by text NOT NULL, verified_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(platform,handle)
);
CREATE TABLE IF NOT EXISTS creator_reward_reviews (
  id bigserial PRIMARY KEY, post_id uuid NOT NULL REFERENCES creator_reward_posts(id),
  reviewer text NOT NULL, reviewed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  status text NOT NULL CHECK (status IN ('approved','rejected','withdrawn')), note text NOT NULL,
  author text, verified_views bigint CHECK (verified_views >= 0),
  organic_views bigint CHECK (organic_views BETWEEN 0 AND verified_views),
  organic_evidence text NOT NULL DEFAULT '', ownership_verified boolean NOT NULL,
  brand_verified boolean NOT NULL, disclosure_verified boolean NOT NULL,link_verified boolean NOT NULL,
  creator_note text,
  CHECK (status <> 'approved' OR (author IS NOT NULL AND verified_views IS NOT NULL AND ownership_verified AND brand_verified))
);
-- disclosure_verified attests that disclosure was present at publication, including on later reviews.
CREATE INDEX IF NOT EXISTS creator_reward_reviews_post ON creator_reward_reviews(post_id,id DESC);
CREATE TABLE IF NOT EXISTS creator_reward_issues (
  id uuid PRIMARY KEY, user_id text NOT NULL REFERENCES creator_reward_members(user_id),
  post_id uuid REFERENCES creator_reward_posts(id), kind text NOT NULL, period text NOT NULL,
  work_id uuid REFERENCES creator_reward_posts(id), policy_version text NOT NULL,
  amount_cents integer NOT NULL CHECK(amount_cents>0),
  CHECK (kind IN ('welcome','publication','crosspost','bonus')),
  CHECK ((kind='welcome') = (post_id IS NULL) AND (kind='welcome') = (work_id IS NULL)),
  UNIQUE (user_id,kind,period)
);
CREATE UNIQUE INDEX IF NOT EXISTS creator_reward_approved_work_network
  ON creator_reward_posts(COALESCE(original_post_id,id),platform) WHERE status='approved';
CREATE TABLE IF NOT EXISTS creator_reward_daily_clicks (
  user_id text NOT NULL REFERENCES creator_reward_members(user_id), day date NOT NULL,
  clicks bigint NOT NULL CHECK (clicks > 0), PRIMARY KEY(user_id,day)
);
