import { MAGI_2_ID } from '@/lib/magi-2';
import { isSeedance25EngineId, isSeedance26EngineId, seedance26UsesSourceFraming } from '@/lib/seedance-model-variants';
import { getHappyWanInputVideoDurationSec, isHappyWanEngineId, isHappyWanSourceDuration } from '@/lib/happywan';
import { isKlingV4FalQueueEngineId } from '@/lib/kling-v4-family';
import { isFluxLtxSourceOperation, validateFluxLtxSource } from '@/lib/flux-ltx-operations';
import { resolveOwnedFluxDraftSource } from '@/server/flux-draft-cache-store';
import { fluxDraftQuoteBinding } from '@/server/flux-draft-cache';
import { isH3SourceOperation, validateH3Source } from '@/lib/h3-source-operations';
import { generationIssues } from '@/lib/generation-issue-guidance';
import { hasOnlyH3MaxStartOrEndFrames } from '@/lib/h3-reference-controls';
import { resolveOwnedLumaGenerationSource, lumaLineageQuoteBinding } from '@/server/agent-api/generation-luma-lineage';
import { buildLumaAgentsVideoPayload } from '@/server/video-providers/luma-agents/payload';
import { validateExtraInputValues } from '@/app/api/generate/_lib/extra-input-values';
import { normalizeVideoOperation, resolveVideoOperationEngine, validateKlingEditSource } from '@/lib/video-operation';
import { isLumaSourceVideoMode, validateLumaSourceVideoTiming, lumaModifyTariffDurationSec } from '@/lib/luma-source-video';
import { bytePlusInputVideoDurationSec, isBytePlusInputVideoPricingModel } from '@/server/byteplus-accounting';
import { calculateMinimaxH3MaxReferenceTokenBudget } from '@/lib/minimax-h3-max-pricing';
import { getWan3InputVideoDurationSec } from '@/lib/wan3-pricing';
import { getGenerationModelIdentity, isArchivedGenerationModel } from '@/lib/model-generation-policy';
import { isKlingV4ReleaseBlocked } from '@/server/video-generation/kling-v4-release-policy';
import {
  BytePlusModelArkError,
  assertBytePlusSeedanceSubmissionEnabled,
  getBytePlusArkConfig,
  isBytePlusModelArkEnabled,
  resolveBytePlusSeedanceModelId,
} from '@/server/video-providers/byteplus-modelark';
import { validateNormalizedGenerationAttachments } from '@/app/api/generate/_lib/normalized-generation-attachment-validation';
import {
  computeConfiguredPreflight,
  type ComputeConfiguredPreflightOptions,
  type TrustedPreflightMediaPricingFacts,
} from '@/server/engines';
import {
  getReadOnlyConfiguredEngine,
  getReadOnlyConfiguredEngineIncludingRuntimePrivate,
} from '@/server/agent-api/read-only-engine-catalog';
import type { EngineCaps, PreflightRequest, PreflightResponse } from '@/types/engines';
import { parsePreflightRequestPayload, type AppPreflightRequest } from './preflight-request';
import type { LaunchCanaryRequestContext } from '@/server/model-launch-canary-request';
import { resolveAgentGenerationModeExecutability } from '@/server/agent-runtime/model-executability';
import { validateRuntimeRequestSettings } from '@/app/api/generate/_lib/runtime-schema-options';
import { resolveRuntimeResolutionPolicy } from '@/server/video-generation/runtime-resolution';
import type { PreparedSeedanceWorkflow } from '@/server/seedance-workflow-request';
import { resolveSeedance25ModeAvailability } from '@/server/engine-mode-availability';
import { normalizeBytePlusOptions } from '@/app/api/generate/_lib/request-options-byteplus';
import { resolveSeedance25ModelArkEditSource } from '@/server/seedance-edit-source';
import { normalizeSeedancePricingContext, seedanceSourcePricingAspectRatio, seedanceAutomaticDurationBounds,
  isSeedanceAdaptiveAspect } from '@/lib/seedance-option-pricing';

type MediaConstraintDependencies = Parameters<
  typeof validateNormalizedGenerationAttachments
>[0]['mediaConstraintDeps'];

export type MediaAwarePreflightDependencies = {
  lineageExecutor?: import('@/lib/db').QueryExecutor;
  getConfiguredEngineFn?: typeof getReadOnlyConfiguredEngine;
  getConfiguredEngineIncludingHiddenFn?: typeof getReadOnlyConfiguredEngineIncludingRuntimePrivate;
  computeConfiguredPreflightFn?: (
    request: PreflightRequest,
    options?: ComputeConfiguredPreflightOptions,
  ) => Promise<PreflightResponse>;
  processAttachmentsFn?: typeof validateNormalizedGenerationAttachments;
  mediaConstraintDeps?: MediaConstraintDependencies;
};

function mediaPricingFailure(
  code: string,
  message: string,
  details: Pick<NonNullable<PreflightResponse['error']>, 'field' | 'durationSec' | 'maxDurationSec'> = {},
): PreflightResponse {
  return {
    ok: false,
    messages: [message],
    error: { code, message, ...details },
  };
}

function hasClientDeclaredMediaPricingFacts(request: PreflightRequest): boolean {
  const extra = request.extraInputValues;
  return Boolean(
    extra
    && typeof extra === 'object'
    && !Array.isArray(extra)
    && (
      Object.prototype.hasOwnProperty.call(extra, 'referenceImageCount')
      || Object.prototype.hasOwnProperty.call(extra, 'inputAudioDurationSec')
      || Object.prototype.hasOwnProperty.call(extra, 'inputVideoDurationSec')
      || Object.prototype.hasOwnProperty.call(extra, 'inheritedDurationSec')
      || Object.prototype.hasOwnProperty.call(extra, 'verifiedReferenceTokenCount')
      || Object.prototype.hasOwnProperty.call(extra, 'referenceTokenBudget')
      || Object.prototype.hasOwnProperty.call(extra, 'seedanceSourceAspectRatio')
    )
  );
}

function requiresReferenceImageCount(engine: EngineCaps, request: PreflightRequest): boolean {
  return engine.pricingDetails?.referenceImages?.modes.includes(request.mode) === true;
}

function requiresInputAudioDuration(engine: EngineCaps, request: PreflightRequest): boolean {
  return engine.pricingDetails?.byMode?.[request.mode]?.durationBasis === 'input_audio';
}

function requiresTrustedOwnedMedia(engine: EngineCaps, request: PreflightRequest): boolean {
  return engine.inputSchema?.constraints?.ownedAssetModes?.includes(request.mode) === true;
}

function hasValidPersistedReferenceRoles(engine: EngineCaps, request: PreflightRequest): boolean {
  if (!request.inputs?.length) return true;
  const activeMediaFields = new Map(
    [
      ...(engine.inputSchema?.required ?? []),
      ...(engine.inputSchema?.optional ?? []),
    ]
      .filter((field) =>
        (field.type === 'image' || field.type === 'video' || field.type === 'audio')
        && (!field.modes?.length || field.modes.includes(request.mode))
      )
      .map((field) => [field.id, field.type]),
  );
  return request.inputs.every((reference) => activeMediaFields.get(reference.slotId) === reference.kind);
}

type MediaAwarePreflightInput = {
    request: AppPreflightRequest;
    trustedSeedanceWorkflow?: PreparedSeedanceWorkflow;
    userId?: string | null;
    resolveUserId?: () => Promise<string | null>;
    launchCanaryContext?: LaunchCanaryRequestContext | null;
};

export async function resolveMediaAwarePreflight(
  input: MediaAwarePreflightInput,
  dependencies: MediaAwarePreflightDependencies = {},
): Promise<PreflightResponse> {
  const parsedRequest = parsePreflightRequestPayload(input.request);
  if (!parsedRequest.ok) return parsedRequest.response;
  const request = parsedRequest.request;
  if (isKlingV4ReleaseBlocked(request.engine)) {
    return mediaPricingFailure('ENGINE_UNAVAILABLE', 'This model is not available for generation.');
  }
  return resolveAdmittedMediaAwarePreflight({...input,request},dependencies);
}

/** Internal read-only continuation after HTTP admission. It never opens the public release gate. */
export async function resolveAdmittedMediaAwarePreflight(
  input: MediaAwarePreflightInput,
  dependencies: MediaAwarePreflightDependencies = {},
): Promise<PreflightResponse> {
  const parsedRequest = parsePreflightRequestPayload(input.request);
  if (!parsedRequest.ok) return parsedRequest.response;
  const sourceDurationRequested = parsedRequest.request.engine === 'kling-v4'
    && parsedRequest.request.mode === 'v2v' && parsedRequest.request.durationSec === undefined;
  // Admission placeholder only. Owned source facts must replace it before any quotation.
  const request: PreflightRequest = {...parsedRequest.request,durationSec:parsedRequest.request.durationSec ?? 3};
  if (request.seedanceWorkflow && !input.trustedSeedanceWorkflow) {
    return mediaPricingFailure('SEEDANCE_DRAFT_UNAVAILABLE', 'An owned Draft workflow is required.');
  }
  if (isArchivedGenerationModel(request.engine)) {
    return { ok: false, messages: ['This model is no longer available. Choose another model.'], error: { code: 'ENGINE_RETIRED', message: 'This model is no longer available.' } };
  }
  if (getGenerationModelIdentity(request.engine)?.id === 'seedance-1-5-pro') {
    if (!isBytePlusModelArkEnabled()) {
      return mediaPricingFailure('ENGINE_UNAVAILABLE', 'This model is temporarily unavailable.');
    }
    try {
      assertBytePlusSeedanceSubmissionEnabled('seedance-1-5-pro');
      resolveBytePlusSeedanceModelId('seedance-1-5-pro', getBytePlusArkConfig());
    } catch (error) {
      if (error instanceof BytePlusModelArkError) {
        return mediaPricingFailure('ENGINE_UNAVAILABLE', 'This model is temporarily unavailable.');
      }
      throw error;
    }
  }
  const getConfiguredEngineFn = dependencies.getConfiguredEngineFn ?? getReadOnlyConfiguredEngine;
  const getConfiguredEngineIncludingHiddenFn =
    dependencies.getConfiguredEngineIncludingHiddenFn ?? getReadOnlyConfiguredEngineIncludingRuntimePrivate;
  const computeConfiguredPreflightFn =
    dependencies.computeConfiguredPreflightFn ?? computeConfiguredPreflight;
  const publicEngine = await getConfiguredEngineFn(request.engine);
  const canAccessPrivate = input.launchCanaryContext?.access.allowedModelIds.has(request.engine) === true;
  const privateEngine = !publicEngine && canAccessPrivate
    ? await getConfiguredEngineIncludingHiddenFn(request.engine)
    : undefined;
  let engine = publicEngine ?? privateEngine;
  if (!engine) return computeConfiguredPreflightFn(request, { bootstrap: false });
  if (engine.id === MAGI_2_ID && engine.availability === 'paused') {
    return mediaPricingFailure('ENGINE_UNAVAILABLE', 'MAGI-2 is temporarily unavailable.');
  }
  try {
    request.operation = normalizeVideoOperation(engine.id, request.mode, request.operation);
    engine = resolveVideoOperationEngine(engine, request.mode, request.operation);
  }
  catch {
    const missingH3Action = engine.id === 'minimax-h3-max' && request.mode === 'v2v' && !request.operation;
    return mediaPricingFailure('OPERATION_INVALID', missingH3Action
      ? 'Choose Replace characters or Change lighting for this video. If that choice is missing, save your prompt and reload this page.'
      : 'The selected video operation is unavailable. Choose an operation supported by this model.');
  }
  if(request.operation==='flux-draft-enhance') {
    try { const userId=input.userId??await input.resolveUserId?.();
      if(!userId||(request.inputs?.length??0)>0) return mediaPricingFailure('REFERENCE_INVALID','Select one owned Draft generation.');
      const source=await resolveOwnedFluxDraftSource({userId,sourceJobId:request.sourceJobId??String(request.extraInputValues?.source_job_id??''),sourceOutputId:request.sourceOutputId,executor:dependencies.lineageExecutor});
      const result=await computeConfiguredPreflightFn({...request,durationSec:source.durationSec,resolution:'1080p'},{resolvedEngine:engine,bootstrap:false});
      return {...result,...(result.pricing?{pricing:{...result.pricing,...fluxDraftQuoteBinding(source)}}:{})};
    } catch {return mediaPricingFailure('REFERENCE_INVALID','The paired Draft cache is unavailable.');}
  }
  if (engine.id === 'luma-ray-3-2' && request.mode === 'extend') {
    try {
      const validation = validateExtraInputValues({ engine, mode: request.mode, rawExtraInputValues: request.extraInputValues ?? null });
      if (!validation.ok) return mediaPricingFailure(validation.body.error, validation.body.message);
      const userId = input.userId ?? await input.resolveUserId?.();
      if (!userId) return mediaPricingFailure('AUTH_REQUIRED', 'Sign in to select your source generation.');
      const source = await resolveOwnedLumaGenerationSource({ actor: { userId },
        sourceJobId: request.sourceJobId ?? String(validation.values.source_job_id ?? ''), expectedOutputId: request.sourceOutputId, executor: dependencies.lineageExecutor });
      buildLumaAgentsVideoPayload({ engineId: engine.id, mode: 'extend', prompt: 'Preflight validation', durationSec: request.durationSec,
        durationOption: request.durationOption, resolution: request.resolution, loop: request.loop,
        referenceImageUrls: request.inputs?.length ? ['unexpected-reference'] : [], extraInputValues: validation.values,
        trustedGenerationSource: source, extendDirection: validation.values.extend_direction as 'forward' | 'backward' | undefined });
      const result = await computeConfiguredPreflightFn(request, { resolvedEngine: engine, bootstrap: false });
      return { ...result, ...(result.pricing ? { pricing: { ...result.pricing, ...lumaLineageQuoteBinding(source, validation.values.extend_direction) } } : {}) };
    } catch { return mediaPricingFailure('REFERENCE_INVALID', 'The source generation or extension settings are not available.'); }
  }
  const finalFacts = input.trustedSeedanceWorkflow?.finalFacts;
  if (finalFacts) {
    return computeConfiguredPreflightFn({ ...request, mode: finalFacts.mode, durationSec: finalFacts.durationSec,
      ...(finalFacts.durationOption != null ? { durationOption: finalFacts.durationOption } : {}),
      aspectRatio: finalFacts.aspectRatio as PreflightRequest['aspectRatio'], hasVideoInput: finalFacts.hasVideoInput,
      inputs: [] }, { resolvedEngine: engine, bootstrap: false, seedanceWorkflowStep: 'final',
      trustedMediaPricingFacts: { inputVideoDurationSec: finalFacts.inputVideoDurationSec,
        seedanceEditSource: finalFacts.seedanceEditSource, seedanceSourceAspectRatio: finalFacts.seedanceSourceAspectRatio } });
  }
  if (isSeedance25EngineId(engine.id) && request.mode === 'v2v') {
    if (!input.trustedSeedanceWorkflow && resolveSeedance25ModeAvailability(engine, request.mode)?.available === false) {
      return mediaPricingFailure('ENGINE_MODE_UNAVAILABLE', 'Video editing is temporarily unavailable for this model.');
    }
    const options = normalizeBytePlusOptions({ engineId: engine.id, mode: request.mode,
      durationSec: request.durationSec, durationOption: request.durationOption,
      workflowStep: input.trustedSeedanceWorkflow?.workflow.step,
      requestedResolution: request.resolution ?? '480p', aspectRatio: request.aspectRatio ?? null });
    if (!options.ok) return mediaPricingFailure(String(options.body.error), String(options.body.message));
  }
  if (
    privateEngine
    && !resolveAgentGenerationModeExecutability(
      engine,
      request.mode,
      input.launchCanaryContext!.generationEnvironment,
    ).executable
  ) {
    return computeConfiguredPreflightFn(request, { bootstrap: false });
  }
  if (privateEngine || resolveRuntimeResolutionPolicy(engine, request.mode).usesSchemaDefaults) {
    const settingsValidation = validateRuntimeRequestSettings({
      engine,
      mode: request.mode,
      durationSec: request.durationSec,
      resolution: request.resolution,
      aspectRatio: request.aspectRatio,
      fps: request.fps,
    });
    if (!settingsValidation.ok) {
      return mediaPricingFailure(
        settingsValidation.error.code,
        settingsValidation.error.message,
      );
    }
  }

  if (hasClientDeclaredMediaPricingFacts(request)) {
    return mediaPricingFailure(
      'PRICING_MEDIA_FACTS_UNTRUSTED',
      'Client-declared media pricing facts are not accepted.',
    );
  }

  if (!hasValidPersistedReferenceRoles(engine, request)) {
    return mediaPricingFailure(
      'PREFLIGHT_REQUEST_INVALID',
      'Invalid preflight request.',
    );
  }

  if (isSeedance26EngineId(engine.id) && request.mode === 'ref2v' && !request.inputs?.length) {
    return mediaPricingFailure('REFERENCE_REQUIRED', 'Add a reference image, video or audio clip to calculate the price.');
  }

  if (hasOnlyH3MaxStartOrEndFrames(engine.id, request.mode,
    (fieldId) => request.inputs?.some((input) => input.slotId === fieldId) === true)) {
    const guidance = generationIssues.h3MaxFrameOnly;
    return mediaPricingFailure(guidance.code, guidance.en, { field: 'references' });
  }

  const needsLumaSourceTiming = isLumaSourceVideoMode(engine.id, request.mode);
  const isHappyWan = isHappyWanEngineId(engine.id);
  if (isHappyWan) {
    request.hasVideoInput = false;
    request.audio ??= true;
  }
  const needsReferenceTokenBudget = engine.id === 'minimax-h3-max' && request.mode === 'ref2v';
  const needsWanVideoDuration = (engine.id === 'wan-3' || engine.id === 'wan-3-prime')
    && (request.mode === 'v2v' || request.mode === 'extend' || request.inputs?.some((reference) => reference.kind === 'video') === true);
  const needsReferenceImageCount = requiresReferenceImageCount(engine, request);
  const needsInputAudioDuration = requiresInputAudioDuration(engine, request);
  const needsTrustedOwnedMedia = requiresTrustedOwnedMedia(engine, request) && Boolean(request.inputs?.length || request.mode !== 't2v');
  const usesSeedanceVideoPricing = isBytePlusInputVideoPricingModel(engine.id);
  const needsSeedanceReferenceDuration = usesSeedanceVideoPricing
    && ['ref2v', 'v2v', 'extend'].includes(request.mode)
    && request.inputs?.some((reference) => reference.kind === 'video') === true;
  if (usesSeedanceVideoPricing) {
    // Match generation's explicit tariff class. Video references still require verified input duration below.
    request.hasVideoInput = request.mode === 'v2v' || request.mode === 'extend' || needsSeedanceReferenceDuration;
  }
  const needsSeedanceSourceAspect = seedance26UsesSourceFraming(engine.id, request.mode) || Boolean(seedanceAutomaticDurationBounds(engine.id)
    && (isSeedanceAdaptiveAspect(request.aspectRatio) || (isSeedance25EngineId(engine.id) && ['i2v', 'extend'].includes(request.mode)))
    && ['i2v', 'v2v', 'extend'].includes(request.mode));
  if (!needsLumaSourceTiming && !needsReferenceTokenBudget && !needsReferenceImageCount && !needsInputAudioDuration && !needsTrustedOwnedMedia && !needsWanVideoDuration && !needsSeedanceReferenceDuration && !needsSeedanceSourceAspect) {
  const priced = normalizeSeedancePricingContext({ ...request, engine, resolution: request.resolution ?? '480p' });
    return computeConfiguredPreflightFn({ ...request, durationSec: priced.durationSec }, {
      seedanceWorkflowStep: input.trustedSeedanceWorkflow?.workflow.step,
      resolvedEngine: engine,
      bootstrap: false,
    });
  }
  const userId = input.userId === undefined
    ? await input.resolveUserId?.() ?? null
    : input.userId;
  if (!userId) {
    return mediaPricingFailure(
      'PRICING_MEDIA_FACTS_UNVERIFIED',
      'Sign in so media pricing facts can be verified.',
    );
  }

  const processAttachmentsFn =
    dependencies.processAttachmentsFn ?? validateNormalizedGenerationAttachments;
  const processed = await processAttachmentsFn({
    attachments: (request.inputs ?? []).map((reference) => ({
      name: 'persisted-reference',
      type: 'application/octet-stream',
      size: 0,
      ...reference,
    })),
    userId,
    engineId: engine.id,
    mode: request.mode,
    inputSchema: engine.inputSchema,
    mediaConstraintDeps: dependencies.mediaConstraintDeps,
    elements: request.elements,
  });
  if (!processed.ok) {
    const body = processed.body;
    const code = typeof body.error === 'string' ? body.error : 'PRICING_MEDIA_FACTS_UNVERIFIED';
    const message = typeof body.message === 'string'
      ? body.message
      : 'Required media pricing facts could not be verified.';
    return mediaPricingFailure(code, message, {
      field: body.field,
      ...(body.retryable === true ? {retryable:true} : {}),
      ...(typeof body.durationSec === 'number' ? { durationSec: body.durationSec } : {}),
      ...(typeof body.maxDurationSec === 'number' ? { maxDurationSec: body.maxDurationSec } : {}),
    });
  }

  const lumaTimingError = validateLumaSourceVideoTiming({ engineId: engine.id, mode: request.mode,
    sourceDurationSec: processed.trustedDurationSecByField.video_url?.length === 1
      ? processed.trustedDurationSecByField.video_url[0] : undefined, durationSec: request.durationSec });
  if (lumaTimingError) return mediaPricingFailure('SOURCE_VIDEO_DURATION_UNSUPPORTED', lumaTimingError);

  let referenceTokenBudget: number | undefined;
  let inputVideoDurationSec: number | undefined;
  let seedanceEditSource;
  let seedanceSourceAspectRatio;
  try {
    seedanceEditSource = resolveSeedance25ModelArkEditSource(engine.id, request.mode, processed.trustedMediaReferences ?? [],
      input.trustedSeedanceWorkflow ? 'modelark' : undefined);
    const primaryImageUrls = new Set((request.inputs ?? []).filter(reference => reference.slotId === 'image_url').map(reference => reference.url));
    const sources = request.mode === 'i2v' ? (processed.trustedMediaReferences ?? []).filter(reference => primaryImageUrls.has(reference.url))
      : processed.trustedMediaReferences ?? [];
    seedanceSourceAspectRatio = seedanceSourcePricingAspectRatio({ engine, mode: request.mode, aspectRatio: request.aspectRatio }, sources);
  } catch (error) {
    return mediaPricingFailure('SEEDANCE_EDIT_SOURCE_UNSUPPORTED', error instanceof Error ? error.message : 'Verified Edit source facts are required.');
  }
  if (needsWanVideoDuration || needsSeedanceReferenceDuration) {
    try {
      inputVideoDurationSec = needsSeedanceReferenceDuration
        ? bytePlusInputVideoDurationSec(engine.id, processed.trustedMediaReferences ?? [])
        : getWan3InputVideoDurationSec(processed.trustedMediaReferences ?? []);
      if (inputVideoDurationSec <= 0) throw new Error('Missing owned video metadata.');
    } catch {
      return mediaPricingFailure('PRICING_MEDIA_FACTS_UNVERIFIED', 'Verified video duration is required to calculate this price.');
    }
  }
  if (needsReferenceTokenBudget) {
    if (!processed.trustedMediaReferences?.length) return mediaPricingFailure('PRICING_MEDIA_FACTS_UNVERIFIED', 'Add owned references to calculate this price.');
    try {
      referenceTokenBudget = calculateMinimaxH3MaxReferenceTokenBudget({ resolution: request.resolution ?? '768P', durationSec: request.durationSec, references: processed.trustedMediaReferences });
    } catch {
      return mediaPricingFailure('PRICING_MEDIA_FACTS_UNVERIFIED', 'Reference metadata is required to calculate this price.');
    }
  }
  let inheritedDurationSec: number | undefined;
  if (isHappyWan) {
    try { inputVideoDurationSec = getHappyWanInputVideoDurationSec(processed.trustedMediaReferences ?? []); }
    catch { return mediaPricingFailure('PRICING_MEDIA_FACTS_UNVERIFIED', 'Verified video duration is required to calculate this price.'); }
    if (request.mode === 'v2v') {
      const sourceSeconds = processed.trustedDurationSecByField.video_url?.[0];
      if (!isHappyWanSourceDuration(sourceSeconds)) {
        return mediaPricingFailure('PRICING_MEDIA_FACTS_UNVERIFIED', 'HappyWan editing requires a verified source video.');
      }
      inheritedDurationSec = sourceSeconds;
    }
  }
  if (isKlingV4FalQueueEngineId(engine.id)) {
    inputVideoDurationSec = (processed.trustedMediaReferences ?? []).filter(ref => ref.kind === 'video')
      .reduce((sum,ref) => sum + (ref.durationSec ?? NaN), 0);
    if (sourceDurationRequested) {
      const sources = (processed.trustedMediaReferences ?? []).filter(ref => ref.kind === 'video' && ref.fieldId === 'video_url');
      const seconds = sources[0]?.durationSec;
      if (sources.length !== 1 || typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 3 || seconds > 30.05) {
        return mediaPricingFailure('PRICING_MEDIA_FACTS_UNVERIFIED','One exact owned source duration is required for Kling 4 Modify.');
      }
      inheritedDurationSec = seconds;
    }
  }
  const trustedMediaPricingFacts: TrustedPreflightMediaPricingFacts = {
    ...(seedanceSourceAspectRatio ? { seedanceSourceAspectRatio } : {}),
    ...(seedanceEditSource ? { seedanceEditSource } : {}),
    ...(inputVideoDurationSec !== undefined ? { inputVideoDurationSec } : {}),
    ...(inheritedDurationSec !== undefined ? { inheritedDurationSec } : {}),
    ...(referenceTokenBudget !== undefined ? { referenceTokenBudget } : {}),
    ...(needsReferenceImageCount
      ? { referenceImageCount: processed.references.normalizedReferenceImages.length }
      : {}),
    ...(needsInputAudioDuration
      && typeof processed.trustedDurationSecByField.audio_url?.[0] === 'number'
      ? { inputAudioDurationSec: processed.trustedDurationSecByField.audio_url[0] }
      : {}),
  };
  if (
    needsInputAudioDuration
    && typeof trustedMediaPricingFacts.inputAudioDurationSec !== 'number'
  ) {
    return mediaPricingFailure(
      'PRICING_MEDIA_FACTS_UNVERIFIED',
      'Trusted input-audio duration is required to compute this price.',
    );
  }

  const operationSeconds = (request.operation === 'kling-edit' || isH3SourceOperation(request.operation) || isFluxLtxSourceOperation(request.operation)) ? processed.trustedDurationSecByField.video_url?.[0] : undefined;
  if (isFluxLtxSourceOperation(request.operation)) {
    const sourceError = validateFluxLtxSource(request.operation, (processed.trustedMediaReferences ?? []).find(reference => reference.kind === 'video' && reference.fieldId === 'video_url'));
    if (sourceError) return mediaPricingFailure('PRICING_MEDIA_FACTS_UNVERIFIED', sourceError);
  }
  if (isH3SourceOperation(request.operation)) {
    const sourceError = validateH3Source(request.operation,(processed.trustedMediaReferences ?? []).find(reference=>reference.kind==='video'&&reference.fieldId==='video_url'));
    if (sourceError) return mediaPricingFailure('PRICING_MEDIA_FACTS_UNVERIFIED',sourceError);
  }
  const operationSourceError = request.operation === 'kling-edit' ? validateKlingEditSource((processed.trustedMediaReferences ?? []).find(reference => reference.kind === 'video' && reference.fieldId === 'video_url')) : undefined;
  if (operationSourceError) return mediaPricingFailure('PRICING_MEDIA_FACTS_UNVERIFIED', operationSourceError);
  if (request.operation === 'kling-edit' && (typeof operationSeconds !== 'number' || !Number.isFinite(operationSeconds) || operationSeconds < 3 || operationSeconds > 15)) {
    return mediaPricingFailure('PRICING_MEDIA_FACTS_UNVERIFIED', 'Kling Edit requires a verified 3–15 second source.');
  }
  const priced = normalizeSeedancePricingContext({ ...request, engine, resolution: request.resolution ?? '480p', seedanceEditSource, seedanceSourceAspectRatio });
  return computeConfiguredPreflightFn({ ...request, durationSec: inheritedDurationSec ?? operationSeconds ?? (needsLumaSourceTiming && request.mode === 'v2v'
    ? lumaModifyTariffDurationSec(processed.trustedDurationSecByField.video_url![0]!) : priced.durationSec),
    ...(isHappyWan || isKlingV4FalQueueEngineId(engine.id) ? { hasVideoInput: Number(inputVideoDurationSec) > 0 } : {}),
    ...(seedanceEditSource ? { durationSec: seedanceEditSource.billedDurationSec, aspectRatio: seedanceEditSource.pricingAspectRatio } : {}),
  }, {
    seedanceWorkflowStep: input.trustedSeedanceWorkflow?.workflow.step,
    resolvedEngine: engine,
    trustedMediaPricingFacts,
    bootstrap: false,
  });
}
