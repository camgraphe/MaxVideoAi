import { withDbTransaction, type TransactionQueryExecutor } from '@/lib/db';
import {
  CREATOR_REWARD_POLICY,
  type CreatorRewardPolicy,
  type CreatorAdminAction,
} from '@/lib/creator-rewards-contract';
import { resolveOriginalWork } from './work';
import { qualifyCreatorPost } from './qualification';
import { CreatorProgramError } from './input';
import { admitCreator, applyPostRewards } from './awards';

type ReviewAction = Extract<CreatorAdminAction, { action: 'review' }>;
type Approval = Extract<ReviewAction, { decision: 'approve' }>;
type PostRow = {
  id: string;
  user_id: string;
  platform: string;
  canonical_url: string;
  post_key: string;
  status: string;
  submitted_at: Date;
  recheck_note: string | null;
  recheck_at: Date | null;
  original_post_id: string | null;
  qualification_at: Date | null;
  first_qualified_at: Date | null;
};

async function bindVerifiedAccount(
  tx: TransactionQueryExecutor,
  post: PostRow,
  approval: Approval,
  adminId: string,
) {
  const author = approval.author.trim().normalize('NFKC').replace(/^@/, '').toLowerCase();
  if (!author || /[\s/@?#]/u.test(author))
    throw new CreatorProgramError(422, 'author_invalid', 'Indiquez le pseudonyme public du compte vérifié.');
  if (
    post.platform === 'tiktok' &&
    new URL(post.canonical_url).pathname.match(/^\/@([^/]+)\//)?.[1]?.toLowerCase() !== author
  )
    throw new CreatorProgramError(
      422,
      'author_mismatch',
      'Le compte TikTok contrôlé doit correspondre au lien du post.',
    );
  await tx.query(
    `INSERT INTO creator_reward_verified_accounts(platform,handle,user_id,verified_by)
      VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,
    [post.platform, author, post.user_id, adminId],
  );
  const [owner] = await tx.query<{ user_id: string }>(
    'SELECT user_id FROM creator_reward_verified_accounts WHERE platform=$1 AND handle=$2',
    [post.platform, author],
  );
  if (owner.user_id !== post.user_id)
    throw new CreatorProgramError(
      409,
      'creator_account_used',
      'Ce compte social est déjà vérifié pour un autre créateur.',
    );
}

export async function reviewPost(
  tx: TransactionQueryExecutor,
  adminId: string,
  action: ReviewAction,
  activePolicy = CREATOR_REWARD_POLICY,
  bonusThrough?: Date,
) {
  // Every modification of a creator's posts locks their membership first, so that a parent
  // cannot be withdrawn or regrouped between checking its status and awarding the crosspost.
  const [member] = await tx.query<{
    admitted_at: string | null;
    policy: CreatorRewardPolicy | null;
  }>(
    `
    SELECT m.admitted_at::text AS admitted_at,m.policy FROM creator_reward_members m JOIN creator_reward_posts p ON p.user_id=m.user_id
    WHERE p.id=$1 FOR UPDATE OF m`,
    [action.claimId],
  );
  if (!member) throw new CreatorProgramError(404, 'unknown_post', 'Publication introuvable.');
  const [post] = await tx.query<PostRow>('SELECT * FROM creator_reward_posts WHERE id=$1 FOR UPDATE', [
    action.claimId,
  ]);
  const status =
    action.decision === 'approve' ? 'approved' : action.decision === 'withdraw' ? 'withdrawn' : 'rejected';
  const approval = action.decision === 'approve' ? action : null;
  if (post.status === 'withdrawn' || post.status === 'rejected') {
    if (post.status === status) return;
    throw new CreatorProgramError(409, 'closed', 'Cette demande est clôturée.');
  }
  if (post.status === 'approved' && status === 'rejected')
    throw new CreatorProgramError(409, 'approved', 'Utilisez le retrait pour un post publié.');
  const originalId =
    approval?.originalClaimId === undefined ? post.original_post_id : approval.originalClaimId;
  if (
    (post.first_qualified_at || post.qualification_at || post.status === 'approved') &&
    post.original_post_id !== originalId
  )
    throw new CreatorProgramError(409, 'work_locked', 'Le groupe d’un post publié est fixé.');
  const original = approval
    ? await resolveOriginalWork(tx, post.user_id, post.id, post.platform, originalId, true)
    : null;
  if (approval && (member.policy ?? activePolicy).eligiblePlatforms.includes(post.platform))
    await bindVerifiedAccount(tx, post, approval, adminId);
  if (
    approval?.disclosureVerified &&
    approval.linkVerified &&
    member.policy?.eligiblePlatforms.includes(post.platform)
  ) {
    // Public visibility can be withdrawn, but a qualifying canonical publication cannot finance
    // a second person's wallet under a different handle or URL alias.
    await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [
      'creator_reward_post:' + post.post_key,
    ]);
    const [claimed] = await tx.query(
      `SELECT p.id FROM creator_reward_posts p
      JOIN creator_reward_members m ON m.user_id=p.user_id
      WHERE p.platform=$1 AND (p.post_key=$2 OR COALESCE(p.original_post_id,p.id)=$4) AND p.id<>$3 AND (p.first_qualified_at IS NOT NULL OR EXISTS(
        SELECT 1 FROM creator_reward_reviews r WHERE r.post_id=p.id AND r.status='approved'
          AND r.link_verified AND r.disclosure_verified AND r.reviewed_at>=m.admitted_at
          AND m.policy->'eligiblePlatforms' ? p.platform)) LIMIT 1`,
      [post.platform, post.post_key, post.id, originalId ?? post.id],
    );
    if (claimed)
      throw new CreatorProgramError(
        409,
        'reward_post_already_claimed',
        'Cette publication ou cette diffusion sur le même réseau a déjà été qualifiée.',
      );
  }
  // A public count can verify publication while the requested organic report is still arriving.
  const completeRecheck = adminId !== 'youtube-analytics' || approval?.organicViews != null;
  const fields = [
    post.id,
    adminId,
    status,
    action.note,
    approval?.author ?? null,
    approval?.verifiedViews ?? null,
    approval?.organicViews ?? null,
    approval?.organicEvidence ?? '',
    !!approval,
    !!approval,
    approval?.disclosureVerified ?? false,
    approval?.linkVerified ?? false,
    completeRecheck && post.recheck_at ? post.recheck_note ?? '' : null,
    approval?.disclosureVerified && approval.linkVerified ? member.admitted_at : null,
  ];
  // One audit event for identical retries. A requested recheck or a changed reading always records a new observation.
  const [review] = await tx.query<{ at: Date }>(
    `INSERT INTO creator_reward_reviews
    (post_id,reviewer,status,note,author,verified_views,organic_views,organic_evidence,ownership_verified,brand_verified,disclosure_verified,link_verified,creator_note)
    SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13
    WHERE $13::text IS NOT NULL OR NOT EXISTS (SELECT 1 FROM (SELECT * FROM creator_reward_reviews WHERE post_id=$1 ORDER BY id DESC LIMIT 1) r
      WHERE ($14::timestamptz IS NULL OR r.reviewed_at>=$14)
        AND r.reviewer=$2 AND ROW(r.status,r.note,r.author,r.verified_views,r.organic_views,r.organic_evidence,r.disclosure_verified,r.link_verified)
      IS NOT DISTINCT FROM ROW($3::text,$4::text,$5::text,$6::bigint,$7::bigint,$8::text,$11::boolean,$12::boolean))
    RETURNING reviewed_at AS at`,
    fields,
  );
  // The same official reading may now fit an adjusted budget. Keep the audit entry unique.
  if (!review && adminId !== 'youtube-analytics') return;
  if (review) {
    try {
      await tx.query(
        `UPDATE creator_reward_posts SET status=$2,original_post_id=$3,
        recheck_note=CASE WHEN $5 THEN NULL ELSE recheck_note END,
        recheck_at=CASE WHEN $5 THEN NULL ELSE recheck_at END,
        first_qualified_at=CASE WHEN $4 THEN COALESCE(first_qualified_at,clock_timestamp()) ELSE first_qualified_at END WHERE id=$1`,
        [
          post.id,
          status,
          originalId,
          !!(
            member.policy?.eligiblePlatforms.includes(post.platform) &&
            approval?.disclosureVerified &&
            approval.linkVerified
          ),
          completeRecheck,
        ],
      );
    } catch (error) {
      if ((error as { constraint?: string }).constraint === 'creator_reward_approved_work_network')
        throw new CreatorProgramError(
          409,
          'duplicate_network',
          'Cette création est déjà publiée sur ce réseau.',
        );
      if ((error as { constraint?: string }).constraint === 'creator_reward_verified_post')
        throw new CreatorProgramError(409, 'post_already_public', 'Ce post figure déjà dans la galerie.');
      throw error;
    }
    if (adminId !== 'youtube-analytics' && post.platform === 'youtube') {
      // Fence any observation fetched against an earlier human decision and wake a previously held post.
      await tx.query(
        `UPDATE creator_reward_posts SET verification_lease=NULL,verification_lease_until=NULL, verification_public=NULL,
       verification_next_at=CASE WHEN status='approved' THEN clock_timestamp() ELSE NULL END,
       verification_status=CASE WHEN status='approved' THEN 'pending' ELSE 'ended' END, verification_reason=NULL WHERE id=$1`,
        [post.id],
      );
    }
  }
  if (approval?.disclosureVerified && approval.linkVerified && member.policy)
    await applyPostRewards(tx, member.policy, activePolicy, {
      userId: post.user_id,
      postId: post.id,
      workId: originalId ?? post.id,
      platform: post.platform,
      views: approval.organicViews ?? 0,
      at: review?.at ?? new Date(),
      bonusThrough,
      submittedAt: original?.submitted_at ?? post.submitted_at,
    });
}
export async function runAdminAction(adminId: string, action: CreatorAdminAction) {
  if (action.action === 'admit') return withDbTransaction((tx) => admitCreator(tx, action.userId, adminId));
  if (action.action === 'qualify') {
    await withDbTransaction((tx) => qualifyCreatorPost(tx, adminId, action));
    const { verifyCreatorClaim } = await import('./verification');
    await verifyCreatorClaim(action.claimId);
    return;
  }
  return withDbTransaction((tx) => reviewPost(tx, adminId, action));
}
