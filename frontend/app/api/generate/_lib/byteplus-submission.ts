import { isSeedance25EngineId, isSeedance26EngineId } from '@/lib/seedance-model-variants';
import type { EngineInputSchema, Mode, PricingSnapshot } from '@/types/engines';
import { query } from '@/lib/db';
import {
  buildReferenceMediaItems,
  resolveEngineReferenceBudget,
  type ReferenceBudgetValuesByField,
} from '@/lib/reference-budget';
import {
  BYTEPLUS_MODELARK_PROVIDER,
  assertBytePlusSeedanceSubmissionEnabled,
  assertBytePlusTransportConfigured,
  buildBytePlusSeedancePayload,
  BytePlusModelArkError,
  getBytePlusArkConfig,
  getBytePlusModelArkClient,
  getBytePlusSeedanceAllowedModes,
  isBytePlusModelArkEnabled,
  getBytePlusSeedanceDurationOptions,
  getBytePlusSeedanceAllowedResolutions,
  getBytePlusTaskFailureCode,
  getBytePlusUserSafeErrorMessage,
  requireBytePlusSeedanceProfile,
  resolveBytePlusTransport,
  resolveBytePlusSeedanceModelId,
  scrubBytePlusError,
} from '@/server/video-providers/byteplus-modelark';
import { rollbackPendingPayment } from './payment-rollback';
import {
  buildUserFacingRefundDescription,
  toUserFacingFailureMessage,
} from '@/server/user-facing-failure-messages';
import type { PaymentMode, PendingReceipt } from './initial-video-job';
import { prepareSeedanceWorkflowSubmission, type SeedanceSubmissionWorkflow } from '@/server/seedance-workflow-submission';
import { reconcileSeedanceWorkflowOutcome } from '@/server/seedance-workflow-outcome';
import type { BytePlusPendingJob } from '@/server/byteplus-poll-types';
import { getBytePlusSeedanceModeResolutions } from '@/lib/byteplus-mode-capabilities';
import { claimBytePlusLasSubmission, getBytePlusSubmissionState, preserveBytePlusLasSubmission,
  readOwnedBytePlusLasSubmission, recordBytePlusLasSubmissionAccepted,
  recordBytePlusLasSubmissionRejection } from '@/server/byteplus-submission-state';
import { markBytePlusJobFailed } from '@/server/byteplus-poll-failure';
import { createBytePlusMediaTransport } from '@/server/video-providers/byteplus-modelark-media-access';

type QueryFn = (sql: string, params?: unknown[]) => Promise<unknown>;
type LogMetricFn = (
  kind: 'accepted' | 'failed',
  options: { jobId?: string; errorCode?: string; meta?: Record<string, unknown> }
) => void;

type BytePlusSubmissionDeps = {
  getBytePlusArkConfigFn?: typeof getBytePlusArkConfig;
  buildBytePlusSeedancePayloadFn?: typeof buildBytePlusSeedancePayload;
  getBytePlusModelArkClientFn?: typeof getBytePlusModelArkClient;
  getBytePlusSeedanceAllowedResolutionsFn?: typeof getBytePlusSeedanceAllowedResolutions;
  getBytePlusSeedanceDurationOptionsFn?: typeof getBytePlusSeedanceDurationOptions;
  resolveBytePlusSeedanceModelIdFn?: typeof resolveBytePlusSeedanceModelId;
  getBytePlusUserSafeErrorMessageFn?: typeof getBytePlusUserSafeErrorMessage;
  getBytePlusTaskFailureCodeFn?: typeof getBytePlusTaskFailureCode;
  scrubBytePlusErrorFn?: typeof scrubBytePlusError;
  queryFn?: QueryFn;
  rollbackPendingPaymentFn?: typeof rollbackPendingPayment;
  persistProviderJobIdFn?: (providerJobId: string) => Promise<void>;
  logMetricFn?: LogMetricFn;
};

export type BytePlusSubmissionResult =
  | {
      ok: true;
      body: Record<string, unknown>;
    }
  | {
      ok: false;
      body: Record<string, unknown>;
      status: number;
    };

export async function submitBytePlusGenerateTask(params: {
  seedanceWorkflow?: SeedanceSubmissionWorkflow;
  jobId: string;
  userId: string;
  engineId: string;
  engineLabel: string;
  prompt: string;
  durationSec: number;
  durationOption?: number | string | null;
  extraInputValues?: Record<string, unknown>;
  mode: Mode;
  initialImageUrl: string | null | undefined;
  endImageUrl: string | null;
  normalizedReferenceImages: string[];
  videoUrls: string[];
  resolvedAudioUrl: string | null | undefined;
  audioUrls: string[];
  effectiveResolution: string;
  aspectRatio: string | null;
  audioEnabled: boolean | undefined;
  cameraFixed?: boolean | null;
  seed?: number | null;
  placeholderThumb: string;
  pricing: PricingSnapshot;
  paymentStatus: string;
  pendingReceipt: PendingReceipt | null;
  paymentMode: PaymentMode;
  walletChargeReserved: boolean;
  batchId: string | null;
  groupId: string | null;
  iterationIndex: number | null;
  iterationCount: number | null;
  renderIds: Array<string | null> | null;
  heroRenderId: string | null;
  localKey: string | null;
  inputSchema?: EngineInputSchema | null;
  referenceValuesByField?: ReferenceBudgetValuesByField<string>;
  deps?: BytePlusSubmissionDeps;
}): Promise<BytePlusSubmissionResult> {
  const deps = params.deps ?? {};
  const getBytePlusArkConfigFn = deps.getBytePlusArkConfigFn ?? getBytePlusArkConfig;
  const buildBytePlusSeedancePayloadFn = deps.buildBytePlusSeedancePayloadFn ?? buildBytePlusSeedancePayload;
  const getBytePlusModelArkClientFn = deps.getBytePlusModelArkClientFn ?? getBytePlusModelArkClient;
  const getBytePlusSeedanceAllowedResolutionsFn =
    deps.getBytePlusSeedanceAllowedResolutionsFn ?? getBytePlusSeedanceAllowedResolutions;
  const getBytePlusSeedanceDurationOptionsFn =
    deps.getBytePlusSeedanceDurationOptionsFn ?? getBytePlusSeedanceDurationOptions;
  const resolveBytePlusSeedanceModelIdFn = deps.resolveBytePlusSeedanceModelIdFn ?? resolveBytePlusSeedanceModelId;
  const getBytePlusUserSafeErrorMessageFn = deps.getBytePlusUserSafeErrorMessageFn ?? getBytePlusUserSafeErrorMessage;
  const getBytePlusTaskFailureCodeFn =
    deps.getBytePlusTaskFailureCodeFn ?? getBytePlusTaskFailureCode;
  const scrubBytePlusErrorFn = deps.scrubBytePlusErrorFn ?? scrubBytePlusError;
  const queryFn = deps.queryFn ?? query;
  const rollbackPendingPaymentFn = deps.rollbackPendingPaymentFn ?? rollbackPendingPayment;
  const persistProviderJobIdFn = deps.persistProviderJobIdFn;
  const logMetricFn = deps.logMetricFn;
  let providerAttempted = false;
  let acceptedProviderJobId: string | null = null;
  let submissionTransport: 'modelark' | 'las' = 'las';
  let sanitizeMediaDiagnostics: (value: unknown) => unknown = value => value;
  const reliableLasSubmission = isSeedance25EngineId(params.engineId) && params.mode === 'v2v';
  const uncertainResponse = (): BytePlusSubmissionResult => ({ ok: false, status: 503, body: {
    ok: false, error: 'BYTEPLUS_SUBMISSION_UNCERTAIN', jobId: params.jobId,
    paymentStatus: params.paymentStatus, message: 'Submission is being checked. Do not submit again.',
  } });
  const existingResponse = (job: BytePlusPendingJob): BytePlusSubmissionResult => job.provider_job_id
    ? { ok: true, body: { ok: true, jobId: job.job_id, status: job.status,
      providerJobId: job.provider_job_id, videoUrl: job.video_url ?? null,
      paymentStatus: job.payment_status, pricing: job.pricing_snapshot } }
    : job.status === 'failed'
      ? { ok: false, status: 409, body: { ok: false, error: 'BYTEPLUS_SUBMISSION_ALREADY_RESOLVED',
        jobId: job.job_id, status: job.status, paymentStatus: job.payment_status } }
      : uncertainResponse();

  try {
    if (reliableLasSubmission) {
      const existing = await readOwnedBytePlusLasSubmission(params.jobId, params.userId, queryFn);
      if (existing.provider_job_id || getBytePlusSubmissionState(existing.settings_snapshot) || existing.status !== 'pending') {
        return existingResponse(existing);
      }
      if (params.paymentMode !== 'wallet') {
        throw new BytePlusModelArkError('This workflow requires wallet funding.', { status: 400, code: 'BYTEPLUS_LAS_WALLET_REQUIRED' });
      }
    }
    assertBytePlusSeedanceSubmissionEnabled(params.engineId);
    // Validate before toBytePlusMode can turn an unknown operation into a paid text task.
    if (isSeedance26EngineId(params.engineId) && (!isBytePlusModelArkEnabled()
      || !getBytePlusSeedanceAllowedModes(params.engineId).includes(params.mode))) {
      throw new BytePlusModelArkError('Seedance 2.6 generation is disabled for this mode.', {
        status: 404, code: 'BYTEPLUS_ENGINE_DISABLED',
      });
    }
    submissionTransport = params.seedanceWorkflow ? 'modelark' : resolveBytePlusTransport(params.engineId, params.mode);
    if (reliableLasSubmission && submissionTransport === 'modelark') {
      assertBytePlusTransportConfigured(params.engineId, params.seedanceWorkflow ? 't2v' : params.mode);
    }
    const profile = requireBytePlusSeedanceProfile(params.engineId);
    const config = getBytePlusArkConfigFn();
    const generateAudio =
      profile.generatedAudio && params.audioEnabled !== false;
    const referenceBudget = resolveEngineReferenceBudget(
      params.inputSchema,
      params.mode
    );
    const referenceMediaItems =
      referenceBudget && params.inputSchema
        ? buildReferenceMediaItems(
            params.inputSchema,
            params.mode,
            params.referenceValuesByField ?? {}
          )
        : undefined;
    const payloadInput: Parameters<typeof buildBytePlusSeedancePayload>[0] = {
      modelId: resolveBytePlusSeedanceModelIdFn(params.engineId, config),
      prompt: params.prompt,
      durationSec: params.durationSec,
      durationOption: params.durationOption,
      mode: toBytePlusMode(params.mode),
      transport: submissionTransport,
      ...(params.extraInputValues?.output_format !== undefined ? { outputFormat: params.extraInputValues.output_format as 'mp4' | 'mov' } : {}),
      ...(params.extraInputValues?.return_last_frame !== undefined ? { returnLastFrame: params.extraInputValues.return_last_frame as boolean } : {}),
      ...(params.extraInputValues?.watermark !== undefined ? { watermark: params.extraInputValues.watermark as boolean } : {}),
      imageUrl: params.mode === 'i2v' ? params.initialImageUrl : null,
      endImageUrl: params.mode === 'i2v' ? params.endImageUrl : null,
      referenceImageUrls: params.mode === 'ref2v' || params.mode === 'v2v' || params.mode === 'extend' ? params.normalizedReferenceImages : undefined,
      referenceVideoUrls:
        params.mode === 'ref2v' || params.mode === 'v2v' || params.mode === 'extend' ? params.videoUrls : undefined,
      referenceAudioUrls:
        params.mode === 'ref2v' || params.mode === 'v2v' || params.mode === 'extend'
          ? Array.from(new Set([...(params.resolvedAudioUrl ? [params.resolvedAudioUrl] : []), ...params.audioUrls]))
          : undefined,
      resolution: params.effectiveResolution,
      ratio: params.aspectRatio,
      ...(isSeedance25EngineId(params.engineId) ? { inheritSourceAspectRatio: true } : {}),
      generateAudio,
      ...(params.engineId === 'seedance-1-5-pro' && typeof params.cameraFixed === 'boolean'
        ? { cameraFixed: params.cameraFixed } : {}),
      ...(params.engineId === 'seedance-1-5-pro' && typeof params.seed === 'number'
        ? { seed: params.seed } : {}),
      allowedModes: profile.supportedModes,
      allowedAspectRatios: profile.aspectRatios,
      allowedResolutions: getBytePlusSeedanceModeResolutions(params.engineId, params.mode,
        getBytePlusSeedanceAllowedResolutionsFn(params.engineId), submissionTransport),
      allowedDurationOptions: getBytePlusSeedanceDurationOptionsFn(params.engineId),
      ...(referenceBudget
        ? { referenceBudget, referenceMediaItems: referenceMediaItems ?? [] }
        : {}),
    };
    const workflow = params.seedanceWorkflow ? await prepareSeedanceWorkflowSubmission({
      workflow: params.seedanceWorkflow, jobId: params.jobId, userId: params.userId,
      engineId: params.engineId, iterationCount: params.iterationCount, paymentMode: params.paymentMode, payloadInput,
    }, queryFn) : null;
    const payload = workflow?.payload ?? buildBytePlusSeedancePayloadFn(payloadInput);
    const transport = submissionTransport;
    const client = getBytePlusModelArkClientFn(transport);
    const mediaTransport = await createBytePlusMediaTransport({ payload, userId: params.userId });
    sanitizeMediaDiagnostics = mediaTransport.sanitize;
    if (reliableLasSubmission && !await claimBytePlusLasSubmission(params.jobId, params.userId, queryFn, transport)) {
      return existingResponse(await readOwnedBytePlusLasSubmission(params.jobId, params.userId, queryFn));
    }
    providerAttempted = true;
    const providerTask = await client.createSeedanceFastTask(mediaTransport.payload);
    const providerJobId = providerTask.providerJobId;
    acceptedProviderJobId = providerJobId;
    if (reliableLasSubmission) await recordBytePlusLasSubmissionAccepted({ jobId: params.jobId,
      userId: params.userId, providerJobId, queryFn });
    await persistProviderJobIdFn?.(providerJobId);
    const status = providerTask.status === 'running' ? 'running' : 'queued';
    const progress = providerTask.status === 'running' ? 30 : 10;

    await queryFn(
      `UPDATE app_jobs
       SET status = $2,
           progress = $3,
           message = $4,
           provider = $5,
           provider_job_id = $6,
           settings_snapshot = jsonb_set(
             COALESCE(settings_snapshot, '{}'::jsonb),
             '{byteplusTransport}',
             to_jsonb($7::text),
             true
           ),
           mcp_trial_outcome_disposition = CASE
             WHEN payment_status = 'included_mcp_trial'
               AND mcp_trial_outcome_disposition IS NULL THEN 'accepted'
             ELSE mcp_trial_outcome_disposition
           END,
           provisional = FALSE,
           updated_at = NOW()
       WHERE job_id = $1`,
      [params.jobId, status, progress, 'Render submitted.', BYTEPLUS_MODELARK_PROVIDER, providerJobId, transport]
    );
    await workflow?.recordAccepted(providerJobId);
    logMetricFn?.('accepted', {
      jobId: params.jobId,
      meta: {
        providerJobId,
        provider: BYTEPLUS_MODELARK_PROVIDER,
        transport,
        inputSummary: {
          mode: params.mode,
          promptLength: params.prompt.length,
          durationSec: params.durationSec,
          resolution: params.effectiveResolution,
          aspectRatio: params.aspectRatio,
          generateAudio: params.audioEnabled !== false,
          hasImage: Boolean(params.mode === 'i2v' && params.initialImageUrl),
          hasEndImage: Boolean(params.mode === 'i2v' && params.endImageUrl),
          referenceImageCount: params.mode === 'ref2v' || params.mode === 'v2v' ? params.normalizedReferenceImages.length : 0,
          referenceVideoCount:
            params.mode === 'ref2v' || params.mode === 'v2v' || params.mode === 'extend' ? params.videoUrls.length : 0,
          referenceAudioCount:
            params.mode === 'ref2v' || params.mode === 'v2v' ? params.audioUrls.length : 0,
        },
      },
    });

    return {
      ok: true,
      body: {
        ok: true,
        jobId: params.jobId,
        videoUrl: null,
        video: null,
        thumbUrl: params.placeholderThumb,
        status,
        progress,
        pricing: params.pricing,
        paymentStatus: params.paymentStatus,
        provider: BYTEPLUS_MODELARK_PROVIDER,
        providerJobId,
        batchId: params.batchId,
        groupId: params.groupId,
        iterationIndex: params.iterationIndex,
        iterationCount: params.iterationCount,
        renderIds: params.renderIds,
        heroRenderId: params.heroRenderId,
        localKey: params.localKey,
      },
    };
  } catch (error) {
    const providerMessage = scrubBytePlusErrorFn(sanitizeMediaDiagnostics(error));
    const providerStatus = error instanceof BytePlusModelArkError ? error.status : null;
    if (reliableLasSubmission && providerAttempted && (acceptedProviderJobId || !providerStatus || providerStatus < 400 || providerStatus >= 500 || providerStatus === 408)) {
      await preserveBytePlusLasSubmission({ jobId: params.jobId, userId: params.userId,
        providerJobId: acceptedProviderJobId, queryFn }).catch(() => undefined);
      return uncertainResponse();
    }
    if (params.seedanceWorkflow && providerAttempted && (acceptedProviderJobId || !providerStatus || providerStatus < 400 || providerStatus >= 500)) {
      await queryFn(`UPDATE app_jobs SET status = CASE WHEN $3::text IS NULL THEN 'provider_polling_stalled' ELSE 'queued' END,
        provider_job_id = COALESCE(provider_job_id, $3), message = $4, provisional = FALSE, updated_at = now()
        WHERE job_id = $1 AND user_id = $2 AND status IN ('pending', 'queued', 'running')`,
        [params.jobId, params.userId, acceptedProviderJobId, 'This render needs review before retrying or refunding.'])
        .catch(() => undefined);
      return { ok: false, status: 503, body: { ok: false, error: 'SEEDANCE_WORKFLOW_SUBMISSION_UNCERTAIN',
        jobId: params.jobId, paymentStatus: params.paymentStatus, message: 'Submission is being checked. Do not submit again.' } };
    }
    const providerErrorCode =
      error instanceof BytePlusModelArkError && error.code
        ? error.code
        : 'BYTEPLUS_PROVIDER_ERROR';
    const failureCode = getBytePlusTaskFailureCodeFn(
      providerMessage,
      providerErrorCode
    );
    const errorCode = failureCode ?? providerErrorCode;
    const failureMessage =
      errorCode === 'BYTEPLUS_ENGINE_DISABLED'
        ? 'This engine is temporarily unavailable.'
        : errorCode === 'BYTEPLUS_ENGINE_PROFILE_MISSING'
        ? 'This engine is not configured for BytePlus.'
        : toUserFacingFailureMessage(
            getBytePlusUserSafeErrorMessageFn(providerMessage, providerErrorCode)
          );
    const responseStatus =
      error instanceof BytePlusModelArkError && error.code === 'BYTEPLUS_ENGINE_DISABLED'
        ? 404
        : error instanceof BytePlusModelArkError && error.code === 'BYTEPLUS_ENGINE_PROFILE_MISSING'
        ? 400
        : providerStatus && providerStatus >= 400 && providerStatus < 500
          ? 502
          : 503;
    const localReferenceAccessFailure = !providerAttempted
      && error instanceof BytePlusModelArkError && error.code === 'REFERENCE_ACCESS_FAILED';
    // A failed local grant cannot have dispatched work or consumed the free trial.
    const trialDisposition = localReferenceAccessFailure || (providerStatus && providerStatus >= 400 && providerStatus < 500)
      ? 'definitive_failure'
      : 'unknown';
    if (reliableLasSubmission) {
      try {
        const stored = await readOwnedBytePlusLasSubmission(params.jobId, params.userId, queryFn);
        // A lost database acknowledgement may hide a committed claim. Never refund that attempt as a local failure.
        if (!providerAttempted && getBytePlusSubmissionState(stored.settings_snapshot)) return existingResponse(stored);
        if (stored.payment_status === 'paid_direct') {
          await preserveBytePlusLasSubmission({ jobId: params.jobId, userId: params.userId, providerJobId: null, queryFn });
          return uncertainResponse();
        }
        if (!await recordBytePlusLasSubmissionRejection({ jobId: params.jobId, userId: params.userId,
          message: failureMessage, errorCode, attempted: providerAttempted, queryFn, transport: submissionTransport })) {
          return existingResponse(await readOwnedBytePlusLasSubmission(params.jobId, params.userId, queryFn));
        }
        await markBytePlusJobFailed(stored, failureMessage, null, { providerErrorCode, failureCode });
        const terminal = await readOwnedBytePlusLasSubmission(params.jobId, params.userId, queryFn);
        return { ok: false, status: responseStatus, body: { ok: false, error: errorCode,
          message: failureMessage, jobId: params.jobId, failureCode, paymentStatus: terminal.payment_status,
          ...(terminal.payment_status === 'refunded_wallet' ? {
            refundedAmountCents: terminal.final_price_cents, currency: terminal.currency,
          } : {}),
        } };
      } catch {
        console.warn('[byteplus] LAS rejection reconciliation deferred');
        return { ok: false, status: 503, body: { ok: false, error: 'BYTEPLUS_RECONCILIATION_PENDING',
          jobId: params.jobId, paymentStatus: params.paymentStatus,
          message: 'This render is being checked before its payment is returned.' } };
      }
    }
    console.warn('[byteplus] task submission failed', {
      jobId: params.jobId,
      engineId: params.engineId,
      status: providerStatus,
      code: errorCode,
      message: providerMessage,
    });
    try {
      const providerFailureJson = failureCode
        ? JSON.stringify({
            provider: BYTEPLUS_MODELARK_PROVIDER,
            providerErrorCode,
            failureCode,
          })
        : null;
      await queryFn(
        `UPDATE app_jobs
         SET status = 'failed',
             progress = 0,
             message = $2,
             provider = $3,
             provisional = FALSE,
             payment_status = CASE WHEN $4::text IS NOT NULL THEN $4 ELSE payment_status END,
             settings_snapshot = CASE
               WHEN $5::jsonb IS NULL THEN settings_snapshot
               ELSE jsonb_set(
                 COALESCE(settings_snapshot, '{}'::jsonb),
                 '{providerFailure}',
                 $5::jsonb,
                 true
               )
             END,
             mcp_trial_outcome_disposition = CASE
               WHEN payment_status <> 'included_mcp_trial' THEN mcp_trial_outcome_disposition
               WHEN mcp_trial_outcome_disposition IN ('completed', 'definitive_failure', 'canceled')
                 THEN mcp_trial_outcome_disposition
               WHEN $6 = 'definitive_failure' THEN 'definitive_failure'
               WHEN mcp_trial_outcome_disposition IS NULL
                 OR mcp_trial_outcome_disposition = 'accepted' THEN 'unknown'
               ELSE mcp_trial_outcome_disposition
             END,
             updated_at = NOW()
         WHERE job_id = $1`,
        [
          params.jobId,
          failureMessage,
          BYTEPLUS_MODELARK_PROVIDER,
          null,
          providerFailureJson,
          trialDisposition,
        ]
      );
    } catch (updateError) {
      console.warn('[byteplus] failed to mark submission failure', { jobId: params.jobId }, updateError);
    }
    let paymentStatus = params.paymentStatus;
    let refundedAmountCents: number | undefined;
    if (params.pendingReceipt) {
      await rollbackPendingPaymentFn({
        pendingReceipt: params.pendingReceipt,
        walletChargeReserved: params.walletChargeReserved,
        refundDescription: buildUserFacingRefundDescription({
          engineLabel: params.engineLabel,
          durationSec: params.durationSec,
          reason: failureMessage,
        }),
      });
      // Rollback deliberately swallows persistence errors. Confirm the ledger
      // before telling the customer that their payment has been returned.
      try {
        const receipt = params.pendingReceipt;
        const walletRefund = params.paymentMode === 'wallet' && params.walletChargeReserved;
        const refunds = await queryFn(
          `SELECT id FROM app_receipts
           WHERE job_id = $1 AND type = 'refund'
             AND user_id = $2 AND amount_cents = $3 AND currency = $4
             AND stripe_refund_id IS ${walletRefund ? '' : 'NOT '}NULL
           LIMIT 1`,
          [params.jobId, params.userId, receipt.amountCents, receipt.currency]
        );
        if (Array.isArray(refunds) && refunds.length > 0) {
          paymentStatus = walletRefund ? 'refunded_wallet' : 'refunded';
          if (walletRefund) refundedAmountCents = receipt.amountCents;
          await queryFn(
            `UPDATE app_jobs SET payment_status = $2, updated_at = NOW()
             WHERE job_id = $1 AND user_id = $3`,
            [params.jobId, paymentStatus, params.userId]
          );
        }
      } catch (refundError) {
        console.warn('[byteplus] could not confirm refund state', { jobId: params.jobId }, refundError);
      }
    }
    if (params.seedanceWorkflow) {
      try {
        const jobs = await queryFn(
          `SELECT job_id, user_id, engine_id, provider_job_id, settings_snapshot FROM app_jobs
           WHERE job_id = $1 AND user_id = $2 AND provider = $3 AND status = 'failed'`,
          [params.jobId, params.userId, BYTEPLUS_MODELARK_PROVIDER]
        );
        if (Array.isArray(jobs) && jobs.length === 1) {
          await reconcileSeedanceWorkflowOutcome(jobs[0] as BytePlusPendingJob, 'failed',
            async <T,>(sql: string, values?: readonly unknown[]) => await queryFn(sql, values ? [...values] : undefined) as T[]);
        }
      } catch (outcomeError) {
        console.warn('[byteplus] could not reconcile Draft workflow failure', { jobId: params.jobId }, outcomeError);
      }
    }
    logMetricFn?.('failed', {
      jobId: params.jobId,
      errorCode,
      meta: {
        provider: BYTEPLUS_MODELARK_PROVIDER,
        providerStatus,
        providerErrorCode,
        failureCode,
      },
    });

    return {
      ok: false,
      status: responseStatus,
      body: {
        ok: false,
        error: errorCode,
        message: failureMessage,
        jobId: params.jobId,
        failureCode,
        paymentStatus,
        ...(refundedAmountCents !== undefined ? { refundedAmountCents, currency: params.pendingReceipt!.currency } : {}),
      },
    };
  }
}

function toBytePlusMode(mode: Mode): 't2v' | 'i2v' | 'ref2v' | 'v2v' | 'extend' {
  return mode === 'i2v'
    ? 'i2v'
    : mode === 'ref2v'
      ? 'ref2v'
      : mode === 'v2v'
        ? 'v2v'
        : mode === 'extend'
          ? 'extend'
          : 't2v';
}
