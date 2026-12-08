-- Bind the inclusive start and exclusive end as UTC calendar dates ($1 and $2).
-- Supply the current admin/account exclusion IDs as a non-null text[] ($3).
WITH bounds AS (
  SELECT $1::date AS from_day, $2::date AS to_day,
         $1::date::timestamp AT TIME ZONE 'UTC' AS from_ts,
         $2::date::timestamp AT TIME ZONE 'UTC' AS to_ts
), included_creators AS (
  SELECT user_id, tracking_code, joined_at
  FROM creator_reward_members
  WHERE user_id <> ALL($3::text[])
), visits AS (
  SELECT COALESCE(SUM(d.clicks), 0)::bigint AS recorded_clicks
  FROM creator_reward_daily_clicks d
  JOIN included_creators m ON m.user_id=d.user_id
  CROSS JOIN bounds b
  WHERE d.day>=b.from_day AND d.day<b.to_day
), funded_wallets AS (
  SELECT COUNT(DISTINCT r.user_id) AS attributed_first_external_wallet_payers
  FROM app_receipts r
  JOIN included_creators m ON m.tracking_code=r.metadata->>'first_touch_content'
  CROSS JOIN bounds b
  WHERE r.type='topup' AND r.amount_cents>0 AND r.stripe_payment_intent_id IS NOT NULL
    AND r.user_id<>ALL($3::text[]) AND r.user_id<>m.user_id
    AND r.created_at>=b.from_ts AND r.created_at<b.to_ts AND r.created_at>=m.joined_at
    AND r.metadata->'stripe_livemode'='true'::jsonb
    AND r.metadata->>'analytics_consent'='granted'
    AND r.metadata->>'first_recorded_external_payment'='true'
    AND r.metadata->>'first_touch_source'='creator'
    AND r.metadata->>'first_touch_medium'='referral'
    AND r.metadata->>'first_touch_campaign'='creator-pilot'
), posts AS (
  SELECT COUNT(*) AS submitted_posts
  FROM creator_reward_posts p JOIN included_creators m ON m.user_id=p.user_id
  CROSS JOIN bounds b
  WHERE p.submitted_at>=b.from_ts AND p.submitted_at<b.to_ts
), decisions AS (
  SELECT COUNT(*) AS manual_decisions
  FROM creator_reward_reviews r JOIN creator_reward_posts p ON p.id=r.post_id
  JOIN included_creators m ON m.user_id=p.user_id CROSS JOIN bounds b
  WHERE r.reviewed_at>=b.from_ts AND r.reviewed_at<b.to_ts
    AND r.reviewer NOT IN ('youtube-analytics', p.user_id)
), lots AS (
  SELECT COALESCE(SUM(r.amount_cents), 0)::bigint AS issued_creator_cents
  FROM app_receipts r JOIN included_creators m ON m.user_id=r.user_id CROSS JOIN bounds b
  WHERE r.type='discount' AND r.currency='USD' AND r.billing_product_key='creator_reward'
    AND r.metadata ? 'creator_issue' AND r.created_at>=b.from_ts AND r.created_at<b.to_ts
), spending AS (
  SELECT COALESCE(SUM(a.spent_cents), 0)::bigint AS allocated_creator_cents
  FROM creator_wallet_allocations a JOIN app_receipts r ON r.id=a.charge_id
  JOIN included_creators m ON m.user_id=r.user_id CROSS JOIN bounds b
  WHERE r.created_at>=b.from_ts AND r.created_at<b.to_ts
), restores AS (
  SELECT COALESCE(SUM(a.creator_cents), 0)::bigint AS restored_creator_cents
  FROM creator_wallet_refunds a JOIN app_receipts r ON r.id=a.refund_id
  JOIN included_creators m ON m.user_id=r.user_id CROSS JOIN bounds b
  WHERE r.created_at>=b.from_ts AND r.created_at<b.to_ts
)
SELECT b.from_day, b.to_day, visits.*, funded_wallets.*, posts.*, decisions.*, lots.*, spending.*, restores.*
FROM bounds b CROSS JOIN visits CROSS JOIN funded_wallets CROSS JOIN posts CROSS JOIN decisions
CROSS JOIN lots CROSS JOIN spending CROSS JOIN restores
WHERE b.from_day < b.to_day
