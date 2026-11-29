import { query, withDbTransaction } from '@/lib/db';
import { WALLET_FUNDED_RECEIPT_SQL } from '@/lib/wallet-funding';
import {
  withWalletFailureSettlement,
  type WalletFailureSettlementDependencies,
} from '@/server/fal-webhook-refunds';
import type { createOwnedMediaReadUrl } from '@/server/owned-media-read-access';
import { isWanOutputObserved } from '@/server/wan-reference-output';
import { restoreWanReferencePurchase } from '@/server/wan-reference-recovery-payload';
import { createWanMediaTransport } from '@/server/video-providers/alibaba-model-studio/media-access';
import { getAlibabaModelStudioClient } from '@/server/video-providers/alibaba-model-studio/client';
import { classifyAlibabaPurchaseFailure } from '@/server/video-providers/alibaba-model-studio/errors';
import type { AlibabaVideoPayload } from '@/server/video-providers/alibaba-model-studio/types';
import type { NormalizedVideoProviderTask } from '@/server/video-providers/types';
import {
  markProviderAttemptAccepted,
  markProviderAttemptFailed,
  type ProviderAttemptRef,
} from '@/server/video-providers/provider-attempts';
import { resolveVideoProviderRoutingPlan } from '@/server/video-providers/router';

type Query = <T = unknown>(sql: string, params?: unknown[]) => Promise<T[]>;
type Tx = WalletFailureSettlementDependencies['withTransaction'];
export type WanReferenceRecoveryDeps = {
  submit?: (payload: AlibabaVideoPayload) => Promise<NormalizedVideoProviderTask>;
  read?: typeof createOwnedMediaReadUrl;
  enabled?: boolean;
};
type Owner = {
  job_id: string;
  user_id: string | null;
  engine_id: string;
  provider_job_id: string;
  payment_status: string | null;
};
type Reserved = { id: number; userId: string; payload: AlibabaVideoPayload };
const handoff = `FROM provider_attempts a JOIN provider_attempts original ON original.fallback_to_attempt_id=a.id
  AND original.job_id=a.job_id AND original.provider='videorouter' AND original.error_code='reference_download_failed'
  WHERE a.job_id=j.id AND a.provider='alibaba_model_studio' AND a.request_snapshot->>'recoveryReason'='reference_download_failed'
  AND j.engine_id='wan-3-prime' AND j.provider='alibaba_model_studio'
  AND j.payment_status='paid_wallet' AND j.status='provider_polling_stalled'`;
const pendingHandoff = `${handoff} AND j.provider_job_id IS NULL`;

async function reserve(job: Owner, attemptId: number, withTransaction: Tx): Promise<Reserved | 'hold' | null> {
  return withTransaction(async (tx) => {
    await tx.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [job.job_id]);
    // Take the shared wallet lock before reading the output and charge ledger in a new statement.
    const [current] = await tx.query<{
      id: string;
      prompt: string;
      settings_snapshot: unknown;
      video_url: string | null;
      final_price_cents: number;
      currency: string;
    }>(
      `
      SELECT id,prompt,settings_snapshot,video_url,final_price_cents,currency FROM app_jobs WHERE job_id=$1 AND user_id=$2
        AND engine_id='wan-3-prime' AND payment_status='paid_wallet' AND provider='videorouter'
        AND provider_job_id=$3 AND status IN ('pending','queued','running','processing','in_progress') FOR UPDATE`,
      [job.job_id, job.user_id, job.provider_job_id],
    );
    if (!current || !job.user_id) return 'hold';

    const [source] = await tx.query<{ request_snapshot: unknown; attempt_index: number }>(
      `
      SELECT a.request_snapshot,a.attempt_index FROM provider_attempts a WHERE a.id=$1 AND a.job_id=$2
        AND a.provider='videorouter' AND a.provider_model='alibaba/wan-3.0-prime/botsmart'
        AND a.accepted_at IS NOT NULL AND a.provider_job_id=$3 AND a.status IN ('accepted','polling')
        AND a.fallback_to_attempt_id IS NULL AND NOT EXISTS
          (SELECT 1 FROM provider_attempts later WHERE later.job_id=a.job_id AND later.attempt_index>a.attempt_index)
      FOR UPDATE`,
      [attemptId, current.id, job.provider_job_id],
    );
    if (!source) return null;
    const [ledger] = await tx.query<{ safe: boolean; has_output: boolean }>(
      `
      SELECT (count(*) FILTER (WHERE type='charge')=1
        AND count(*) FILTER (WHERE type='charge' AND user_id=$2 AND amount_cents=$3 AND amount_cents>0
              AND upper(currency)=upper($4) AND ${WALLET_FUNDED_RECEIPT_SQL})=1
        AND count(*) FILTER (WHERE type='refund')=0) AS safe,
        EXISTS (SELECT 1 FROM job_outputs WHERE job_id=$1) AS has_output FROM app_receipts WHERE job_id=$1`,
      [job.job_id, job.user_id, current.final_price_cents, current.currency],
    );
    if (isWanOutputObserved(source.request_snapshot)) return 'hold';
    if (current.video_url || ledger.has_output || !ledger.safe) {
      await tx.query(
        `UPDATE app_jobs SET status='provider_polling_stalled',message='This render needs manual review.',updated_at=NOW() WHERE id=$1`,
        [current.id],
      );
      return 'hold';
    }
    const restored = restoreWanReferencePurchase(current, source.request_snapshot);
    if (!restored) return null;
    // The winner commits this irreversible send reservation before any network call.
    const [next] = await tx.query<{ id: string }>(
      `
      INSERT INTO provider_attempts (job_id,attempt_index,provider,provider_model,status,started_at,request_snapshot)
      SELECT job_id,attempt_index+1,'alibaba_model_studio',$2,'fallback_started',NOW(),
        (request_snapshot - 'wanReferenceRecoveryHash' - 'wanMediaAccess' - 'wanMediaDelivery' - 'wanMediaLinkCount' - 'wanCopyUntil' - 'wanCopyToken')
        || jsonb_build_object('providerModel',$2::text,'estimatedProviderCostUsd',$3::numeric,
                              'recoveryReason','reference_download_failed')
        FROM provider_attempts WHERE id=$1
      ON CONFLICT (job_id,attempt_index) DO NOTHING RETURNING id`,
      [attemptId, restored.payload.model, restored.cost],
    );
    if (!next) return 'hold';
    await tx.query(
      `UPDATE provider_attempts SET status='failed',finished_at=NOW(),error_code='reference_download_failed',
      error_class='provider_terminal_failure',provider_cost_usd=0,fallback_eligible=TRUE,fallback_to_attempt_id=$2,
      response_snapshot=COALESCE(response_snapshot,'{}'::jsonb) || '{"status":"failed","cost_usd":0,"errorCode":"reference_download_failed"}'::jsonb WHERE id=$1`,
      [attemptId, next.id],
    );
    await tx.query(
      `UPDATE app_jobs SET provider='alibaba_model_studio',provider_job_id=NULL,status='provider_polling_stalled',
      message='Your render is being routed.',updated_at=NOW() WHERE id=$1`,
      [current.id],
    );
    return { id: Number(next.id), userId: job.user_id, payload: restored.payload };
  });
}

async function projectAcceptance(id: number, q: Query) {
  await q(
    `UPDATE app_jobs j SET provider_job_id=a.provider_job_id,status='queued',progress=15,
    message='Render submitted.',updated_at=NOW() ${handoff}
    AND (j.provider_job_id IS NULL OR j.provider_job_id=a.provider_job_id)
    AND a.id=$1 AND a.status='accepted' AND a.provider_job_id IS NOT NULL`,
    [id],
  );
}

async function settleRefusal(id: number, jobId: string, withTransaction: Tx) {
  const stale = new Error('Recovery is no longer pending.');
  try {
    await withWalletFailureSettlement(
      jobId,
      { failureMessage: 'The render could not be completed.', failureOrigin: 'submission_rejected' },
      async (tx) => {
        const rows = await tx.query(
          `UPDATE app_jobs j SET status='failed',progress=0,message='The render could not be completed.',
        updated_at=NOW() ${pendingHandoff} AND a.id=$1 AND a.status='failed' AND a.provider_job_id IS NULL
        AND a.error_class IN ('refused','invalid') AND j.video_url IS NULL AND NOT EXISTS
          (SELECT 1 FROM job_outputs o WHERE o.job_id=j.job_id) RETURNING j.id`,
          [id],
        );
        if (!rows.length) throw stale;
      },
      { withTransaction },
    );
  } catch (error) {
    if (error !== stale) throw error;
  }
}

/** Replay ledger projections after an interrupted write. This path never calls a provider. */
export async function reconcileWanReferenceHandoffs(q: Query = query, withTransaction: Tx = withDbTransaction) {
  const rows = await q<{ id: string; job_id: string; status: string; mirror: string | null }>(`
    SELECT a.id,j.job_id,a.status,j.provider_job_id AS mirror FROM app_jobs j JOIN LATERAL
      (SELECT a.id,a.status ${handoff} AND (
        (a.status='accepted' AND a.provider_job_id IS NOT NULL
          AND (j.provider_job_id IS NULL OR a.provider_job_id=j.provider_job_id)) OR
        (a.status='fallback_started' AND j.provider_job_id IS NOT NULL AND a.provider_job_id IS NULL) OR
        (a.status='failed' AND j.provider_job_id IS NULL AND a.provider_job_id IS NULL
          AND a.error_class IN ('refused','invalid')))) a ON TRUE
    ORDER BY j.updated_at LIMIT 10`);
  const results = await Promise.allSettled(
    rows.map(async (row) => {
      const id = Number(row.id);
      if (row.status === 'failed') return settleRefusal(id, row.job_id, withTransaction);
      if (row.status === 'fallback_started' && row.mirror) {
        await markProviderAttemptAccepted({ attemptId: id, providerJobId: row.mirror, queryFn: q });
      }
      await projectAcceptance(id, q);
    }),
  );
  return { checked: rows.length, errors: results.filter((r) => r.status === 'rejected').length };
}

export async function recoverWanReference(
  job: Owner,
  attempt: ProviderAttemptRef | null,
  task: NormalizedVideoProviderTask,
  q: Query,
  withTransaction: Tx = withDbTransaction,
  deps: WanReferenceRecoveryDeps = {},
) {
  if (
    !attempt ||
    job.engine_id !== 'wan-3-prime' ||
    !job.user_id ||
    job.payment_status !== 'paid_wallet' ||
    task.providerJobId !== job.provider_job_id ||
    task.status !== 'failed' ||
    task.errorCode !== 'reference_download_failed' ||
    task.videoUrl !== null
  )
    return false;
  const allowed =
    deps.enabled ??
    resolveVideoProviderRoutingPlan({ engineId: job.engine_id, mode: 'ref2v', isAdmin: false }).kind ===
      'alibaba_model_studio_primary';
  if (!allowed) return false;
  if (task.providerCostUsd == null) {
    if (
      !attempt.requestSnapshot ||
      typeof attempt.requestSnapshot !== 'object' ||
      !('wanReferenceRecoveryHash' in attempt.requestSnapshot)
    )
      return false;
    // Billing can land after terminal status. Subsequent free polls share a fixed deadline.
    const pending = await q<{ waiting: boolean }>(
      `UPDATE provider_attempts a SET request_snapshot=jsonb_set(
      request_snapshot,'{wanRecoveryCostSince}',COALESCE(request_snapshot->'wanRecoveryCostSince',to_jsonb(NOW())))
      FROM app_jobs j WHERE a.id=$1 AND a.job_id=j.id AND a.provider=j.provider AND j.provider_job_id=$2
        AND a.status IN ('accepted','polling') AND j.payment_status='paid_wallet' AND a.fallback_to_attempt_id IS NULL
      RETURNING (request_snapshot->>'wanRecoveryCostSince')::timestamptz > NOW()-interval '60 seconds' AS waiting`,
      [attempt.id, job.provider_job_id],
    );
    return pending[0]?.waiting === true;
  }
  if (task.providerCostUsd !== 0) return false;
  const reservation = await reserve(job, attempt.id, withTransaction);
  if (reservation === null) return false;
  if (reservation === 'hold') return true;
  let sent = false;
  let ack: NormalizedVideoProviderTask;
  try {
    const transport = await createWanMediaTransport(
      { payload: reservation.payload, userId: reservation.userId, attemptId: reservation.id },
      { read: deps.read, queryFn: q },
    );
    const client = deps.submit ? { createVideo: deps.submit } : getAlibabaModelStudioClient();
    sent = true;
    ack = await client.createVideo(transport.payload);
    if (!ack.providerJobId?.trim()) throw new Error('No confirmed Alibaba task ID');
  } catch (error) {
    const failure = sent
      ? classifyAlibabaPurchaseFailure(error)
      : { outcome: 'invalid', code: 'REFERENCE_ACCESS_FAILED' };
    const uncertain = failure.outcome === 'uncertain';
    await markProviderAttemptFailed({
      attemptId: reservation.id,
      status: uncertain ? 'polling_stalled' : 'failed',
      errorClass: failure.outcome,
      errorCode: uncertain ? 'SUBMISSION_UNCONFIRMED' : failure.code,
      queryFn: q,
    });
    if (!uncertain) await settleRefusal(reservation.id, job.job_id, withTransaction);
    return true;
  }
  // Persist the upstream ID independently of all later job/projection writes.
  try {
    await markProviderAttemptAccepted({ attemptId: reservation.id, providerJobId: ack.providerJobId, queryFn: q });
  } catch {
    // Keep an independent copy if the attempt write failed. The cron repairs the ledger before polling.
    await q(
      `UPDATE app_jobs j SET provider_job_id=$2,updated_at=NOW() ${pendingHandoff}
      AND a.id=$1 AND (a.provider_job_id IS NULL OR a.provider_job_id=$2)`,
      [reservation.id, ack.providerJobId],
    );
    return true;
  }
  await projectAcceptance(reservation.id, q);
  return true;
}
