import { isKlingV4FalQueueEngineId } from '@/lib/kling-v4-family';
import type { FalQueueReceipt } from '@/lib/fal-queue-receipt';
import type {NativeFluxDraftSubmission} from '@/server/flux-draft-provenance';
import { resolveOwnedFluxDraftSource } from '@/server/flux-draft-cache-store';
import { query } from '@/lib/db';
import { translateError, type ErrorTranslationInput } from '@/lib/error-messages';
import { FalGenerationError, generateVideo, type GeneratePayload, type GenerateResult } from '@/lib/fal';
import { LUMA_RAY2_ERROR_UNSUPPORTED } from '@/lib/luma-ray2';
import { rollbackPendingPayment } from './payment-rollback';
import type { PaymentMode, PendingReceipt } from './initial-video-job';
import {
  buildUserFacingRefundDescription,
  toFalFailureMessage,
} from '@/server/user-facing-failure-messages';
import {
  condenseFalErrorMessage,
  extractFalProviderMessage,
  FalTimeoutError,
  shouldDeferFalError,
  withFalTimeout,
} from './fal-error-handling';
import { getKnownGenerationFailureMessage } from '@/lib/generation-failure-messages';
import { extractFalFailureCode } from '@/server/fal-webhook-errors';
import { projectProviderErrorResponse } from '@/server/provider-error-projection';
import type { ProviderClientErrorPolicy } from '@/types/engines';
import { createFalMediaTransport } from '@/server/fal-provider-media-access';
import { sanitizeProviderMediaDiagnostics } from '@/server/provider-media-diagnostics';
import { withWalletFailureSettlement } from '@/server/fal-webhook-refunds';
import { buildPersistedVideoJobResponse, persistedVideoJobRows, readPersistedVideoJob, type PersistedVideoJob } from './persisted-video-job';

const LUMA_RAY2_TIMEOUT_MS = 180_000;
const FAL_RETRY_DELAYS_MS = [5_000, 15_000, 30_000];
const FAL_HARD_TIMEOUT_MS = 240_000;
const FAL_PROGRESS_FLOOR = 10;

type QueryFn = <T = unknown>(sql: string, params?: unknown[]) => Promise<T[]>;

type LogMetricFn = (
  kind: 'failed' | 'rejected' | 'accepted' | 'completed',
  event?: {
    jobId?: string;
    errorCode?: string;
    meta?: Record<string, unknown>;
    durationMs?: number;
  }
) => void;

type SubmitFalGenerateTaskDeps = {
  generateVideoFn?: typeof generateVideo;
  withFalTimeoutFn?: <T>(promise: Promise<T>, timeoutMs: number) => Promise<T>;
  queryFn?: QueryFn;
  rollbackPendingPaymentFn?: typeof rollbackPendingPayment;
  markJobAwaitingFalFn?: typeof markJobAwaitingFal;
  withFailureSettlementFn?: typeof withWalletFailureSettlement;
};

export type FalGenerateSubmissionResult =
  | {
      ok: true;
      generationResult: GenerateResult;
    }
  | {
      ok: false;
      status: number;
      body: Record<string, unknown>;
    };

/** The HTTP response returns before rendering ends; this is accepted work, not a terminal failure. */
export function isDeferredFalSubmission(result: FalGenerateSubmissionResult): boolean {
  return !result.ok && result.status === 202 && result.body.ok === true
    && result.body.deferred === true && result.body.status === 'running';
}

export async function markJobAwaitingFal(params: {
  jobId: string;
  engineId: string;
  providerJobId: string | null;
  message: string | null;
  statusLabel: string;
  attempt: number;
  context?: Record<string, unknown>;
  progressFloor?: number;
  deps?: {
    queryFn?: QueryFn;
  };
}): Promise<void> {
  const queryFn = params.deps?.queryFn ?? query;
  const progressFloor = params.progressFloor ?? FAL_PROGRESS_FLOOR;
  const message = params.message ? condenseFalErrorMessage(params.message) : null;
  try {
    await queryFn(
      `UPDATE app_jobs
       SET status = 'running',
           progress = GREATEST(progress, $2),
           message = COALESCE($3::text, message),
           provider_job_id = COALESCE($4, provider_job_id),
           settings_snapshot = CASE
             WHEN provider = 'fal' AND engine_id IN ('kling-v4', 'kling-v4-flash', 'kling-v4-5-preview') AND COALESCE($4, provider_job_id) IS NOT NULL
               THEN jsonb_set(COALESCE(settings_snapshot, '{}'::jsonb), '{falQueueReceiptRequired}',
                 jsonb_build_object('requestId', COALESCE($4, provider_job_id)), true)
             ELSE settings_snapshot
           END,
           provisional = FALSE,
           updated_at = NOW()
       WHERE job_id = $1
         AND status IN ('pending','queued','running','processing','in_progress')`,
      [params.jobId, progressFloor, message, params.providerJobId]
    );
  } catch (error) {
    console.warn('[api/generate] failed to mark job awaiting Fal', { jobId: params.jobId }, error);
  }

  if (!params.providerJobId) {
    return;
  }

  try {
    await queryFn(
      `INSERT INTO fal_queue_log (job_id, provider, provider_job_id, engine_id, status, payload)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
      [
        params.jobId,
        'fal',
        params.providerJobId,
        params.engineId,
        params.statusLabel,
        JSON.stringify({
          attempt: params.attempt,
          at: new Date().toISOString(),
          message,
          context: params.context ?? null,
        }),
      ]
    );
  } catch (error) {
    console.warn('[queue-log] failed to record transient Fal event', error);
  }
}

export async function submitFalGenerateTask(params: {
  userId: string;
  falPayload: GeneratePayload;
  jobId: string;
  engineId: string;
  engineLabel: string;
  isLumaRay2: boolean;
  batchId: string | null;
  durationSec: number;
  pendingReceipt: PendingReceipt | null;
  paymentMode: PaymentMode;
  walletChargeReserved: boolean;
  getLastProviderJobId: () => string | null | undefined;
  setLastProviderJobId: (providerJobId: string | null) => void;
  persistProviderJobId: (providerJobId: string, nativeDraftSubmission?: NativeFluxDraftSubmission, falQueueReceipt?: FalQueueReceipt) => void | Promise<void>;
  logMetricFn: LogMetricFn;
  clientErrorPolicy?: ProviderClientErrorPolicy;
  deps?: SubmitFalGenerateTaskDeps;
}): Promise<FalGenerateSubmissionResult> {
  const generateVideoFn = params.deps?.generateVideoFn ?? generateVideo;
  const withFalTimeoutFn = params.deps?.withFalTimeoutFn ?? withFalTimeout;
  const queryFn = params.deps?.queryFn ?? query;
  const rollbackPendingPaymentFn = params.deps?.rollbackPendingPaymentFn ?? rollbackPendingPayment;
  const markJobAwaitingFalFn = params.deps?.markJobAwaitingFalFn ?? markJobAwaitingFal;
  let providerSubmissionStarted = false;
  let acceptedProviderJobId: string | null = null;
  let sanitize = sanitizeProviderMediaDiagnostics;

  try {
    if(params.falPayload.operation==='flux-draft-enhance') {
      const trusted=params.falPayload.trustedFluxDraftCache;
      if(!trusted?.sourceJobId)throw new Error('Qualified Draft cache required.');
      const current=await resolveOwnedFluxDraftSource({userId:params.userId,sourceJobId:trusted.sourceJobId,sourceOutputId:trusted.sourceOutputId});
      if(current.fingerprint!==trusted.fingerprint)throw new Error('Draft cache changed.');
      params={...params,falPayload:{...params.falPayload,trustedFluxDraftCache:{...trusted,url:current.cacheUrl}}};
    }
    const transport = await createFalMediaTransport({ payload: params.falPayload, userId: params.userId });
    sanitize = transport.sanitize;
    providerSubmissionStarted = true;
    const promise = generateVideoFn(
      transport.payload,
      {
        onRequestId: (requestId, nativeDraftSubmission, falQueueReceipt) => {
          if (!requestId.trim()) return;
          acceptedProviderJobId = requestId.trim();
          params.setLastProviderJobId(acceptedProviderJobId);
          console.info('[fal] request id received', {
            jobId: params.jobId,
            engineId: params.engineId,
            requestId,
          });
          return params.persistProviderJobId(acceptedProviderJobId, nativeDraftSubmission, falQueueReceipt);
        },
        onQueueUpdate: (status) => {
          if (!status || !acceptedProviderJobId) return;
          const requestId = (status as { request_id?: unknown }).request_id;
          if (requestId !== undefined && requestId !== acceptedProviderJobId) return;
          params.setLastProviderJobId(acceptedProviderJobId);
        },
      }
    );
    const generationResult = await withFalTimeoutFn(
      promise,
      params.isLumaRay2 ? LUMA_RAY2_TIMEOUT_MS : FAL_HARD_TIMEOUT_MS
    );
    return { ok: true, generationResult };
  } catch (error) {
    const safeError = sanitize(error);
    const rawStatus =
      error && typeof error === 'object' && 'status' in error ? (error as { status?: number }).status : undefined;
    const metadataStatus =
      error && typeof error === 'object' && '$metadata' in error
        ? (error as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode
        : undefined;
    const status = rawStatus ?? metadataStatus;
    const detail =
      error && typeof error === 'object' && 'body' in error ? sanitize((error as { body?: unknown }).body ?? null) : null;
    const providerMessageRaw =
      extractFalProviderMessage(detail) ??
      (error instanceof FalGenerationError && error.body ? extractFalProviderMessage(sanitize(error.body)) : null) ??
      (error && typeof error === 'object' && 'response' in error
        ? extractFalProviderMessage(sanitize((error as { response?: unknown }).response))
        : null) ??
      extractFalProviderMessage(safeError);
    const providerMessage = condenseFalErrorMessage(providerMessageRaw);
    const effectiveProviderMessage =
      providerMessage && providerMessage.toLowerCase() === 'fal request failed' ? null : providerMessage;
    const isTimeoutError = error instanceof FalTimeoutError;
    const isQuotaError =
      status === 429 || (typeof providerMessage === 'string' && providerMessage.toLowerCase().includes('quota'));
    const fallbackMessage = isTimeoutError
      ? 'Generation timed out'
      : isQuotaError
        ? 'Render queue is temporarily busy'
        : 'Render request failed';
    const rawErrorCode =
      typeof (error as { code?: string } | undefined)?.code === 'string'
        ? (error as { code?: string }).code
        : null;
    const translation = translateError({
      code: isTimeoutError ? 'PROVIDER_BUSY' : isQuotaError ? 'RATE_LIMITED' : rawErrorCode,
      status,
      message: effectiveProviderMessage ?? providerMessage ?? fallbackMessage,
      providerMessage: effectiveProviderMessage ?? providerMessage ?? null,
    });
    const failureCode = status === 400 || status === 403 || status === 422
      ? extractFalFailureCode(detail) ?? extractFalFailureCode({ code: rawErrorCode }) : null;
    const failureMessage = getKnownGenerationFailureMessage({ failureCode }) ?? toFalFailureMessage(translation.message, params.engineId);
    const errorCode = translation.code;
    const phase = error instanceof FalGenerationError ? error.phase : undefined;
    const providerJobId: string | null =
      phase && phase !== 'accepted' && phase !== 'provider_terminal' ? null
      : acceptedProviderJobId ?? (error instanceof FalGenerationError && error.providerJobId
        ? error.providerJobId
        : typeof (error as { providerJobId?: string } | undefined)?.providerJobId === 'string'
          ? (error as { providerJobId?: string }).providerJobId!
          : params.getLastProviderJobId() ?? null);
    const refundDescription = buildUserFacingRefundDescription({
      engineLabel: params.engineLabel,
      durationSec: params.durationSec,
      reason: failureMessage,
    });

    if (error instanceof FalGenerationError) {
      (error as { code?: string }).code = errorCode;
      (error as { userMessage?: string }).userMessage = failureMessage;
    }

    console.error(
      '[api/generate] Fal generation failed',
      {
        jobId: params.jobId,
        engineId: params.engineId,
        status,
        providerJobId,
        ...(failureCode ? { failureCode } : { providerMessage: effectiveProviderMessage ?? providerMessage ?? null, detail: detail ?? null }),
      },
      failureCode ? undefined : safeError
    );

    const deferable = shouldDeferFalError({
        error,
        status,
        detail,
        providerMessage: effectiveProviderMessage ?? providerMessage ?? fallbackMessage,
        providerJobId,
      });

    // A request id cannot turn a definitive enqueue rejection into a pending job.
    const uncertainSubmission = phase === 'submission_unknown' || (phase === undefined && providerSubmissionStarted
      && (params.falPayload.submissionMode === 'enqueue' || isKlingV4FalQueueEngineId(params.engineId))
      && (!status || status >= 500 || status === 408));
    if (isTimeoutError || uncertainSubmission) {
      const progressFloor = Math.min(95, FAL_PROGRESS_FLOOR + FAL_RETRY_DELAYS_MS.length * 5);
      const waitingMessage = uncertainSubmission
        ? 'We are checking whether this generation was accepted. Do not submit again.'
        : 'Rendering is still in progress. We will refresh as soon as the next status arrives.';

      if (providerJobId) {
        await markJobAwaitingFalFn({
          jobId: params.jobId,
          engineId: params.engineId,
          providerJobId,
          message: waitingMessage,
          statusLabel: 'deferred',
          attempt: FAL_RETRY_DELAYS_MS.length + 1,
          context: {
            status,
            deferred: true,
            timeout: true,
          },
          progressFloor,
          deps: { queryFn },
        });
      } else {
        await queryFn(
          `UPDATE app_jobs
             SET status = 'running',
                 progress = $2,
                 message = $3,
                 provisional = FALSE,
                 updated_at = NOW()
           WHERE job_id = $1
             AND status IN ('pending','queued','running','processing','in_progress')`,
          [params.jobId, progressFloor, waitingMessage]
        ).catch((updateError) => {
          console.error('[api/generate] failed to mark timeout job awaiting status refresh', updateError);
        });
      }

      return buildCurrentOrDeferredFalResponse(params.jobId, providerJobId, progressFloor, waitingMessage, queryFn);
    }

    if (deferable) {
      const progressFloor = Math.min(95, FAL_PROGRESS_FLOOR + FAL_RETRY_DELAYS_MS.length * 5);
      const waitingMessage =
        'Rendering is still in progress. No action is needed while we wait for the next status update.';

      await markJobAwaitingFalFn({
        jobId: params.jobId,
        engineId: params.engineId,
        providerJobId,
        message: waitingMessage,
        statusLabel: 'deferred',
        attempt: FAL_RETRY_DELAYS_MS.length + 1,
        context: {
          status,
          deferred: true,
        },
        progressFloor,
        deps: { queryFn },
      });

      return buildCurrentOrDeferredFalResponse(params.jobId, providerJobId, progressFloor, waitingMessage, queryFn);
    }

    let settledJob: PersistedVideoJob;
    try {
      const settings = `CASE
        WHEN provider = 'fal' AND engine_id IN ('kling-v4', 'kling-v4-flash', 'kling-v4-5-preview') AND COALESCE($3, provider_job_id) IS NOT NULL
          THEN jsonb_set(COALESCE(settings_snapshot, '{}'::jsonb), '{falQueueReceiptRequired}',
            jsonb_build_object('requestId', COALESCE($3, provider_job_id)), true)
        ELSE settings_snapshot END`;
      const failureSettings = failureCode
        ? `jsonb_set(COALESCE((${settings}), '{}'::jsonb), '{providerFailure}', $4::jsonb)`
        : settings;
      const persistFailure = async (execute: (sql: string, values?: unknown[]) => Promise<unknown>) => persistedVideoJobRows(await execute(
        `UPDATE app_jobs
         SET status = 'failed',
             progress = 0,
             message = $2,
             provisional = FALSE,
             provider_job_id = COALESCE($3, provider_job_id),
             settings_snapshot = ${failureSettings},
             updated_at = NOW()
         WHERE job_id = $1
           AND status IN ('pending','queued','running','processing','in_progress')
         RETURNING *`,
        [params.jobId, failureMessage, providerJobId, ...(failureCode ? [JSON.stringify({ failureCode })] : [])]
      ));
      const applied = params.paymentMode === 'wallet'
        ? await (params.deps?.withFailureSettlementFn ?? withWalletFailureSettlement)(params.jobId, {
            engineLabel: params.engineLabel, providerJobId, failureMessage, failureOrigin: 'submission_terminal',
          }, executor => persistFailure((sql, values) => executor.query(sql, values)))
        : await persistFailure(queryFn);
      settledJob = await readPersistedVideoJob(params.jobId, queryFn);
      if (!applied.length || settledJob.status === 'completed') {
        return { ok: false, status: 200, body: buildPersistedVideoJobResponse(settledJob) };
      }
    } catch (updateError) {
      console.error('[api/generate] failed to update provisional job after Fal error', updateError);
      // Infrastructure failures after provider work are uncertain, never permission to refund or resubmit.
      try {
        const current = await readPersistedVideoJob(params.jobId, queryFn);
        if (['completed', 'failed'].includes(current.status ?? '')) {
          return { ok: false, status: 200, body: buildPersistedVideoJobResponse(current) };
        }
      } catch { /* The existing job remains the recovery identity while storage is unavailable. */ }
      return buildDeferredFalResponse(params.jobId, providerJobId, FAL_PROGRESS_FLOOR,
        'The generation outcome is being checked. Do not submit again.');
    }

    if (params.pendingReceipt && params.paymentMode !== 'wallet') {
      await rollbackPendingPaymentFn({
        pendingReceipt: params.pendingReceipt,
        walletChargeReserved: params.walletChargeReserved,
        refundDescription,
      });
      // The legacy Stripe rollback reports no outcome. Only a recorded real refund confirms it.
      const receipt = params.pendingReceipt;
      const refunds = await queryFn(`SELECT id FROM app_receipts WHERE job_id=$1 AND user_id=$2
        AND type='refund' AND amount_cents=$3 AND UPPER(currency)=UPPER($4)
        AND stripe_refund_id IS NOT NULL LIMIT 1`,
      [receipt.jobId, receipt.userId, receipt.amountCents, receipt.currency]).catch(() => []);
      if (refunds.length) {
        await queryFn(`UPDATE app_jobs SET payment_status='refunded' WHERE job_id=$1
          AND payment_status NOT IN ('refunded_wallet','refunded')`, [receipt.jobId]);
      }
      settledJob = await readPersistedVideoJob(params.jobId, queryFn);
      if (settledJob.status !== 'failed') {
        return { ok: false, status: 200, body: buildPersistedVideoJobResponse(settledJob) };
      }
    }

    if (status === 422) {
      console.error('[generate] fal returned 422', failureCode ?? providerMessage ?? '<no-provider-message>');
      const translated = translateFalUnprocessableEntity({
        status,
        detail,
        effectiveProviderMessage,
        providerMessage,
        isLumaRay2: params.isLumaRay2,
      });
      const userMessage = failureCode ? failureMessage : toFalFailureMessage(translated.userMessage, params.engineId);

      params.logMetricFn('failed', {
        errorCode: translated.errorCode,
        meta: { stage: 'provider_422', providerJobId },
      });
      return {
        ok: false,
        status: 422,
        body: projectProviderErrorResponse({
          policy: params.clientErrorPolicy,
          body: {
            ok: false,
            error: translated.errorCode,
            message: userMessage,
            providerMessage: null,
            detail: null,
            ...(failureCode ? { failureCode } : {}),
            paymentStatus: settledJob.payment_status,
          },
        }),
      };
    }

    params.logMetricFn('failed', {
      errorCode,
      meta: {
        stage: 'provider_error',
        providerJobId,
        providerStatus: status ?? metadataStatus ?? null,
      },
    });
    return {
      ok: false,
      status: isTimeoutError ? 504 : isQuotaError ? 429 : status ?? 500,
      body: projectProviderErrorResponse({
        policy: params.clientErrorPolicy,
        body: {
          ok: false,
          error: errorCode,
          message: failureMessage,
          providerMessage: null,
          detail: null,
          ...(failureCode ? { failureCode } : {}),
          paymentStatus: settledJob.payment_status,
        },
      }),
    };
  }
}

async function buildCurrentOrDeferredFalResponse(
  jobId: string,
  providerJobId: string | null,
  progress: number,
  message: string,
  queryFn: QueryFn,
): Promise<FalGenerateSubmissionResult> {
  try {
    const current = await readPersistedVideoJob(jobId, queryFn);
    if (['completed', 'failed'].includes(current.status ?? '')) {
      return { ok: false, status: 200, body: buildPersistedVideoJobResponse(current) };
    }
  } catch { /* Preserve recovery through the same job when status reads are unavailable. */ }
  return buildDeferredFalResponse(jobId, providerJobId, progress, message);
}

function buildDeferredFalResponse(
  jobId: string,
  providerJobId: string | null,
  progress: number,
  message: string
): FalGenerateSubmissionResult {
  return {
    ok: false,
    status: 202,
    body: {
      ok: true,
      jobId,
      status: 'running',
      progress,
      providerJobId,
      deferred: true,
      message,
    },
  };
}

function translateFalUnprocessableEntity(params: {
  status: number;
  detail: unknown;
  effectiveProviderMessage: string | null;
  providerMessage: string | null;
  isLumaRay2: boolean;
}) {
  let translatedErrorCode: string | null = null;
  let translatedMessage: string | null = null;
  let translatedProviderMessage: string | null = null;

  const resolveTranslation = (input: ErrorTranslationInput) => {
    const translation = translateError(input);
    translatedErrorCode = translation.code;
    translatedMessage = translation.message;
    translatedProviderMessage = translation.providerMessage ?? translation.originalMessage ?? null;
  };

  if (params.detail && Array.isArray(params.detail) && params.detail.length) {
    const firstDetail = params.detail[0] as Record<string, unknown>;
    const detailCode = typeof firstDetail.type === 'string' ? firstDetail.type : undefined;
    const detailMessage = typeof firstDetail.msg === 'string' ? firstDetail.msg : undefined;
    resolveTranslation({
      code: detailCode ?? 'FAL_UNPROCESSABLE_ENTITY',
      status: params.status,
      message: detailMessage ?? params.effectiveProviderMessage ?? params.providerMessage ?? null,
      providerMessage: detailMessage ?? params.effectiveProviderMessage ?? params.providerMessage ?? null,
    });
  } else if (params.detail && typeof params.detail === 'object') {
    const detailRecord = params.detail as Record<string, unknown>;
    const detailCode = typeof detailRecord.code === 'string' ? detailRecord.code : undefined;
    const detailMessage = typeof detailRecord.message === 'string' ? detailRecord.message : undefined;
    resolveTranslation({
      code: detailCode ?? 'FAL_UNPROCESSABLE_ENTITY',
      status: params.status,
      message: detailMessage ?? params.effectiveProviderMessage ?? params.providerMessage ?? null,
      providerMessage: detailMessage ?? params.effectiveProviderMessage ?? params.providerMessage ?? null,
    });
  } else {
    resolveTranslation({
      code: 'FAL_UNPROCESSABLE_ENTITY',
      status: params.status,
      message: params.effectiveProviderMessage ?? params.providerMessage ?? null,
      providerMessage: params.effectiveProviderMessage ?? params.providerMessage ?? null,
    });
  }

  const errorCode = translatedErrorCode ?? 'FAL_UNPROCESSABLE_ENTITY';
  return {
    errorCode,
    userMessage: params.isLumaRay2
      ? LUMA_RAY2_ERROR_UNSUPPORTED
      : translatedMessage ?? 'This request cannot be processed for this engine. Please adjust your inputs and try again.',
    providerMessage: translatedProviderMessage ?? params.effectiveProviderMessage ?? params.providerMessage ?? null,
  };
}
