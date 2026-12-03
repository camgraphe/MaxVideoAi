import { randomUUID } from 'node:crypto';
import { isCreatorRewardsEnabled } from '@/config/creator-rewards';
import { query, withDbTransaction, type TransactionQueryExecutor } from '@/lib/db';
import { getActiveAccountRestrictionInExecutor } from '@/server/fraud-cleanup/restrictions';
import { CreatorProgramError } from './input';
import { reviewPost } from './review';
import { youtubeOAuthAvailable } from './youtube-oauth';
import {
  getCreatorYouTubeObservation,
  getCreatorYouTubeReportDates,
  lockCreatorYouTubeObservation,
  type CreatorYouTubeObservation,
} from './youtube-observation';

const reviewer = 'youtube-analytics';
const batchSize = 4;
const hour = 3600;
export const creatorFinalReportGraceDays = 7;
const reportGraceMs = creatorFinalReportGraceDays * 86400000;
export const creatorYouTubeVerificationEnabled = () =>
  isCreatorRewardsEnabled() &&
  youtubeOAuthAvailable() &&
  process.env.CREATOR_REWARDS_AUTOMATION_ENABLED === '1';

type Transaction = <T>(fn: (tx: TransactionQueryExecutor) => Promise<T>) => Promise<T>;
type VerificationDeps = {
  transaction: Transaction;
  observe: typeof getCreatorYouTubeObservation;
  lockConnection: typeof lockCreatorYouTubeObservation;
};
const defaults: VerificationDeps = {
  transaction: withDbTransaction,
  observe: getCreatorYouTubeObservation,
  lockConnection: lockCreatorYouTubeObservation,
};
type Status = 'needs_review' | 'waiting' | 'unavailable' | 'verified' | 'ended';
type Result = { status: Status; reason: string; seconds: number | null };
type Job = {
  id: string;
  user_id: string;
  post_key: string;
  canonical_url: string;
  tracking_code: string;
  starts_at: Date;
  ends_at: Date;
  first_qualified_at: Date | null;
  status: string;
  original_post_id: string | null;
  lease: string;
};

async function leaseChecks(tx: TransactionQueryExecutor, id?: string): Promise<Job[]> {
  const lease = randomUUID();
  return tx.query<Job>(
    `WITH due AS (
    SELECT p.id, m.tracking_code, COALESCE(o.submitted_at,p.submitted_at) AS starts_at,
      COALESCE(o.submitted_at,p.submitted_at)+make_interval(days=>(m.policy->>'observationDays')::int) AS ends_at
    FROM creator_reward_posts p JOIN creator_reward_members m ON m.user_id=p.user_id
    JOIN creator_youtube_connections c ON c.user_id=m.user_id AND c.revoking_at IS NULL
    LEFT JOIN creator_reward_posts o ON o.id=p.original_post_id
    WHERE p.platform='youtube' AND p.status IN ('submitted','approved')
      AND m.admitted_at IS NOT NULL AND m.policy->'eligiblePlatforms' ? p.platform
      AND p.verification_next_at<=clock_timestamp()
      AND (p.verification_lease_until IS NULL OR p.verification_lease_until<=clock_timestamp())
      AND ($1::uuid IS NULL OR p.id=$1)
    ORDER BY p.verification_next_at,p.id LIMIT $2 FOR UPDATE OF p SKIP LOCKED
  )
  UPDATE creator_reward_posts p SET verification_lease=$3, verification_lease_until=clock_timestamp()+interval '10 minutes'
    FROM due WHERE p.id=due.id
  RETURNING p.id,p.user_id,p.first_qualified_at,p.status,p.post_key,p.canonical_url,p.original_post_id,due.tracking_code,due.starts_at,due.ends_at,p.verification_lease AS lease`,
    [id ?? null, id ? 1 : batchSize, lease],
  );
}

function canSettleFinal(job: Job, status: string, qualifiedAt: Date | null) {
  return (
    status === 'approved' &&
    qualifiedAt !== null &&
    qualifiedAt <= job.ends_at &&
    Date.now() < job.ends_at.getTime() + reportGraceMs
  );
}

async function finish(tx: TransactionQueryExecutor, job: Job, result: Result) {
  await tx.query(
    `UPDATE creator_reward_posts SET verification_status=$3,verification_reason=$4,
    verification_checked_at=clock_timestamp(),verification_lease=NULL,verification_lease_until=NULL,
    verification_public=CASE WHEN $3='unavailable' AND verification_public IS TRUE THEN false ELSE verification_public END,
    verification_next_at=CASE WHEN $5::int IS NULL THEN NULL ELSE
      LEAST(clock_timestamp()+make_interval(secs=>$5),$6::timestamptz) END
    WHERE id=$1 AND verification_lease=$2`,
    [
      job.id,
      job.lease,
      result.status,
      result.reason,
      result.seconds,
      Date.now() < job.ends_at.getTime() ? job.ends_at : new Date(job.ends_at.getTime() + reportGraceMs),
    ],
  );
}

type PostContext = {
  first_qualified_at: Date | null;
  status: string;
  eligible: boolean;
  open: boolean;
  parent_status: string | null;
  original_post_id: string | null;
  qualification_at: Date | null;
  team_reviewed_at: Date | null;
  disclosed: boolean | null;
  seen_public_once: boolean;
};

// Match the lock order used by manual review, withdrawal and wallet issuance.
async function lockPost(tx: TransactionQueryExecutor, job: Job) {
  await tx.query('SELECT user_id FROM creator_reward_members WHERE user_id=$1 FOR UPDATE', [job.user_id]);
  return (
    await tx.query<PostContext>(
      `SELECT p.status,p.original_post_id,p.seen_public_once,p.first_qualified_at,p.qualification_at,o.status AS parent_status,
      (m.admitted_at IS NOT NULL AND m.policy->'eligiblePlatforms' ? p.platform) AS eligible,
      COALESCE(o.submitted_at,p.submitted_at)+make_interval(days=>(m.policy->>'observationDays')::int)>clock_timestamp() AS open,
      r.reviewed_at AS team_reviewed_at,r.disclosure_verified AS disclosed
    FROM creator_reward_posts p JOIN creator_reward_members m ON m.user_id=p.user_id
    LEFT JOIN creator_reward_posts o ON o.id=p.original_post_id
    LEFT JOIN LATERAL (SELECT reviewed_at,disclosure_verified FROM creator_reward_reviews
       WHERE post_id=p.id AND status='approved' AND reviewer<>$3 ORDER BY id DESC LIMIT 1) r ON true
    WHERE p.id=$1 AND p.verification_lease=$2 AND p.verification_lease_until>clock_timestamp() FOR UPDATE OF p`,
      [job.id, job.lease, reviewer],
    )
  )[0];
}

async function firstDraftEligible(tx: TransactionQueryExecutor, job: Job) {
  const [other] = await tx.query(
    `SELECT id FROM creator_reward_posts WHERE id<>$1 AND
    (user_id=$2 OR (platform='youtube' AND post_key=$3 AND (seen_public_once OR status='approved'
       OR EXISTS(SELECT 1 FROM creator_reward_reviews WHERE post_id=creator_reward_posts.id AND status='approved')))) LIMIT 1`,
    [job.id, job.user_id, job.post_key],
  );
  return !other;
}

const unavailable: Result = {
  status: 'unavailable',
  reason: 'source_unavailable',
  seconds: 3 * hour,
};
const needsReview: Result = {
  status: 'needs_review',
  reason: 'qualification_required',
  seconds: null,
};
async function evaluate(
  tx: TransactionQueryExecutor,
  job: Job,
  post: PostContext,
  obs: CreatorYouTubeObservation | null,
  deps: VerificationDeps,
): Promise<Result> {
  const late = !post.open && canSettleFinal(job, post.status, post.first_qualified_at);
  if (!['approved', 'submitted'].includes(post.status) || (!post.open && !late) || !post.eligible)
    return {
      status: 'ended',
      reason: post.open ? 'closed' : 'window_closed',
      seconds: null,
    };
  if (post.original_post_id !== job.original_post_id)
    return { status: 'waiting', reason: 'work_changed', seconds: 1 };
  if (await getActiveAccountRestrictionInExecutor(job.user_id, tx))
    return {
      status: 'waiting',
      reason: 'account_restricted',
      seconds: 6 * hour,
    };
  if (!obs || job.post_key !== 'youtube:' + obs.videoId || !(await deps.lockConnection(tx, job.user_id, obs)))
    return unavailable;

  await tx.query(
    `UPDATE creator_reward_first_drafts SET last_seen_at=clock_timestamp()
    WHERE post_id=$1 AND channel_id=$2 AND video_id=$3 AND (connection_id=$4 OR published_verified_at IS NOT NULL)`,
    [job.id, obs.channelId, obs.videoId, obs.connectionId],
  );
  const publicNow = obs.privacyStatus === 'public';
  await tx.query(
    `UPDATE creator_reward_posts SET verification_public=$2,
    seen_public_once=seen_public_once OR $2 WHERE id=$1`,
    [job.id, publicNow],
  );
  if (!obs.brandMention || !obs.creatorLink || obs.paidProductPlacement !== true)
    return {
      status: 'waiting',
      reason: 'publication_requirements',
      seconds: hour,
    };

  // A later human review takes precedence if it invalidates a prior historical disclosure check.
  const teamQualified =
    post.team_reviewed_at && (!post.qualification_at || post.team_reviewed_at >= post.qualification_at)
      ? post.disclosed === true
      : Boolean(post.qualification_at);
  if (!publicNow) {
    if (
      !teamQualified &&
      !post.original_post_id &&
      !post.seen_public_once &&
      !post.team_reviewed_at &&
      (await firstDraftEligible(tx, job))
    ) {
      await tx.query(
        `INSERT INTO creator_reward_first_drafts(post_id,user_id,channel_id,connection_id,video_id)
        VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
        [job.id, job.user_id, obs.channelId, obs.connectionId, obs.videoId],
      );
    }
    return {
      status: 'waiting',
      reason: 'awaiting_publication',
      seconds: hour / 4,
    };
  }
  if (!teamQualified) {
    if (post.team_reviewed_at || post.original_post_id) return needsReview;
    const [draft] = await tx.query<{
      published_verified_at: Date | null;
      connection_id: string;
    }>(
      `SELECT published_verified_at,connection_id FROM creator_reward_first_drafts
      WHERE post_id=$1 AND user_id=$2 AND channel_id=$3 AND video_id=$4`,
      [job.id, job.user_id, obs.channelId, obs.videoId],
    );
    if (!draft) return needsReview;
    if (!draft.published_verified_at) {
      if (draft.connection_id !== obs.connectionId || post.seen_public_once) return needsReview;
      await tx.query(
        'UPDATE creator_reward_first_drafts SET published_verified_at=clock_timestamp() WHERE post_id=$1',
        [job.id],
      );
    }
  }
  if (post.parent_status && post.parent_status !== 'approved')
    return post.parent_status === 'submitted'
      ? { status: 'waiting', reason: 'original_pending', seconds: hour }
      : { status: 'ended', reason: 'original_closed', seconds: null };

  const count = (n: number | null) => (n !== null && Number.isSafeInteger(n) && n >= 0 ? n : null);
  const publicViews = count(obs.publicViews);
  const coverage = obs.coverage;
  const finalDates = late
    ? getCreatorYouTubeReportDates(
        {
          startAt: job.starts_at.toISOString(),
          endAt: job.ends_at.toISOString(),
        },
        obs.checkedAt,
      )
    : null;
  const withinWindow =
    !late ||
    (coverage &&
      finalDates &&
      coverage.startDate === finalDates.startDate &&
      coverage.endDate === finalDates.endDate &&
      coverage.lastReportedDate >= coverage.startDate &&
      coverage.lastReportedDate <= finalDates.endDate);
  const organic = coverage && withinWindow ? count(obs.organicViews) : null;
  const organicViews = publicViews !== null && organic !== null && organic > publicViews ? null : organic;
  if (late && organicViews === null)
    return { status: 'waiting', reason: 'awaiting_final_report', seconds: 12 * hour };
  await reviewPost(
    tx,
    reviewer,
    {
      action: 'review',
      decision: 'approve',
      claimId: job.id,
      author: obs.author,
      note: late
        ? 'Dernier rapport YouTube pour la période de participation.'
        : 'Vérification YouTube du compte connecté.',
      verifiedViews: late ? null : publicViews,
      organicViews,
      organicEvidence:
        organicViews !== null && coverage
          ? 'YouTube Analytics · ' +
            coverage.trafficSource +
            ' · ' +
            coverage.startDate +
            ' / ' +
            coverage.lastReportedDate
          : '',
      ownershipVerified: true,
      brandVerified: true,
      linkVerified: true,
      disclosureVerified: true,
    },
    undefined,
    late ? job.ends_at : undefined,
  );
  if (late)
    return coverage?.lastReportedDate === finalDates?.endDate
      ? { status: 'ended', reason: 'final_report_complete', seconds: null }
      : { status: 'waiting', reason: 'awaiting_final_report', seconds: 12 * hour };
  return {
    status: 'verified',
    reason: organicViews === null ? 'analytics_pending' : 'official_observation',
    seconds: organicViews === null ? 3 * hour : 12 * hour,
  };
}

async function processCheck(job: Job, deps: VerificationDeps) {
  try {
    let observation: CreatorYouTubeObservation | null = null;
    if (Date.now() < job.ends_at.getTime() || canSettleFinal(job, job.status, job.first_qualified_at))
      observation = await deps.observe(job.user_id, job.canonical_url, {
        trackingCode: job.tracking_code,
        startAt: job.starts_at.toISOString(),
        endAt: new Date(Math.min(job.ends_at.getTime(), Date.now())).toISOString(),
      });
    await deps.transaction(async (tx) => {
      const post = await lockPost(tx, job);
      if (!post) return;
      const result = await evaluate(tx, job, post, observation, deps);
      await finish(tx, job, result);
    });
  } catch (error) {
    // Roll back the complete review, award and wallet transaction before persisting a retry.
    const expected = error instanceof CreatorProgramError;
    if (!expected)
      console.error('[creator-verification] check failed', {
        type: error instanceof Error ? error.name : 'unknown',
      });
    await deps.transaction((tx) =>
      finish(
        tx,
        job,
        expected ? { status: 'needs_review', reason: 'review_conflict', seconds: null } : unavailable,
      ),
    );
  }
}

export async function processDueCreatorChecks(deps: VerificationDeps, id?: string) {
  const jobs = await deps.transaction((tx) => leaseChecks(tx, id));
  await Promise.all(jobs.map((job) => processCheck(job, deps)));
  return { processed: jobs.length };
}
export function runCreatorVerificationBatch() {
  return creatorYouTubeVerificationEnabled()
    ? processDueCreatorChecks(defaults)
    : Promise.resolve({ processed: 0 });
}
export async function verifyCreatorClaim(id: string) {
  if (!creatorYouTubeVerificationEnabled()) return;
  // A committed submission/qualification remains successful if the scheduler temporarily cannot start.
  try {
    await processDueCreatorChecks(defaults, id);
  } catch {
    console.error('[creator-verification] check deferred to scheduler');
  }
}
export async function wakeCreatorYouTubeChecks(userId: string) {
  if (!creatorYouTubeVerificationEnabled()) return;
  await query(
    `UPDATE creator_reward_posts SET verification_next_at=clock_timestamp()
    WHERE user_id=$1 AND platform='youtube' AND status IN ('approved','submitted')
      AND verification_status IN ('pending','unavailable','waiting','verified')`,
    [userId],
  );
}
