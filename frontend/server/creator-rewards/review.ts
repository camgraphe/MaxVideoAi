import { withDbTransaction, type TransactionQueryExecutor } from '@/lib/db';
import {
  CREATOR_REWARD_POLICY,
  type CreatorRewardPolicy,
  type CreatorAdminAction,
} from '@/lib/creator-rewards-contract';
import { resolveOriginalWork } from './work';
import { CreatorProgramError } from './input';
import { admitCreator, applyPostRewards } from './awards';

type ReviewAction = Extract<CreatorAdminAction, { action: 'review' }>;
type Approval = Extract<ReviewAction, { decision: 'approve' }>;
type PostRow = {
  id: string;
  user_id: string;
  platform: string;
  canonical_url: string;
  status: string;
  submitted_at: Date;
  recheck_note: string | null;
  original_post_id: string | null;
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

export async function reviewPost(tx: TransactionQueryExecutor, adminId: string, action: ReviewAction) {
  // Every modification of a creator's posts locks their membership first, so that a parent
  // cannot be withdrawn or regrouped between checking its status and awarding the crosspost.
  const [member] = await tx.query<{ admitted_at: Date | null; policy: CreatorRewardPolicy | null }>(
    `
    SELECT m.admitted_at,m.policy FROM creator_reward_members m JOIN creator_reward_posts p ON p.user_id=m.user_id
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
  if (post.status === 'approved' && post.original_post_id !== originalId)
    throw new CreatorProgramError(409, 'work_locked', 'Le groupe d’un post publié est fixé.');
  const original = approval
    ? await resolveOriginalWork(tx, post.user_id, post.id, post.platform, originalId, true)
    : null;
  if (approval && (member.policy ?? CREATOR_REWARD_POLICY).eligiblePlatforms.includes(post.platform))
    await bindVerifiedAccount(tx, post, approval, adminId);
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
    post.recheck_note,
  ];
  // One audit event for identical retries. A requested recheck or a changed reading always records a new observation.
  const [review] = await tx.query<{ at: Date }>(
    `INSERT INTO creator_reward_reviews
    (post_id,reviewer,status,note,author,verified_views,organic_views,organic_evidence,ownership_verified,brand_verified,disclosure_verified,link_verified,creator_note)
    SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13
    WHERE $13::text IS NOT NULL OR NOT EXISTS (SELECT 1 FROM (SELECT * FROM creator_reward_reviews WHERE post_id=$1 ORDER BY id DESC LIMIT 1) r
      WHERE ROW(r.status,r.note,r.author,r.verified_views,r.organic_views,r.organic_evidence,r.disclosure_verified,r.link_verified)
      IS NOT DISTINCT FROM ROW($3::text,$4::text,$5::text,$6::bigint,$7::bigint,$8::text,$11::boolean,$12::boolean))
    RETURNING reviewed_at AS at`,
    fields,
  );
  if (!review) return;
  try {
    await tx.query(
      'UPDATE creator_reward_posts SET status=$2,original_post_id=$3,recheck_note=NULL,recheck_at=NULL WHERE id=$1',
      [post.id, status, originalId],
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
  if (approval?.disclosureVerified && approval.linkVerified && member.policy)
    await applyPostRewards(tx, member.policy, {
      userId: post.user_id,
      postId: post.id,
      workId: originalId ?? post.id,
      platform: post.platform,
      views: approval.organicViews ?? 0,
      at: review.at,
      submittedAt: original?.submitted_at ?? post.submitted_at,
    });
}
export function runAdminAction(adminId: string, action: CreatorAdminAction) {
  if (action.action === 'admit') return withDbTransaction((tx) => admitCreator(tx, action.userId, adminId));
  return withDbTransaction((tx) => reviewPost(tx, adminId, action));
}
