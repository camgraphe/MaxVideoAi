import { query, type QueryExecutor } from '@/lib/db';
import type {
  CreatorAdminDashboard,
  CreatorClaim,
  CreatorDashboard,
  CreatorGalleryPost,
  CreatorMember,
  CreatorRewardKind,
} from '@/lib/creator-rewards-contract';
import { listCreatorCreditLots } from '@/server/creator-wallet';

const memberColumns = `m.user_id AS "userId",m.policy_version AS "policyVersion",m.policy, m.joined_at AS "joinedAt", m.admitted_at AS "admittedAt",
  (SELECT COALESCE(SUM(amount_cents),0)::int FROM creator_reward_issues i WHERE i.user_id=m.user_id) AS "issuedCents",
  ARRAY(SELECT platform||':'||handle FROM creator_reward_verified_accounts a WHERE a.user_id=m.user_id ORDER BY platform,handle) AS "verifiedHandles",
  '/r/' || m.tracking_code AS "trackingPath",
  (SELECT COALESCE(SUM(clicks),0)::float8 FROM creator_reward_daily_clicks c WHERE c.user_id=m.user_id) AS clicks`;

function postColumns(admin: boolean) {
  return `p.id,p.original_post_id AS "originalClaimId",COALESCE(p.original_post_id,p.id) AS "workId", p.user_id AS "userId", p.platform, p.canonical_url AS "postUrl", p.proof_note AS "proofNote",
    (SELECT COALESCE(SUM(amount_cents),0)::int FROM creator_reward_issues i WHERE i.post_id=p.id) AS "awardedCents",
    p.recheck_note AS "recheckNote",p.recheck_at AS "recheckAt",p.status, p.submitted_at AS "submittedAt", p.evidence,
    COALESCE((SELECT jsonb_agg(jsonb_build_object(
      'at',r.reviewed_at,'status',r.status,'note',${admin ? 'r.note' : "CASE WHEN r.status='rejected' THEN r.note ELSE '' END"},
      'author',r.author,'verifiedViews',r.verified_views,'organicViews',r.organic_views,
      'creatorNote',r.creator_note,'reviewer',${admin ? 'r.reviewer' : 'NULL'},'linkVerified',r.link_verified,'disclosureVerified',r.disclosure_verified,'organicEvidence',${admin ? 'r.organic_evidence' : "''"}
    ) ORDER BY r.id DESC) FROM creator_reward_reviews r WHERE r.post_id=p.id),'[]'::jsonb) AS history`;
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
    db.query<CreatorClaim>(
      `SELECT ${postColumns(true)} FROM creator_reward_posts p WHERE ($2::text IS NULL OR p.user_id=$2) ORDER BY p.submitted_at DESC,p.id LIMIT 51 OFFSET $1`,
      [offset, userId],
    ),
  ]);
  const nextOffset = members.length > 50 || claims.length > 50 ? offset + 50 : null;
  return { members: members.slice(0, 50), claims: claims.slice(0, 50), nextOffset };
}
export function listCreatorGallery(db: QueryExecutor = { query }) {
  return db.query<CreatorGalleryPost>(`SELECT p.platform,p.canonical_url AS "canonicalUrl",r.author,
    EXISTS(SELECT 1 FROM creator_reward_issues i WHERE i.post_id=p.id) AS rewarded,
    r.verified_views::float8 AS "verifiedViews",r.reviewed_at AS "observedAt"
    FROM creator_reward_posts p
    JOIN LATERAL (SELECT author, verified_views, reviewed_at FROM creator_reward_reviews
      WHERE post_id=p.id AND status='approved' ORDER BY id DESC LIMIT 1) r ON true
    WHERE p.status='approved' ORDER BY r.verified_views DESC,r.reviewed_at DESC,p.id LIMIT 100`);
}
