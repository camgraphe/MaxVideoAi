import type { TransactionQueryExecutor } from '@/lib/db';
import { CreatorProgramError } from './input';

export async function resolveOriginalWork(
  tx: TransactionQueryExecutor,
  userId: string,
  id: string,
  platform: string,
  originalId: string | null,
  approving: boolean,
) {
  if (!originalId) return null;
  const [original] = await tx.query<{ id: string; platform: string; status: string; submitted_at: Date }>(
    `
    SELECT id,platform,status,submitted_at FROM creator_reward_posts WHERE id=$1 AND user_id=$2 AND original_post_id IS NULL
      AND id<>$3 AND status IN ('submitted','approved')`,
    [originalId, userId, id],
  );
  if (!original || (approving && original.status !== 'approved'))
    throw new CreatorProgramError(
      422,
      'original_unavailable',
      'Choisissez un original du même compte, validé avant la republication.',
    );
  if (platform === original.platform)
    throw new CreatorProgramError(422, 'same_platform', 'Une republication doit utiliser un autre réseau.');
  const [child] = await tx.query('SELECT id FROM creator_reward_posts WHERE original_post_id=$1 LIMIT 1', [
    id,
  ]);
  if (child)
    throw new CreatorProgramError(
      409,
      'work_has_reposts',
      'Des republications dépendent déjà de cet original.',
    );
  return original;
}
