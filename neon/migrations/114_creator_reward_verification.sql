-- A short lease fences stale API responses after an operator or another worker takes over.
ALTER TABLE creator_reward_posts
  ADD COLUMN IF NOT EXISTS verification_status text NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending','needs_review','waiting','verified','unavailable','ended')),
  ADD COLUMN IF NOT EXISTS verification_reason text,
  ADD COLUMN IF NOT EXISTS verification_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS verification_next_at timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS verification_lease uuid,
  ADD COLUMN IF NOT EXISTS verification_lease_until timestamptz,
  ADD COLUMN IF NOT EXISTS seen_public_once boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS verification_public boolean,
  ADD COLUMN IF NOT EXISTS first_qualified_at timestamptz,
  ADD COLUMN IF NOT EXISTS qualification_by text,
  ADD COLUMN IF NOT EXISTS qualification_at timestamptz;

UPDATE creator_reward_posts p SET first_qualified_at=q.first_at FROM (
  SELECT r.post_id,min(r.reviewed_at) AS first_at FROM creator_reward_reviews r
  JOIN creator_reward_posts prior ON prior.id=r.post_id JOIN creator_reward_members m ON m.user_id=prior.user_id
  WHERE r.status='approved' AND r.link_verified AND r.disclosure_verified
    AND r.reviewed_at>=m.admitted_at AND m.policy->'eligiblePlatforms' ? prior.platform GROUP BY r.post_id
) q WHERE p.id=q.post_id AND p.first_qualified_at IS NULL;

CREATE INDEX IF NOT EXISTS creator_reward_verifications_due
  ON creator_reward_posts(verification_next_at, id)
  WHERE platform='youtube' AND status IN ('submitted','approved');

-- The first qualifying draft is reserved even if later withdrawn or a connection is replaced.
CREATE TABLE IF NOT EXISTS creator_reward_first_drafts (
  post_id uuid PRIMARY KEY REFERENCES creator_reward_posts(id),
  user_id text NOT NULL UNIQUE REFERENCES creator_reward_members(user_id),
  channel_id text NOT NULL UNIQUE, connection_id text NOT NULL, video_id text NOT NULL UNIQUE,
  observed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  last_seen_at timestamptz NOT NULL DEFAULT clock_timestamp(), published_verified_at timestamptz
);

ALTER TABLE creator_reward_first_drafts ENABLE ROW LEVEL SECURITY;

-- Ownership, brand and public status can be verified even when a network withholds its view count.
DO $$
DECLARE old_check text;
BEGIN
  SELECT conname INTO old_check FROM pg_constraint
   WHERE conrelid='creator_reward_reviews'::regclass AND contype='c'
     AND pg_get_constraintdef(oid) LIKE '%verified_views IS NOT NULL%';
  IF old_check IS NOT NULL THEN
    EXECUTE format('ALTER TABLE creator_reward_reviews DROP CONSTRAINT %I',old_check);
  END IF;
  IF NOT EXISTS(SELECT FROM pg_constraint WHERE conrelid='creator_reward_reviews'::regclass
      AND conname='creator_reward_approval_evidence') THEN
    ALTER TABLE creator_reward_reviews ADD CONSTRAINT creator_reward_approval_evidence
      CHECK(status <> 'approved' OR (author IS NOT NULL AND ownership_verified AND brand_verified));
  END IF;
END $$;
