import type { TransactionQueryExecutor } from '@/lib/db';
import type { CreatorAdminAction } from '@/lib/creator-rewards-contract';
import { CreatorProgramError } from './input';
import { resolveOriginalWork } from './work';

export async function qualifyCreatorPost(
  tx: TransactionQueryExecutor,
  reviewer: string,
  action: Extract<CreatorAdminAction, { action: 'qualify' }>,
) {
  await tx.query(
    'SELECT m.user_id FROM creator_reward_members m JOIN creator_reward_posts p ON p.user_id=m.user_id WHERE p.id=$1 FOR UPDATE OF m',
    [action.claimId],
  );
  const [post] = await tx.query<{
    id: string;
    user_id: string;
    platform: string;
    status: string;
    original_post_id: string | null;
    qualification_at: Date | null;
    first_qualified_at: Date | null;
  }>(
    'SELECT id,user_id,platform,status,original_post_id,qualification_at,first_qualified_at FROM creator_reward_posts WHERE id=$1 FOR UPDATE',
    [action.claimId],
  );
  if (!post) throw new CreatorProgramError(404, 'unknown_post', 'Publication introuvable.');
  if (post.platform !== 'youtube' || !['submitted', 'approved'].includes(post.status))
    throw new CreatorProgramError(
      409,
      'qualification_closed',
      'Cette publication ne peut pas être qualifiée pour le contrôle YouTube.',
    );
  if (!action.disclosureAtPublication)
    throw new CreatorProgramError(
      422,
      'disclosure_required',
      'Vérifiez la déclaration dans la version préparée ou dès sa mise en ligne.',
    );
  if (
    (post.qualification_at || post.first_qualified_at || post.status === 'approved') &&
    post.original_post_id !== action.originalClaimId
  )
    throw new CreatorProgramError(409, 'work_locked', 'Le groupe de cette publication est déjà fixé.');
  if (post.qualification_at) return;
  await resolveOriginalWork(tx, post.user_id, post.id, post.platform, action.originalClaimId, false);
  await tx.query(
    `UPDATE creator_reward_posts SET original_post_id=$2,qualification_by=$3,
      qualification_at=clock_timestamp(),verification_status='pending',verification_reason='team_qualified',
      verification_next_at=clock_timestamp(),verification_lease=NULL,verification_lease_until=NULL WHERE id=$1`,
    [post.id, action.originalClaimId, reviewer],
  );
}
