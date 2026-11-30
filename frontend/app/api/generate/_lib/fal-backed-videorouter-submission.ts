import { generationIssues } from '@/lib/generation-issue-guidance';
import { query } from '@/lib/db';
import { nextPurchaseProvider, purchaseRoutingSnapshot } from '@/lib/video-purchase-decision';
import type { withWalletFailureSettlement } from '@/server/fal-webhook-refunds';
import { createOwnedMediaReadUrl } from '@/server/owned-media-read-access';
import { ownedMediaStorageKeyForUrl } from '@/server/storage-read';
import { createProviderAttempt, linkProviderFallbackAttempt, markProviderAttemptAccepted, markProviderAttemptFailed,
  ProviderAttemptAlreadyClaimed, syncProviderAttemptTerminalStatus } from '@/server/video-providers/provider-attempts';
import { customerPurchaseCeiling } from '@/server/video-providers/purchase-router';
import { createPinnedVideoRouterClient, videoRouterRefusalMessage, VideoRouterSubmitError } from '@/server/video-providers/videorouter/client';
import { stopFalBackedWalletPurchase } from '@/server/video-providers/videorouter/fal-backed-wallet-stop';
import { falBackedVideoRouterProfile } from '@/server/video-providers/videorouter/fal-backed-profiles';
import { minimaxH3OwnedReferences } from '@/server/video-providers/videorouter/minimax-h3-owned-references';
import { isH3SourceOperation } from '@/lib/h3-source-operations';
import { buildPersistedVideoJobResponse, type PersistedVideoJob } from './persisted-video-job';
import { persistDirectProviderAcceptance } from './direct-provider-acceptance';
import type { GenerateProviderSubmissionParams, GenerateProviderSubmissionResult } from './video-provider-submission';

type Query = <T>(sql: string, values?: unknown[]) => Promise<T[]>;
type FalSubmit = (onAccepted: (id: string) => Promise<void>) => Promise<GenerateProviderSubmissionResult>;
type Deps = { query?: Query; sign?: typeof createOwnedMediaReadUrl; client?: ReturnType<typeof createPinnedVideoRouterClient>;
  settle?: typeof withWalletFailureSettlement };

function deferred(jobId: string): GenerateProviderSubmissionResult {
  return { kind: 'error_response', status: 202, body: { ok: true, jobId, deferred: true, status: 'running',
    error: 'SUBMISSION_UNCONFIRMED', message: 'This generation is being checked. Do not submit it again.' } };
}

export async function tryFalBackedVideoRouter(params: GenerateProviderSubmissionParams, submitFal: FalSubmit, deps: Deps = {}):
Promise<GenerateProviderSubmissionResult | null> {
  const profile = falBackedVideoRouterProfile(params.engineId);
  if (!profile) return null;
  const queryFn = deps.query ?? query;
  const { jobId, userId } = params;
  // A retry can arrive on another deployment with different controls or destination settings.
  // Inspect the persisted owner before the in-memory request can select any paid transport.
  const [existing] = await queryFn<PersistedVideoJob>(`SELECT j.* FROM app_jobs j WHERE j.job_id=$1 AND j.user_id=$2
    AND (j.provider_job_id IS NOT NULL OR j.status IN ('completed','failed') OR
      j.settings_snapshot ?| ARRAY['klingV4WalletStop','videoRouterWalletStop'] OR EXISTS (SELECT 1 FROM provider_attempts a WHERE a.job_id=j.id AND a.attempt_index=1))`, [jobId, userId]);
  if (existing) {
    if (existing.provider_job_id || existing.status === 'completed' || existing.status === 'failed') {
      return { kind: 'accepted_response', body: buildPersistedVideoJobResponse(existing, params.localKey) };
    }
    return deferred(jobId);
  }
  if (params.paymentMode !== 'wallet' || !params.walletChargeReserved || params.providerKey !== 'fal') return null;

  async function claim(input: Omit<Parameters<typeof createProviderAttempt>[0], 'claimOnce' | 'publicJobId' | 'queryFn'>) {
    try { return await createProviderAttempt({ ...input, claimOnce: true, publicJobId: jobId, queryFn }); }
    catch (error) {
      if (error instanceof ProviderAttemptAlreadyClaimed) return null;
      throw error;
    }
  }
  async function sendFal(attemptId: number) {
    const result = await submitFal(async providerJobId => {
      try {
        await markProviderAttemptAccepted({ attemptId, providerJobId, queryFn });
        await syncProviderAttemptTerminalStatus({ publicJobId: jobId, provider: 'fal', providerJobId, queryFn });
      } catch { console.warn('[video-purchase] Fal acceptance persistence deferred', { jobId }); }
    });
    if (result.kind === 'error_response' && result.body.ok === false) {
      await markProviderAttemptFailed({ attemptId, errorClass: 'fal_submit_failed', fallbackEligible: false, queryFn })
        .catch(() => console.warn('[video-purchase] Fal refusal persistence deferred', { jobId }));
    }
    return result;
  }
  async function bindProvider(provider: 'fal' | 'videorouter') {
    // A provisional Fal job can be reclaimed by maintenance while a supplier is working.
    // Only the worker that claimed the next attempt can hand off the unacknowledged job.
    const rows = await queryFn(`UPDATE app_jobs SET provider=$3, status='running', provisional=FALSE, updated_at=NOW()
      WHERE job_id=$1 AND user_id=$2 AND provider_job_id IS NULL AND status IN ('pending','queued','running','processing','in_progress')
      RETURNING id`, [jobId, userId, provider]);
    return rows.length === 1;
  }
  const pricedRequest = params.pricing.meta?.request;
  const tokenBudget = pricedRequest && typeof pricedRequest === 'object' && 'referenceTokenBudget' in pricedRequest
    ? pricedRequest.referenceTokenBudget : undefined;
  const projection = profile.project(params.falPayload, typeof tokenBudget === 'number' ? tokenBudget : undefined);
  const matches = projection && params.mode === projection.mode && params.audioEnabled !== false && !params.negativePrompt &&
    params.cfgScale == null && params.prompt === params.falPayload.prompt && params.durationSec === projection.durationSec &&
    params.effectiveResolution?.trim().toLowerCase() === projection.resolution && (params.aspectRatio ?? null) === projection.aspectRatio &&
    (!params.imageUrl || (projection.mode === 'i2v' && params.imageUrl.trim() === projection.urls[0]));
  const verified = matches && projection.urls.every(url => Boolean(ownedMediaStorageKeyForUrl({ url, userId }))) &&
    (params.engineId === 'kling-v4' || !projection.urls.length || await minimaxH3OwnedReferences(userId, params.falPayload.inputs ?? [], queryFn));
  const verifiedFacts = verified ? {
    engineId: params.engineId, mode: projection.mode, durationSec: projection.durationSec, promptLength: projection.promptCharacters ?? projection.prompt.length,
    resolution: projection.resolution, aspectRatio: projection.aspectRatio, referenceImageCount: projection.referenceImageCount,
    ownedReferenceImages: true, hasSeed: false, unreviewedOptions: false, audioEnabled: true,
    ...(projection.promptExtend !== undefined ? { promptExpansionMode: projection.promptExtend ? 'balanced' : 'disabled', providerPromptExtend: projection.promptExtend } : {}),
    ...(params.engineId === 'minimax-h3-max' ? { promptExpansionMode: 'balanced', expansionSource: 'sandbase_default',
      referenceTokenBudget: projection.referenceTokenBudget } : {}),
    hasStartImage: projection.mode === 'i2v', hasEndImage: projection.mode === 'i2v' && projection.urls.length === 2,
    referenceVideoCount: 0, referenceAudioCount: 0,
  } : null;
  const operation = params.falPayload.operation;
  const providerModel = params.engineId === 'minimax-h3-max' && params.mode === 'v2v' && isH3SourceOperation(operation)
    ? 'minimax/h3-max/' + operation.slice(3) : (profile.falEndpoints as Readonly<Record<string, string>>)[params.mode];
  const plan = verified && profile.enabled() ? profile.plan(projection, customerPurchaseCeiling(params.pricing), Date.now()) : null;
  if (!projection || !plan || plan.order[0] === 'fal') {
    // Native-only requests and equally or more expensive broker offers use the original Fal request.
    const requestSnapshot = verifiedFacts && plan ? { ...verifiedFacts, purchaseRouting: purchaseRoutingSnapshot(plan, 'canary') } : verifiedFacts;
    const native = await claim({ attemptIndex: 1, provider: 'fal', providerModel, requestSnapshot });
    if (!native || !await bindProvider('fal')) return deferred(jobId);
    return sendFal(native.id);
  }
  const snapshot = purchaseRoutingSnapshot(plan, 'canary');
  async function stop(message: string, attemptId: number | null, errorCode: string, errorClass: 'refused' | 'invalid') {
    try {
      const stopped = await stopFalBackedWalletPurchase({ jobId, userId, message, attemptId, errorCode, errorClass }, deps.settle);
      if (!stopped) return deferred(jobId);
      return { kind: 'error_response' as const, status: errorClass === 'invalid' ? 400 : 503,
        body: { ok: false, jobId, status: 'failed', paymentStatus: 'refunded_wallet', error: 'GENERATION_UNAVAILABLE', message } };
    } catch {
      console.warn('[video-purchase] wallet settlement requires review', { jobId });
      return deferred(jobId);
    }
  }
  if (plan.order[0] !== 'videorouter') return stop(generationIssues.quotedPriceUnavailable.en, null, 'PURCHASE_CEILING', 'refused');
  const requestSnapshot = { ...verifiedFacts, estimatedProviderCostUsd: plan.candidates[0].costMicros! / 1e6, purchaseRouting: snapshot };
  const attempt = await claim({ attemptIndex: 1, provider: 'videorouter', providerModel: profile.providerModel, requestSnapshot });
  if (!attempt || !await bindProvider('videorouter')) return deferred(jobId);

  let task;
  try {
    const urls = await Promise.all(projection.urls.map(url => (deps.sign ?? createOwnedMediaReadUrl)({ url, userId, expiresInSeconds: 3600 })))
      .catch(() => { throw new VideoRouterSubmitError('invalid', 'REFERENCE_INVALID'); });
    const request = profile.request(projection, urls, requestSnapshot.estimatedProviderCostUsd);
    task = await (deps.client ?? createPinnedVideoRouterClient()).createVideo(request);
  } catch (err) {
    const failure = err instanceof VideoRouterSubmitError ? err : new VideoRouterSubmitError('uncertain', 'SUBMISSION_UNCONFIRMED');
    if (failure.outcome === 'uncertain') {
      const results = await Promise.allSettled([
        queryFn(`UPDATE app_jobs SET provider='videorouter',status='provider_polling_stalled',provisional=FALSE,
          message='This generation requires review before retrying.',updated_at=NOW()
          WHERE job_id=$1 AND provider_job_id IS NULL AND status IN ('pending','queued','running','processing','in_progress')`, [jobId]),
        markProviderAttemptFailed({ attemptId: attempt.id, status: 'polling_stalled', errorCode: failure.code,
          errorClass: failure.outcome, fallbackEligible: false, queryFn }),
      ]);
      if (results.some(r => r.status === 'rejected')) console.warn('[video-purchase] reconciliation write deferred', { jobId });
      return deferred(jobId);
    }
    if (nextPurchaseProvider(plan.order, 'videorouter', failure.outcome) !== 'fal') {
      return stop(videoRouterRefusalMessage(failure), attempt.id, failure.code, failure.outcome);
    }
    await markProviderAttemptFailed({ attemptId: attempt.id, errorCode: failure.code, errorClass: failure.outcome, fallbackEligible: true, queryFn });
    const fallback = await claim({ attemptIndex: 2, provider: 'fal', providerModel,
      status: 'fallback_started', requestSnapshot: { fallbackFrom: 'videorouter', fallbackReason: failure.code } });
    if (!fallback) return deferred(jobId);
    await linkProviderFallbackAttempt({ fromAttemptId: attempt.id, toAttemptId: fallback.id, queryFn });
    if (!await bindProvider('fal')) return deferred(jobId);
    return sendFal(fallback.id);
  }
  return { kind: 'accepted_response', body: await persistDirectProviderAcceptance({ jobId, provider: 'videorouter',
    providerJobId: task.providerJobId, attemptId: attempt.id, responseSnapshot: task.raw, status: 'queued', progress: 10,
    localKey: params.localKey, queryFn, acceptedBody: { ok: true, jobId, status: 'queued', providerJobId: task.providerJobId },
    logAccepted: () => params.logMetricFn('accepted', { jobId, meta: { provider: 'videorouter' } }),
  }) };
}
