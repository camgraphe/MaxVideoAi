import { query, type QueryExecutor } from '@/lib/db';
import type {
  CreatorAdminClaim,
  CreatorAdminDashboard,
  CreatorClaim,
  CreatorDashboard,
  CreatorGalleryPost,
  CreatorMember,
  CreatorRewardKind,
} from '@/lib/creator-rewards-contract';
import { CREATOR_REWARD_POLICY } from '@/lib/creator-rewards-contract';
import { listCreatorCreditLots } from '@/server/creator-wallet';
import { creatorFinalReportGraceDays, creatorYouTubeVerificationEnabled } from './verification';

const memberColumns = `m.user_id AS "userId",m.policy_version AS "policyVersion",m.policy, m.joined_at AS "joinedAt", m.admitted_at AS "admittedAt",
  (SELECT COALESCE(SUM(amount_cents),0)::int FROM creator_reward_issues i WHERE i.user_id=m.user_id) AS "issuedCents",
  jsonb_build_object('used', (SELECT COUNT(DISTINCT i.post_id)::int FROM creator_reward_issues i
      JOIN creator_reward_posts p ON p.id=i.post_id WHERE i.user_id=m.user_id
      AND date_trunc('month', p.submitted_at AT TIME ZONE 'UTC') = date_trunc('month', now() AT TIME ZONE 'UTC')),
    'limit', ${CREATOR_REWARD_POLICY.monthlyPostLimit},
    'resetsAt', (date_trunc('month', now() AT TIME ZONE 'UTC') + interval '1 month') AT TIME ZONE 'UTC') AS "monthlyUsage",
  ARRAY(SELECT platform||':'||handle FROM creator_reward_verified_accounts a WHERE a.user_id=m.user_id ORDER BY platform,handle) AS "verifiedHandles",
  '/r/' || m.tracking_code AS "trackingPath",
  (SELECT COALESCE(SUM(clicks),0)::float8 FROM creator_reward_daily_clicks c WHERE c.user_id=m.user_id) AS clicks`;

function postColumns(admin: boolean) {
  return `p.id,p.original_post_id AS "originalClaimId",COALESCE(p.original_post_id,p.id) AS "workId", p.user_id AS "userId", p.platform, p.canonical_url AS "postUrl", p.proof_note AS "proofNote",
    (SELECT COALESCE(SUM(amount_cents),0)::int FROM creator_reward_issues i WHERE i.post_id=p.id) AS "awardedCents",
    (p.status='approved' AND p.first_qualified_at IS NOT NULL
      AND NOT EXISTS(SELECT 1 FROM creator_reward_issues WHERE post_id=p.id)
      AND (SELECT COUNT(DISTINCT i.post_id) FROM creator_reward_issues i
        JOIN creator_reward_posts paid ON paid.id=i.post_id WHERE i.user_id=p.user_id
        AND date_trunc('month', paid.submitted_at AT TIME ZONE 'UTC') =
          date_trunc('month', p.submitted_at AT TIME ZONE 'UTC')) >= ${CREATOR_REWARD_POLICY.monthlyPostLimit}) AS "monthlyLimitReached",
    p.recheck_note AS "recheckNote",p.recheck_at AS "recheckAt",p.status, p.submitted_at AS "submittedAt", p.evidence,
    CASE WHEN p.platform='youtube' THEN (
      SELECT jsonb_build_object('status',a.status,'reason',a.reason,'checkedAt',p.verification_checked_at,
        'qualifiedAt',p.qualification_at,'nextCheckAt',CASE WHEN a.status IN ('pending','waiting','verified','unavailable')
        THEN p.verification_next_at END)
      FROM creator_reward_members m
      LEFT JOIN creator_reward_posts parent ON parent.id=p.original_post_id
      LEFT JOIN creator_youtube_connections c ON c.user_id=m.user_id AND c.revoking_at IS NULL
      CROSS JOIN LATERAL (SELECT COALESCE(parent.submitted_at,p.submitted_at)+make_interval(days=>(m.policy->>'observationDays')::int) AS close_at) term
      CROSS JOIN LATERAL (SELECT CASE
        WHEN p.status IN ('rejected','withdrawn') THEN 'closed'
        WHEN m.admitted_at IS NULL THEN 'admission_required'
        WHEN term.close_at<=now() AND (p.status<>'approved' OR p.first_qualified_at IS NULL
          OR p.first_qualified_at>term.close_at OR now()>=term.close_at+make_interval(days=>${creatorFinalReportGraceDays})) THEN 'window_closed'
        WHEN ${!creatorYouTubeVerificationEnabled()} THEN 'manual_mode'
        WHEN c.user_id IS NULL THEN 'connect_youtube'
        WHEN term.close_at<=now() AND p.verification_next_at IS NOT NULL THEN 'awaiting_final_report'
        ELSE p.verification_reason END AS reason) r
      CROSS JOIN LATERAL (SELECT CASE
        WHEN r.reason IN ('closed','window_closed') THEN 'ended'
        WHEN r.reason IN ('manual_mode','admission_required') THEN 'needs_review'
        WHEN r.reason='connect_youtube' THEN 'needs_connection'
        WHEN r.reason='awaiting_final_report' THEN 'waiting'
        ELSE p.verification_status END AS status,r.reason) a
      WHERE m.user_id=p.user_id
    ) END AS automation,
    COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'at',r.reviewed_at,'status',r.status,'note',${admin ? 'r.note' : "CASE WHEN r.status='rejected' THEN r.note ELSE '' END"},
      'author',r.author,'verifiedViews',r.verified_views,'organicViews',r.organic_views,
      'source',CASE WHEN r.reviewer='youtube-analytics' THEN 'youtube-analytics' ELSE 'team' END, 'creatorNote',r.creator_note,'reviewer',${admin ? 'r.reviewer' : 'NULL'},'linkVerified',r.link_verified,'disclosureVerified',r.disclosure_verified,'organicEvidence',${admin ? 'r.organic_evidence' : "''"}
    ) ORDER BY r.id DESC) FROM creator_reward_reviews r WHERE r.post_id=p.id AND (r.reviewer<>'youtube-analytics' OR r.reviewed_at>=now()-interval '30 days')),'[]'::jsonb) AS history`;
}
export async function readCreatorDashboard(
  userId: string,
  db: QueryExecutor = { query },
): Promise<CreatorDashboard> {
  const [members, claims, lots, issues] = await Promise.all([
    db.query<CreatorMember>(`SELECT ${memberColumns} FROM creator_reward_members m WHERE m.user_id=$1`, [
      userId,
    ]),
    db.query<CreatorClaim>(
      `SELECT ${postColumns(false)} FROM creator_reward_posts p WHERE p.user_id=$1 ORDER BY p.submitted_at DESC,p.id`,
      [userId],
    ),
    listCreatorCreditLots(db, userId),
    db.query<{ id: string; kind: CreatorRewardKind; postId: string | null }>(
      'SELECT id,kind,post_id AS "postId" FROM creator_reward_issues WHERE user_id=$1',
      [userId],
    ),
  ]);
  const issueById = new Map(issues.map((issue) => [issue.id, issue]));
  return {
    member: members[0] ?? null,
    claims,
    lots: lots.flatMap((lot) => {
      const issue = issueById.get(lot.claimId);
      return issue ? [{ ...lot, kind: issue.kind, postId: issue.postId }] : [];
    }),
  };
}
export async function readAdminDashboard(
  offset = 0,
  userId: string | null = null,
  db: QueryExecutor = { query },
): Promise<CreatorAdminDashboard> {
  const [members, claims] = await Promise.all([
    db.query<CreatorMember>(
      `SELECT ${memberColumns} FROM creator_reward_members m WHERE ($2::text IS NULL OR m.user_id=$2) ORDER BY m.joined_at DESC,m.user_id LIMIT 51 OFFSET $1`,
      [offset, userId],
    ),
    db.query<CreatorAdminClaim>(
      `SELECT ${postColumns(true)}, jsonb_build_object(
        'admitted',owner.admitted_at IS NOT NULL,'trackingPath','/r/' || owner.tracking_code,
        'platformEligible',COALESCE(owner.policy->'eligiblePlatforms',$3::jsonb) ? p.platform,
        'observedFrom',COALESCE(original.submitted_at,p.submitted_at),
        'observedUntil',COALESCE(original.submitted_at,p.submitted_at)
          + make_interval(secs=>COALESCE((owner.policy->>'observationDays')::int,$4)*86400.0)
       ) AS "reviewAccount"
       FROM creator_reward_posts p JOIN creator_reward_members owner ON owner.user_id=p.user_id
       LEFT JOIN creator_reward_posts original ON original.id=p.original_post_id
       WHERE ($2::text IS NULL OR p.user_id=$2)
       ORDER BY p.recheck_at ASC NULLS LAST,p.submitted_at DESC,p.id LIMIT 51 OFFSET $1`,
      [offset, userId, JSON.stringify(CREATOR_REWARD_POLICY.eligiblePlatforms), CREATOR_REWARD_POLICY.observationDays],
    ),
  ]);
  const nextOffset = members.length > 50 || claims.length > 50 ? offset + 50 : null;
  return {
    members: members.slice(0, 50),
    claims: claims.slice(0, 50),
    nextOffset,
  };
}
export function listCreatorGallery(db: QueryExecutor = { query }) {
  return db.query<CreatorGalleryPost>(`SELECT p.platform,p.canonical_url AS "canonicalUrl",r.author,
    EXISTS(SELECT 1 FROM creator_reward_issues i WHERE i.post_id=p.id) AS rewarded,
    r.verified_views::float8 AS "verifiedViews",r.reviewed_at AS "observedAt"
    FROM creator_reward_posts p
    JOIN LATERAL (SELECT author, verified_views, reviewed_at FROM creator_reward_reviews
      WHERE post_id=p.id AND status='approved' AND (reviewer<>'youtube-analytics' OR reviewed_at>=now()-interval '30 days') ORDER BY (verified_views IS NOT NULL) DESC, id DESC LIMIT 1) r ON true
    WHERE p.status='approved' AND p.verification_public IS DISTINCT FROM false ORDER BY r.verified_views DESC NULLS LAST,r.reviewed_at DESC,p.id LIMIT 100`);
}
