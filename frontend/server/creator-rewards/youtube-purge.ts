import { withDbTransaction, type TransactionQueryExecutor } from '@/lib/db';
import { isCreatorRewardsEnabled } from '@/config/creator-rewards';

/** Call in the consent-removal transaction, with the member locked before the connection.
 * The submitted URL, human findings and internal wallet decisions have an independent source. */
export async function purgeCreatorYouTubeEvidence(tx: TransactionQueryExecutor, userId: string) {
  await tx.query(
    `DELETE FROM creator_reward_reviews r USING creator_reward_posts p WHERE
    p.id=r.post_id AND p.user_id=$1 AND r.reviewer='youtube-analytics'`,
    [userId],
  );
  await tx.query(
    `DELETE FROM creator_reward_verified_accounts
    WHERE user_id=$1 AND platform='youtube' AND verified_by='youtube-analytics'`,
    [userId],
  );
  // Keep the used pilot slot, without keeping the provider channel, connection or media identifier.
  await tx.query(
    `UPDATE creator_reward_first_drafts SET channel_id='deleted:'||post_id,
    connection_id='',video_id='deleted:'||post_id,published_verified_at=NULL WHERE user_id=$1`,
    [userId],
  );
  await tx.query(
    `UPDATE creator_reward_posts p SET verification_lease=NULL,verification_lease_until=NULL,
    verification_status='unavailable',verification_reason='source_unavailable',verification_checked_at=NULL,verification_next_at=NULL,
    verification_public=NULL,
    status=CASE WHEN p.status='approved' AND (p.verification_public IS FALSE OR NOT EXISTS
      (SELECT FROM creator_reward_reviews r WHERE r.post_id=p.id AND r.status='approved'))
      THEN 'submitted' ELSE p.status END
    WHERE p.user_id=$1 AND p.platform='youtube'`,
    [userId],
  );
}

// Limit provider evidence retained between checks even if the user remains connected.
// The public and private projections also enforce this cutoff while cleanup is catching up.
export async function pruneStaleCreatorYouTubeEvidence(tx: TransactionQueryExecutor) {
  const members = await tx.query<{
    user_id: string;
  }>(`SELECT m.user_id FROM creator_reward_members m WHERE EXISTS(
    SELECT FROM creator_reward_posts p JOIN creator_reward_reviews r ON r.post_id=p.id WHERE p.user_id=m.user_id
      AND r.reviewer='youtube-analytics' AND r.reviewed_at<now()-interval '30 days')
    OR EXISTS(SELECT FROM creator_reward_first_drafts d WHERE d.user_id=m.user_id AND d.connection_id<>''
      AND d.last_seen_at<now()-interval '30 days')
    ORDER BY m.user_id LIMIT 4 FOR UPDATE OF m SKIP LOCKED`);
  if (!members.length) return;
  const users = members.map((m) => m.user_id);
  await tx.query(
    `DELETE FROM creator_reward_reviews r USING creator_reward_posts p
    WHERE r.post_id=p.id AND p.user_id=ANY($1::text[]) AND r.reviewer='youtube-analytics' AND r.reviewed_at<now()-interval '30 days'`,
    [users],
  );
  await tx.query(
    `UPDATE creator_reward_first_drafts SET channel_id='deleted:'||post_id,
    connection_id='',video_id='deleted:'||post_id,published_verified_at=NULL WHERE user_id=ANY($1::text[])
    AND connection_id<>'' AND last_seen_at<now()-interval '30 days'`,
    [users],
  );
  await tx.query(
    `DELETE FROM creator_reward_verified_accounts a WHERE a.user_id=ANY($1::text[]) AND a.platform='youtube'
    AND a.verified_by='youtube-analytics' AND NOT EXISTS(SELECT FROM creator_reward_posts p JOIN creator_reward_reviews r ON r.post_id=p.id
      WHERE p.user_id=a.user_id AND p.platform='youtube' AND lower(trim(leading '@' from r.author))=a.handle)`,
    [users],
  );
  await tx.query(
    `UPDATE creator_reward_posts p SET status='submitted' WHERE p.user_id=ANY($1::text[])
    AND p.platform='youtube' AND p.status='approved' AND NOT EXISTS
    (SELECT FROM creator_reward_reviews r WHERE r.post_id=p.id AND r.status='approved')`,
    [users],
  );
}
export function maintainCreatorYouTubeEvidence() {
  if (isCreatorRewardsEnabled()) return withDbTransaction(pruneStaleCreatorYouTubeEvidence);
}
