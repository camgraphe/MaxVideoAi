import { query } from '@/lib/db';
import type { GeneratePayload } from '@/lib/fal-types';
import { MAGI_2_ID } from '@/lib/magi-2';
import { withWalletFailureSettlement } from '@/server/fal-webhook-refunds';
import { isStorageConfigured } from '@/server/storage';
import { getKnownGenerationFailureMessage } from '@/lib/generation-failure-messages';
import { terminalGenerationFailureCode } from '@/lib/video-failure-codes';
import { getSandAiAdapter, SandAiError, SAND_AI_PROVIDER } from '@/server/video-providers/sand-ai';
import { createProviderAttempt, markProviderAttemptFailed, ProviderAttemptAlreadyClaimed } from '@/server/video-providers/provider-attempts';
import { persistDirectProviderAcceptance } from './direct-provider-acceptance';
import { rollbackPendingPayment } from './payment-rollback';
import { buildPersistedVideoJobResponse, readPersistedVideoJob } from './persisted-video-job';
import type { GenerateProviderSubmissionParams, GenerateProviderSubmissionResult } from './video-provider-submission';

function urlsAt(payload: GeneratePayload, slot: string) {
  return (payload.inputs ?? []).flatMap((input) => input.slotId === slot && input.url ? [input.url] : []);
}

export function buildSandAiSubmitInput(params: Pick<GenerateProviderSubmissionParams,
  'jobId' | 'engineId' | 'mode' | 'prompt' | 'durationSec' | 'aspectRatio' | 'effectiveResolution' | 'audioEnabled' | 'falPayload'>) {
  const { falPayload: payload, mode } = params;
  const hasReferences = mode === 'ref2v' || mode === 'v2v';
  const frameMode = mode === 'i2v' || mode === 'fl2v';
  const source = mode === 'v2v' ? urlsAt(payload, 'video_url')[0] ?? payload.videoUrl : undefined;
  const firstFrame = payload.imageUrl ?? urlsAt(payload, mode === 'i2v' ? 'image_url' : 'start_image_url')[0];
  const lastFrame = payload.endImageUrl ?? urlsAt(payload, 'end_image_url')[0];
  const selectedImages = urlsAt(payload, 'reference_image_urls');
  return {
    publicJobId: params.jobId, engineId: params.engineId, mode, prompt: params.prompt,
    durationSec: params.durationSec, aspectRatio: params.aspectRatio, resolution: params.effectiveResolution,
    audioEnabled: params.audioEnabled ?? payload.audio, seed: payload.seed,
    ...(frameMode ? { imageUrl: firstFrame, endImageUrl: lastFrame } : {}),
    ...(hasReferences ? {
      referenceImageUrls: selectedImages.length ? selectedImages : payload.referenceImages,
      referenceVideoUrls: [...(source ? [source] : []), ...urlsAt(payload, 'reference_video_urls')],
      referenceAudioUrls: urlsAt(payload, 'reference_audio_urls'),
    } : {}),
  };
}

const pendingReview = 'We could not confirm the MAGI-2 submission. Check this render in Activity before attempting a new one.';
const active = ['pending', 'queued', 'running', 'processing', 'in_progress'];

export async function submitSandAiGenerateTask(params: GenerateProviderSubmissionParams): Promise<GenerateProviderSubmissionResult> {
  const { jobId, mode, durationSec } = params;
  const input = buildSandAiSubmitInput(params);
  const acceptedBody = {
    ok: true, jobId, status: 'queued', videoUrl: null, video: null, thumbUrl: params.placeholderThumb, progress: 10,
    pricing: params.pricing, paymentStatus: params.paymentStatus,
    provider: SAND_AI_PROVIDER, batchId: params.batchId, groupId: params.groupId, iterationIndex: params.iterationIndex,
    iterationCount: params.iterationCount, renderIds: params.renderIds, heroRenderId: params.heroRenderId, localKey: params.localKey,
  };

  let attempt;
  try {
    attempt = await createProviderAttempt({
      claimOnce: true, publicJobId: jobId, attemptIndex: 1, provider: SAND_AI_PROVIDER, providerModel: MAGI_2_ID,
      requestSnapshot: {
        mode, durationSec, resolution: input.resolution, aspectRatio: input.aspectRatio, audioEnabled: input.audioEnabled !== false,
        imageCount: input.referenceImageUrls?.length ?? 0, videoCount: input.referenceVideoUrls?.length ?? 0,
        audioCount: input.referenceAudioUrls?.length ?? 0,
      },
    });
  } catch (error) {
    if (!(error instanceof ProviderAttemptAlreadyClaimed)) throw error;
    const existing = await readPersistedVideoJob(jobId, query);
    return { kind: 'accepted_response', body: { ...acceptedBody, ...buildPersistedVideoJobResponse(existing, params.localKey) } };
  }

  let ack;
  try {
    if (!isStorageConfigured()) throw new SandAiError('MAGI_STORAGE_NOT_CONFIGURED', 503);
    if (mode === 'v2v' && !urlsAt(params.falPayload, 'video_url').length && !params.falPayload.videoUrl) {
      throw new SandAiError('MAGI_SOURCE_REQUIRED', 400);
    }
    ack = await getSandAiAdapter().submit(input);
  } catch (error) {
    const failure = error instanceof SandAiError ? error : new SandAiError('MAGI_SUBMISSION_UNKNOWN', null, true);
    if (failure.uncertain) {
      await query(`UPDATE app_jobs SET status='provider_polling_stalled',message=$2,provisional=FALSE,updated_at=NOW()
        WHERE job_id=$1 AND provider=$3 AND provider_job_id IS NULL AND status=ANY($4::text[])`,
      [jobId, pendingReview, SAND_AI_PROVIDER, active]);
      await markProviderAttemptFailed({ attemptId: attempt.id, errorCode: failure.code,
        errorClass: 'submission_unknown', status: 'polling_stalled', responseSnapshot: { requestId: failure.requestId } });
      return { kind: 'accepted_response', body: { ...acceptedBody, status: 'provider_polling_stalled', deferred: true, message: pendingReview } };
    }

    const inputRejected = failure.status === 400 && !['InsufficientBalance', 'InvalidEndpointOrModel.NotFound'].includes(failure.code);
    const failureCode = terminalGenerationFailureCode(failure.code);
    const message = getKnownGenerationFailureMessage({ failureCode }) ?? (inputRejected ? 'MAGI-2 could not use these inputs. Check the prompt and media for this mode.'
      : 'MAGI-2 is temporarily unavailable. Please try again later.');
    const failed = await withWalletFailureSettlement(jobId, {
      engineLabel: params.engineLabel, failureMessage: message, failureOrigin: 'provider_submission_rejected',
    }, async (executor) => {
      const updated = await executor.query(`UPDATE app_jobs SET status='failed',progress=0,message=$2,provisional=FALSE,updated_at=NOW(),
        settings_snapshot=CASE WHEN $5::text IS NULL THEN settings_snapshot ELSE
          jsonb_set(COALESCE(settings_snapshot,'{}'::jsonb),'{providerFailure}',jsonb_build_object('failureCode',$5::text)) END
        WHERE job_id=$1 AND provider=$3 AND provider_job_id IS NULL AND status=ANY($4::text[]) RETURNING job_id`,
      [jobId, message, SAND_AI_PROVIDER, active, failureCode]);
      if (updated.length) await markProviderAttemptFailed({ attemptId: attempt.id, errorCode: failure.code,
        errorClass: 'provider_rejected', responseSnapshot: { requestId: failure.requestId }, queryFn: executor.query });
      return updated.length > 0;
    });
    if (failed && params.paymentMode === 'direct' && params.pendingReceipt) {
      await rollbackPendingPayment({ pendingReceipt: params.pendingReceipt, walletChargeReserved: false, refundDescription: message });
    }
    params.logMetricFn('failed', { jobId, errorCode: failure.code, meta: { provider: SAND_AI_PROVIDER } });
    return { kind: 'error_response', status: inputRejected ? 400 : 503, body: { ok: false, jobId, error: 'MAGI_SUBMISSION_REJECTED', ...(failureCode ? { failureCode } : {}), message } };
  }

  return {
    kind: 'accepted_response',
    body: await persistDirectProviderAcceptance({
      jobId, provider: SAND_AI_PROVIDER, providerJobId: ack.providerJobId, attemptId: attempt.id,
      responseSnapshot: ack.raw, acceptedBody: { ...acceptedBody, providerJobId: ack.providerJobId }, status: 'queued',
      progress: 10, localKey: params.localKey, queryFn: query,
      logAccepted: () => params.logMetricFn('accepted', { jobId, meta: { provider: SAND_AI_PROVIDER, providerJobId: ack.providerJobId } }),
    }),
  };
}
