import { randomBytes, randomUUID } from 'node:crypto';
import { query, type QueryExecutor, type TransactionQueryExecutor, withDbTransaction } from '@/lib/db';
import type { CreatorAction, CreatorEvidence } from '@/lib/creator-rewards-contract';
import { inspectCreatorPost, parseCreatorPostUrl, resolveCreatorPostUrl } from './evidence';
import { resolveOriginalWork } from './work';
import { CREATOR_REWARD_POLICY } from '@/lib/creator-rewards-contract';
import { requireUnrestricted } from './awards';
import { CreatorProgramError } from './input';

const unknownPost = () => new CreatorProgramError(404, 'unknown_post', 'Publication introuvable.');
export async function registerMember(tx: TransactionQueryExecutor, userId: string) {
  await tx.query(
    `INSERT INTO creator_reward_members(user_id,tracking_code) VALUES($1,$2)
    ON CONFLICT(user_id) DO NOTHING`,
    [userId, randomBytes(12).toString('hex')],
  );
}

async function checkPostLimit(db: QueryExecutor, userId: string) {
  const [row] = await db.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM creator_reward_posts
    WHERE user_id=$1 AND submitted_at>now()-interval '24 hours'`,
    [userId],
  );
  if (row.n >= 10)
    throw new CreatorProgramError(429, 'submission_limit', 'Dix dépôts en 24 heures. Réessayez plus tard.');
}

export async function recordCreatorPost(
  tx: TransactionQueryExecutor,
  userId: string,
  post: NonNullable<ReturnType<typeof parseCreatorPostUrl>>,
  proofNote: string,
  evidence: CreatorEvidence,
  originalClaimId: string | null = null,
) {
  await registerMember(tx, userId);
  await tx.query('SELECT user_id FROM creator_reward_members WHERE user_id=$1 FOR UPDATE', [userId]);
  await requireUnrestricted(tx, userId);
  const [existing] = await tx.query<{ id: string }>(
    `SELECT id FROM creator_reward_posts WHERE user_id=$1 AND platform=$2 AND post_key=$3`,
    [userId, post.platform, post.postKey],
  );
  if (existing) return existing.id;
  await checkPostLimit(tx, userId);
  const id = randomUUID();
  await resolveOriginalWork(tx, userId, id, post.platform, originalClaimId, false);
  await tx.query(
    `INSERT INTO creator_reward_posts(id,user_id,platform,post_key,canonical_url,proof_note,evidence,original_post_id)
    VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8)`,
    [
      id,
      userId,
      post.platform,
      post.postKey,
      post.canonicalUrl,
      proofNote,
      JSON.stringify(evidence),
      originalClaimId,
    ],
  );
  return id;
}

export async function changeOwnPost(
  tx: TransactionQueryExecutor,
  userId: string,
  action: Extract<CreatorAction, { action: 'withdraw' | 'requestRecheck' }>,
) {
  await tx.query('SELECT user_id FROM creator_reward_members WHERE user_id=$1 FOR UPDATE', [userId]);
  const [p] = await tx.query<{ status: string; platform: string; open: boolean; eligible: boolean }>(
    `SELECT p.status,p.platform,
    COALESCE(o.submitted_at,p.submitted_at)+make_interval(days=>COALESCE((m.policy->>'observationDays')::int,$3)) >= clock_timestamp() AS open,
    COALESCE(m.policy->'eligiblePlatforms',$4::jsonb) ? p.platform AS eligible
    FROM creator_reward_posts p JOIN creator_reward_members m ON m.user_id=p.user_id
    LEFT JOIN creator_reward_posts o ON o.id=p.original_post_id WHERE p.id=$1 AND p.user_id=$2 FOR UPDATE OF p`,
    [
      action.claimId,
      userId,
      CREATOR_REWARD_POLICY.observationDays,
      JSON.stringify(CREATOR_REWARD_POLICY.eligiblePlatforms),
    ],
  );
  if (!p) throw unknownPost();
  if (action.action === 'requestRecheck') {
    if (p.status !== 'approved' || !p.eligible || !p.open)
      throw new CreatorProgramError(409, 'recheck_closed', 'La révision du bonus est fermée.');
    await tx.query(
      'UPDATE creator_reward_posts SET recheck_note=$2,recheck_at=clock_timestamp() WHERE id=$1',
      [action.claimId, action.note],
    );
    return;
  }
  if (p.status === 'withdrawn') return;
  await tx.query(
    "UPDATE creator_reward_posts SET status='withdrawn',recheck_note=NULL,recheck_at=NULL WHERE id=$1",
    [action.claimId],
  );
  await tx.query(
    `INSERT INTO creator_reward_reviews(post_id,reviewer,status,note,ownership_verified,brand_verified,disclosure_verified,link_verified)
    VALUES($1,$2,'withdrawn','',false,false,false,false)`,
    [action.claimId, userId],
  );
}

export async function runCreatorAction(userId: string, action: CreatorAction) {
  if (action.action === 'join')
    return withDbTransaction(async (tx) => {
      await requireUnrestricted(tx, userId);
      await registerMember(tx, userId);
    });
  if (action.action !== 'submit') return withDbTransaction((tx) => changeOwnPost(tx, userId, action));
  // Check auth, restrictions, and budget before resolving a platform short link.
  const direct = parseCreatorPostUrl(action.postUrl);
  const context = await withDbTransaction(async (tx) => {
    await requireUnrestricted(tx, userId);
    if (direct) {
      const [existing] = await tx.query(
        'SELECT id FROM creator_reward_posts WHERE user_id=$1 AND platform=$2 AND post_key=$3',
        [userId, direct.platform, direct.postKey],
      );
      if (existing) return null;
    }
    await checkPostLimit(tx, userId);
    await registerMember(tx, userId);
    const [member] = await tx.query<{ tracking_code: string }>(
      `UPDATE creator_reward_members SET
      inspection_count=CASE WHEN inspection_day=(now() AT TIME ZONE 'UTC')::date THEN inspection_count+1 ELSE 1 END,
      inspection_day=(now() AT TIME ZONE 'UTC')::date WHERE user_id=$1
      AND (inspection_day IS DISTINCT FROM (now() AT TIME ZONE 'UTC')::date OR inspection_count<30)
      RETURNING tracking_code`,
      [userId],
    );
    if (!member)
      throw new CreatorProgramError(
        429,
        'inspection_limit',
        'Le nombre de vérifications disponibles pour aujourd’hui est atteint.',
      );
    return member.tracking_code;
  });
  if (context === null) return;
  const post = direct ?? (await resolveCreatorPostUrl(action.postUrl));
  if (!post)
    throw new CreatorProgramError(
      422,
      'invalid_post',
      'Ouvrez la publication sur TikTok, YouTube, Instagram ou X puis copiez son lien complet.',
    );
  const evidence = await inspectCreatorPost(post.canonicalUrl, context);
  await withDbTransaction((tx) =>
    recordCreatorPost(tx, userId, post, action.proofNote, evidence, action.originalClaimId),
  );
}

export async function trackCreatorLink(code: string, countClick: boolean, db: QueryExecutor = { query }) {
  if (!/^[a-f0-9]{24}$/.test(code)) return null;
  const rows = countClick
    ? await db.query(
        `INSERT INTO creator_reward_daily_clicks(user_id,day,clicks)
        SELECT user_id,(now() AT TIME ZONE 'UTC')::date,1 FROM creator_reward_members WHERE tracking_code=$1
        ON CONFLICT(user_id,day) DO UPDATE SET clicks=creator_reward_daily_clicks.clicks+1 RETURNING user_id`,
        [code],
      )
    : await db.query('SELECT user_id FROM creator_reward_members WHERE tracking_code=$1', [code]);
  return rows.length
    ? '/?utm_source=creator&utm_medium=referral&utm_campaign=creator-pilot&utm_content=' + code
    : null;
}
