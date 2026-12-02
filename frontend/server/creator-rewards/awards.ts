import {
  CREATOR_REWARD_POLICY,
  getCreatorViewBonus,
  type CreatorRewardPolicy,
  type CreatorRewardKind,
} from '@/lib/creator-rewards-contract';
import { randomUUID } from 'node:crypto';
import type { TransactionQueryExecutor } from '@/lib/db';
import { grantCreatorCredits } from '@/server/creator-wallet';
import { getActiveAccountRestrictionInExecutor } from '@/server/fraud-cleanup/restrictions';
import { CreatorProgramError } from './input';

export async function requireUnrestricted(tx: TransactionQueryExecutor, userId: string) {
  if (await getActiveAccountRestrictionInExecutor(userId, tx))
    throw new CreatorProgramError(
      403,
      'account_restricted',
      'Ce compte ne peut pas participer au programme.',
    );
}

type Award = {
  userId: string;
  postId: string | null;
  workId: string | null;
  kind: CreatorRewardKind;
  period: string;
  at: Date;
  cents: number;
};
async function issueReward(
  tx: TransactionQueryExecutor,
  policy: CreatorRewardPolicy,
  activePolicy: CreatorRewardPolicy,
  award: Award,
) {
  if (!award.cents) return false;
  // All award paths lock the same budget before reading totals (including across different policy versions).
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('creator_rewards_budget',0))");
  const [totals] = await tx.query<{ personal: number; overall: number }>(
    `SELECT
    COALESCE(SUM(amount_cents) FILTER (WHERE user_id=$1),0)::int AS personal,
    COALESCE(SUM(amount_cents),0)::int AS overall FROM creator_reward_issues`,
    [award.userId],
  );
  if (
    totals.personal + award.cents > policy.lifetimeCents ||
    totals.overall + award.cents > activePolicy.budgetCents
  )
    return false;
  // The issue and its slot share the budget lock. A retry or later tier on a paid post
  // never takes another slot. A zero-rate base only counts when a positive bonus is issued.
  if (award.postId) {
    const [month] = await tx.query<{ alreadyPaid: boolean; paidPosts: number }>(
      `WITH target AS (
        SELECT date_trunc('month', submitted_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC' AS start_at
        FROM creator_reward_posts WHERE id=$1 AND user_id=$2
      ) SELECT EXISTS(SELECT 1 FROM creator_reward_issues WHERE post_id=$1) AS "alreadyPaid",
        (SELECT COUNT(DISTINCT i.post_id)::int FROM creator_reward_issues i
          JOIN creator_reward_posts p ON p.id=i.post_id
          WHERE i.user_id=$2 AND p.submitted_at >= target.start_at
            AND p.submitted_at < (target.start_at AT TIME ZONE 'UTC' + interval '1 month') AT TIME ZONE 'UTC') AS "paidPosts"
      FROM target`, [award.postId, award.userId],
    );
    if (!month || (!month.alreadyPaid && month.paidPosts >= activePolicy.monthlyPostLimit)) return false;
  }
  const [issue] = await tx.query<{ id: string }>(
    `INSERT INTO creator_reward_issues(id,user_id,post_id,work_id,kind,period,amount_cents,policy_version)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT DO NOTHING RETURNING id`,
    [
      randomUUID(),
      award.userId,
      award.postId,
      award.workId,
      award.kind,
      award.period,
      award.cents,
      policy.version,
    ],
  );
  if (!issue) return false;
  const days = award.kind === 'welcome' ? policy.welcomeDays : policy.rewardDays;
  await grantCreatorCredits(tx, {
    userId: award.userId,
    claimId: issue.id,
    amountCents: award.cents,
    expiresAt: new Date(award.at.getTime() + days * 86400000),
  });
  return true;
}
export async function applyPostRewards(
  tx: TransactionQueryExecutor,
  policy: CreatorRewardPolicy,
  activePolicy: CreatorRewardPolicy,
  data: {
    userId: string;
    postId: string;
    workId: string;
    platform: string;
    views: number;
    at: Date;
    submittedAt: Date;
    /** Internal verifier only. A delayed native report may settle the closed window but cannot create a base grant. */
    bonusThrough?: Date;
  },
) {
  if (!policy.eligiblePlatforms.includes(data.platform)) return;
  await requireUnrestricted(tx, data.userId);
  const isOriginal = data.workId === data.postId;
  const kind = isOriginal ? 'publication' : 'crosspost';
  const period = data.workId + ':' + data.platform;
  if (!isOriginal) {
    // With a zero-valued original reward, its dated review certifies eligibility in place of a receipt.
    const [original] =
      policy.originalCents > 0
        ? await tx.query("SELECT id FROM creator_reward_issues WHERE work_id=$1 AND kind='publication'", [
            data.workId,
          ])
        : await tx.query(
            `SELECT p.id FROM creator_reward_posts p
      JOIN creator_reward_members m ON m.user_id=p.user_id WHERE p.id=$1 AND p.status='approved'
        AND m.policy->'eligiblePlatforms' ? p.platform
        AND EXISTS(SELECT 1 FROM creator_reward_reviews r WHERE r.post_id=p.id AND r.status='approved'
          AND r.disclosure_verified AND r.link_verified AND r.reviewed_at>=m.admitted_at)`,
            [data.workId],
          );
    if (!original) return;
  }
  const baseCents = isOriginal ? policy.originalCents : policy.crosspostCents;
  if (baseCents > 0) {
    if (!data.bonusThrough) await issueReward(tx, policy, activePolicy, { ...data, kind, period, cents: baseCents });
    const [paid] = await tx.query(
      'SELECT post_id FROM creator_reward_issues WHERE user_id=$1 AND kind=$2 AND period=$3 AND post_id=$4',
      [data.userId, kind, period, data.postId],
    );
    if (!paid) return;
  }
  if ((data.bonusThrough ?? data.at).getTime() - data.submittedAt.getTime() > policy.observationDays * 86400000) return;
  // Each observation belongs to one network. Only the highest cumulative award for this work counts.
  const target = getCreatorViewBonus(policy, data.views);
  const [earned] = await tx.query<{ total: number }>(
    "SELECT COALESCE(sum(amount_cents),0)::int AS total FROM creator_reward_issues WHERE work_id=$1 AND kind='bonus'",
    [data.workId],
  );
  if (target > earned.total)
    await issueReward(tx, policy, activePolicy, {
      ...data,
      kind: 'bonus',
      period: data.workId + ':' + target,
      cents: target - earned.total,
    });
}
export async function admitCreator(
  tx: TransactionQueryExecutor,
  userId: string,
  adminId: string,
  policy = CREATOR_REWARD_POLICY,
) {
  await tx.query("SELECT pg_advisory_xact_lock(hashtextextended('creator_rewards_pilot_admissions',0))");
  const [member] = await tx.query<{ admitted_at: Date | null }>(
    'SELECT admitted_at FROM creator_reward_members WHERE user_id=$1 FOR UPDATE',
    [userId],
  );
  if (!member) throw new CreatorProgramError(404, 'unknown_member', 'Ce profil créateur est introuvable.');
  if (member.admitted_at) return;
  const [usage] = await tx.query<{ used: number }>(
    'SELECT COUNT(*)::int AS used FROM creator_reward_members WHERE admitted_at IS NOT NULL',
  );
  if (usage.used >= policy.admissions)
    throw new CreatorProgramError(409, 'pilot_full', 'Les places du pilote sont attribuées.');
  await requireUnrestricted(tx, userId);
  const [admission] = await tx.query<{ at: Date }>(
    `UPDATE creator_reward_members SET admitted_at=clock_timestamp(),admitted_by=$2,policy_version=$3,policy=$4::jsonb WHERE user_id=$1 RETURNING admitted_at AS at`,
    [userId, adminId, policy.version, JSON.stringify(policy)],
  );
  const granted = await issueReward(tx, policy, policy, {
    userId,
    postId: null,
    workId: null,
    kind: 'welcome',
    period: 'pilot',
    at: admission.at,
    cents: policy.welcomeCents,
  });
  if (policy.welcomeCents && !granted)
    throw new CreatorProgramError(409, 'budget_exhausted', 'Le budget du pilote est épuisé.');
}
