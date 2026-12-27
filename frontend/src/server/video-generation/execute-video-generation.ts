import { formatAspectRatioLabel } from '@/server/fal-webhook-media';
import { isKlingV4FalQueueEngineId } from '@/lib/kling-v4-family';
import { bindGenerationLineageQuote, prepareGenerationLineage } from './prepare-generation-lineage';
import { isHappyWanEngineId } from '@/lib/happywan';
import { normalizeVideoOperation } from '@/lib/video-operation';
import { isBytePlusInputVideoPricingModel } from '@/server/byteplus-accounting';
import { resolveSeedance25ModelArkEditSource } from '@/server/seedance-edit-source';
import { calculateMinimaxH3MaxReferenceTokenBudget } from '@/lib/minimax-h3-max-pricing';
import { getGenerationInputVideoDurationSec } from './input-video-duration';
import type { NextRequest } from 'next/server';
import { processAndValidateGenerationAttachments } from '@/app/api/generate/_lib/generation-attachment-processing';
import { buildFalRequestParts } from '@/app/api/generate/_lib/fal-request';
import { buildGenerationSettingsSnapshot } from '@/app/api/generate/_lib/settings-snapshot';
import {
  resolveGenerateBillingPreflight,
} from '@/app/api/generate/_lib/billing-preflight';
import { buildGenerateValidationPayload } from '@/app/api/generate/_lib/validation-payload';
import { validateGenerationImageDimensions } from '@/app/api/generate/_lib/generation-image-dimensions';
import { resolveGenerateSourceVideoContext } from '@/app/api/generate/_lib/source-video-context';
import type { GenerateRouteContext } from '@/app/api/generate/_lib/route-context';
import type { GenerateRequestOptions } from '@/app/api/generate/_lib/request-options';
import type {
  GenerateRouteMetricOptions,
  GenerateRouteMetricState,
  GenerateRouteMetricStatus,
} from '@/app/api/generate/_lib/metric-logger';
import { executePreparedVideoGeneration } from './execute-prepared-video-generation';
import type { VideoGenerationReservationOptions, VideoGenerationAdapters, VideoGenerationResponse } from './video-generation-contracts';
import {
  buildTrustedIncludedTrialVideoBilling,
  buildTrustedQuotedVideoBilling,
} from './trusted-video-billing';
import { resolveGoogleOmniInheritedDurationSec } from '@/server/video-providers/google-vertex-omni/pricing-context';
import type { PreparedSeedanceWorkflow } from '@/server/seedance-workflow-request';
import { captureSeedanceWorkflowMediaFacts, restoreSeedanceFinalAttachments, resolveSeedanceWorkflowSourceFacts, type SeedanceWorkflowMode } from '@/server/seedance-workflow-facts';

export type { VideoGenerationAdapters, VideoGenerationResponse } from './video-generation-contracts';
export { executeVideoGenerationLifecycle } from './video-generation-lifecycle';

export type ExecuteVideoGenerationOptions = {
  seedanceWorkflow?: PreparedSeedanceWorkflow;
  klingFinal?: import('@/server/kling-v45/source').KlingFinalReservation;
  req: NextRequest;
  body: Record<string, unknown>;
  routeContext: GenerateRouteContext;
  requestOptions: GenerateRequestOptions;
  userId: string;
  localKey: string | null;
  requestStartedAt: number;
  metricState: GenerateRouteMetricState;
  logMetric: (status: GenerateRouteMetricStatus, options?: GenerateRouteMetricOptions) => void;
  adapters: VideoGenerationAdapters;
} & VideoGenerationReservationOptions;

export async function executeVideoGeneration(params: ExecuteVideoGenerationOptions): Promise<VideoGenerationResponse> {
  const {
    req,
    body,
    routeContext,
    requestOptions,
    userId,
    localKey,
    requestStartedAt,
    metricState,
    logMetric,
    walletReservation,
    preReservedInitialState,
    trustedQuotedBilling,
    trustedIncludedTrialBilling,
  } = params;
  const funding = 'funding' in params ? params.funding : undefined;
  const trustedResolvedReferences = 'trustedResolvedReferences' in params
    ? params.trustedResolvedReferences
    : undefined;
  const { engine, isBytePlusV1a, jobId, mode, payment } = routeContext;

  const {
    prompt,
    multiPrompt,
    audioEnabled,
    isLumaRay2,
    supportsDuration,
    supportsResolution,
    supportsFps,
    supportsAspectRatio,
    rawDurationOption,
    rawDurationLabel,
    durationLabel,
    durationSec,
    lumaDurationInfo,
    shotType,
    seed,
    cameraFixed,
    safetyChecker,
    voiceIds,
    voiceControl,
    elements,
    endImageUrl,
    rawAudioUrl,
    iterationCount,
    numFrames,
    loop,
    soraRequest,
  } = requestOptions;
  let { aspectRatio } = requestOptions;
  const { pricingResolution, effectiveResolution } = requestOptions;

  const lineage = await prepareGenerationLineage(params);
  if ('response' in lineage) return lineage.response;
  const {fluxDraftSource,lumaGenerationSource,validatedExtraInputValues}=lineage;

  const finalFacts = params.seedanceWorkflow?.finalFacts;
  const attachmentParams = {
    rawInputs: body.inputs,
    userId,
    engineId: engine.id,
    mode,
    inputSchema: engine.inputSchema,
    soraImageUrl: soraRequest?.mode === 'i2v' ? soraRequest.image_url : undefined,
    imageUrl: body.imageUrl,
    image_url: body.image_url,
    referenceImages: body.referenceImages,
    reference_images: body.reference_images,
    rawAudioUrl,
    endImageUrl,
    isBytePlusV1a,
    trustedResolvedReferences,
    elements: elements ?? undefined,
  };
  const attachmentProcessing = finalFacts ? restoreSeedanceFinalAttachments(finalFacts, attachmentParams)
    : await processAndValidateGenerationAttachments(attachmentParams);
  if (!attachmentProcessing.ok) {
    if (attachmentProcessing.metric) logMetric('rejected', attachmentProcessing.metric);
    return {
      ...(attachmentProcessing.status === 422 && walletReservation === 'reserve' &&
        (payment.mode ?? 'wallet') === 'wallet' && !params.klingFinal && !params.seedanceWorkflow
        ? { rejectedBeforeWalletReservation: true as const } : {}),
      body: attachmentProcessing.body,
      status: attachmentProcessing.status,
    };
  }
  const {
    attachments: processedAttachments,
    trustedDurationSecByField,
    references: {
      maxUploadedBytes,
      lastFrameUrl,
      normalizedReferenceImages,
      videoUrls,
      audioUrls,
      resolvedAudioUrl,
      initialImageUrl,
      resolvedFirstFrameUrl,
      startImageUrl,
      sourceInputVideoUrl,
      referenceValuesByField,
      referenceMediaItems,
      referenceProvenanceIssues,
    },
  } = attachmentProcessing;
  const isBytePlus = isBytePlusInputVideoPricingModel(engine.id);
  const isKlingV4 = isKlingV4FalQueueEngineId(engine.id);
  const isHappyWan = isHappyWanEngineId(engine.id);
  const klingV4InheritsDuration=engine.id==='kling-v4'&&mode==='v2v'&&body.durationSec===undefined&&body.durationOption==null;
  let inputVideoDurationSec: number | undefined;
  try {
    inputVideoDurationSec = getGenerationInputVideoDurationSec(engine.id,
      attachmentProcessing.trustedMediaReferences ?? [], finalFacts?.inputVideoDurationSec);
  } catch {
    return { status: 422,
      body: { ok: false, error: 'MEDIA_DURATION_UNVERIFIED', message: 'Verified video duration is required to calculate this price.' } };
  }
  const sourceVideoContext = fluxDraftSource ? {ok:true as const,durationSec:fluxDraftSource.durationSec,durationLabel:`${fluxDraftSource.durationSec}s`,hasVideoInput:true} : resolveGenerateSourceVideoContext({
    operation: normalizeVideoOperation(engine.id, mode, body.operation),
    engineId: engine.id,
    inheritSourceDuration:klingV4InheritsDuration,
    trustedSourceVideo: attachmentProcessing.trustedMediaReferences?.find(reference =>
      reference.kind === 'video' && reference.fieldId === 'video_url' && reference.url === sourceInputVideoUrl),
    mode,
    attachments: processedAttachments,
    sourceInputVideoUrl,
    videoUrls,
    fallbackDurationSec: durationSec,
    fallbackDurationLabel: durationLabel,
    maxDurationSec: engine.inputLimits?.videoMaxDurationSec ?? engine.maxDurationSec ?? null,
    maxSourcePlusOutputDurationSec: engine.inputSchema?.constraints?.maxSourcePlusOutputDurationSec,
    inputVideoDurationSec,
    engineLabel: engine.label,
  });
  if (!sourceVideoContext.ok) {
    logMetric('rejected', sourceVideoContext.metric);
    return { body: sourceVideoContext.body, status: sourceVideoContext.status };
  }
  let seedanceEditSource;
  try { seedanceEditSource = finalFacts ? finalFacts.seedanceEditSource : resolveSeedance25ModelArkEditSource(engine.id, mode,
    attachmentProcessing.trustedMediaReferences ?? [], params.seedanceWorkflow ? 'modelark' : undefined); }
  catch (error) { return { status: 422, body: { ok: false, error: 'SEEDANCE_EDIT_SOURCE_UNSUPPORTED',
    message: error instanceof Error ? error.message : 'Verified Edit source facts are required.' } }; }
  const effectiveDurationSec = finalFacts?.durationSec ?? seedanceEditSource?.billedDurationSec ?? sourceVideoContext.durationSec;
  const effectiveDurationLabel = seedanceEditSource ? `${seedanceEditSource.durationSec}s source · ${effectiveDurationSec}s tariff class` : sourceVideoContext.durationLabel;
  const hasVideoInput = isKlingV4 || isHappyWan ? Number(inputVideoDurationSec) > 0 : sourceVideoContext.hasVideoInput;
  if (seedanceEditSource) aspectRatio = seedanceEditSource.pricingAspectRatio;
  const trustedSourceVideoDurationSec = trustedDurationSecByField.video_url?.[0];
  const inheritedDurationSec = klingV4InheritsDuration || (isHappyWan && mode === 'v2v')
    ? trustedSourceVideoDurationSec : await resolveGoogleOmniInheritedDurationSec({
    engineId: engine.id,
    mode,
    userId,
    trustedSourceVideoDurationSec,
    previousInteractionId: validatedExtraInputValues.previous_interaction_id,
  });
  metricState.durationSec = effectiveDurationSec;
  const validationPayloadResult = buildGenerateValidationPayload({
    engineId: engine.id,
    mode,
    prompt,
    multiPrompt,
    supportsResolution,
    effectiveResolution,
    supportsAspectRatio,
    aspectRatio,
    audioEnabled,
    isBytePlusV1a,
    supportsDuration,
    supportsFps,
    fps: body.fps,
    numFrames,
    validationDuration: lumaDurationInfo?.label ?? (Number.isFinite(effectiveDurationSec) ? effectiveDurationSec : null),
    maxUploadedBytes,
    resolvedFirstFrameUrl,
    lastFrameUrl,
    normalizedReferenceImages,
    videoUrls,
    audioUrls,
    resolvedAudioUrl,
    sourceInputVideoUrl,
    elements,
    endImageUrl,
    startImageUrl,
    isLumaRay2,
    initialImageUrl,
    loop,
    seed,
    safetyChecker,
    inputSchema: engine.inputSchema,
    operationCaps: engine.activeVideoOperation === 'kling-edit' ? engine.modeCaps?.[mode] : undefined,
    referenceValuesByField,
    referenceMediaItems,
    referenceProvenanceIssues,
    validatedExtraInputValues,
  });
  if (!validationPayloadResult.ok) {
    logMetric('rejected', validationPayloadResult.metric);
    return {
      body: validationPayloadResult.body,
      status: validationPayloadResult.status,
    };
  }
  const { needsImage, needsFirstLastFrames } = validationPayloadResult;

  const dimensionValidation = finalFacts ? { ok: true as const, sourceAspectRatio: undefined } : await validateGenerationImageDimensions({
    engineId: engine.id,
    userId: String(userId),
    sourceImageUrl: isBytePlusV1a ? initialImageUrl : null,
    attachments: processedAttachments,
    imageUrls: [initialImageUrl, resolvedFirstFrameUrl, lastFrameUrl, ...normalizedReferenceImages, startImageUrl, endImageUrl],
    elements,
  });
  if (!dimensionValidation.ok) {
    logMetric('rejected', dimensionValidation.metric);
    return {
      body: dimensionValidation.body,
      status: dimensionValidation.status,
    };
  }
  if (dimensionValidation.sourceAspectRatio) {
    aspectRatio = dimensionValidation.sourceAspectRatio;
  }
  const sourceFacts = resolveSeedanceWorkflowSourceFacts({ engine, mode, aspectRatio, initialImageUrl, finalFacts,
    trustedMediaReferences: attachmentProcessing.trustedMediaReferences ?? [] });
  if (!sourceFacts.ok) return sourceFacts;
  const seedanceSourceAspectRatio = sourceFacts.sourceAspectRatio;
  const billingPreflight = trustedIncludedTrialBilling
    ? buildTrustedIncludedTrialVideoBilling(trustedIncludedTrialBilling)
    : trustedQuotedBilling
    ? buildTrustedQuotedVideoBilling({
        trustedQuotedBilling,
        engineLabel: engine.label,
        userId,
        jobId,
        durationSec: effectiveDurationSec,
      })
    : await resolveGenerateBillingPreflight({
    operation: normalizeVideoOperation(engine.id, mode, body.operation),
    workflowStep: params.seedanceWorkflow?.workflow.step,
    req,
    engine,
    mode,
    userId,
    payment,
    jobId,
    durationSec: effectiveDurationSec,
    durationLabel: effectiveDurationLabel,
    pricingResolution,
    seedanceEditSource,
    seedanceSourceAspectRatio,
    effectiveResolution,
    aspectRatio,
    membershipTier: typeof body.membershipTier === 'string' ? body.membershipTier : undefined,
    soraVariant: soraRequest?.variant,
    isLumaRay2,
    loop,
    hasVideoInput,
    referenceImageCount: normalizedReferenceImages.length,
    inputImageCount:
      mode === 'i2v'
        ? 1
        : mode === 'fl2v'
          ? 2
          : mode === 'ref2v'
            ? normalizedReferenceImages.length
            : 0,
    inputVideoDurationSec: inputVideoDurationSec ?? (mode === 'v2v' || mode === 'extend' ? trustedSourceVideoDurationSec : 0),
    inheritedDurationSec,
    inputAudioDurationSec: trustedDurationSecByField.audio_url?.[0],
    trustedMediaPricingFacts: engine.id === 'minimax-h3-max' && mode === 'ref2v'
      ? {
          referenceTokenBudget: calculateMinimaxH3MaxReferenceTokenBudget({
            resolution: effectiveResolution,
            durationSec: effectiveDurationSec,
            references: attachmentProcessing.trustedMediaReferences ?? [],
          }),
        }
      : undefined,
    rawDurationOption,
    lumaDurationLabel: lumaDurationInfo?.label ?? null,
    validatedExtraInputValues,
    audioEnabled,
    voiceControl,
      });
  if (!billingPreflight.ok) {
    if (billingPreflight.metric) {
      logMetric('rejected', billingPreflight.metric);
    }
    return { body: billingPreflight.body, status: billingPreflight.status };
  }

  const billing = billingPreflight.preflight;
  const quoteError = bindGenerationLineageQuote(billing, lineage, params.klingFinal);
  if (quoteError) return quoteError;

  // Persist the verified opening frame's shape for the pending card. Framing is
  // inherited, so keep it out of i2v settings, billing and the provider request.
  const opening = engine.id === 'kling-v4-5-preview' && mode === 'i2v'
    ? attachmentProcessing.trustedMediaReferences?.find(ref => ref.kind === 'image' && ref.fieldId === 'image_url')
    : undefined;
  const inheritedShape = opening?.width && opening.height ? formatAspectRatioLabel(opening.width, opening.height) : null;
  const displayRatio = inheritedShape ?? aspectRatio;
  const placeholderThumb =
    displayRatio === '9:16'
      ? '/assets/frames/thumb-9x16.svg'
      : displayRatio === '1:1'
        ? '/assets/frames/thumb-1x1.svg'
        : '/assets/frames/thumb-16x9.svg';

  const { falInputs, falInputSummary, falDurationOption, clampedFps, falPayload } = buildFalRequestParts({
    operation: normalizeVideoOperation(engine.id, mode, body.operation),
    attachments: processedAttachments,
    engineId: engine.id,
    prompt,
    mode,
    apiKey: body.apiKey,
    jobId,
    localKey,
    needsImage,
    needsFirstLastFrames,
    initialImageUrl,
    resolvedFirstFrameUrl,
    lastFrameUrl,
    resolvedAudioUrl,
    normalizedReferenceImages,
    videoUrls,
    audioUrls,
    soraRequest,
    isLumaRay2,
    loop,
    multiPrompt,
    shotType,
    seed,
    cameraFixed,
    safetyChecker,
    voiceIds,
    elements,
    endImageUrl,
    extraInputValues: validatedExtraInputValues,
    supportsDuration: supportsDuration && !klingV4InheritsDuration,
    durationSec: effectiveDurationSec,
    durationOption: lumaDurationInfo?.label ?? rawDurationLabel ?? rawDurationOption ?? null,
    numFrames,
    supportsAspectRatio,
    aspectRatio,
    supportsResolution,
    resolution: effectiveResolution,
    audioEnabled,
    supportsFps,
    fps: body.fps,
    cfgScale: body.cfgScale,
  });

  const settingsSnapshot = buildGenerationSettingsSnapshot({
    engineId: engine.id,
    engineLabel: engine.label,
    mode,
    prompt,
    negativePrompt: body.negativePrompt,
    membershipTier: body.membershipTier,
    durationSec: effectiveDurationSec,
    durationOption: falDurationOption,
    numFrames,
    aspectRatio,
    resolution: effectiveResolution,
    clampedFps,
    rawFps: body.fps,
    iterationCount,
    audioEnabled,
    cfgScale: body.cfgScale,
    isLumaRay2,
    loop,
    shotType,
    seed,
    cameraFixed,
    safetyChecker,
    voiceIds,
    voiceControl,
    multiPrompt,
    extraInputValues: validatedExtraInputValues,
    initialImageUrl,
    resolvedFirstFrameUrl,
    resolvedAudioUrl,
    normalizedReferenceImages,
    videoUrls,
    lastFrameUrl,
    endImageUrl,
    elements,
    falInputs,
  });
  if (params.klingFinal) {
    falPayload.trustedKlingV45Final = params.klingFinal;
    settingsSnapshot.klingDraftOrigin = { draftJobId: params.klingFinal.draftJobId };
  }
  if(fluxDraftSource) {falPayload.trustedFluxDraftCache={url:fluxDraftSource.cacheUrl,fingerprint:fluxDraftSource.fingerprint,sourceJobId:fluxDraftSource.jobId,sourceOutputId:fluxDraftSource.outputId};settingsSnapshot.sourceJobId=fluxDraftSource.jobId;settingsSnapshot.sourceOutputId=fluxDraftSource.outputId;}
  if (lumaGenerationSource) { settingsSnapshot.sourceJobId = lumaGenerationSource.sourceJobId; settingsSnapshot.sourceOutputId = lumaGenerationSource.sourceOutputIdentity; }
  if (body.operation) settingsSnapshot.operation = normalizeVideoOperation(engine.id, mode, body.operation);
  if (isBytePlus && inputVideoDurationSec !== undefined) settingsSnapshot.byteplusInputVideoDurationSec = inputVideoDurationSec;
  if (seedanceEditSource) settingsSnapshot.seedanceEditSource = seedanceEditSource;
  if (params.seedanceWorkflow) settingsSnapshot.seedanceWorkflow = { ...params.seedanceWorkflow.workflow,
    mediaFacts: finalFacts ?? captureSeedanceWorkflowMediaFacts({ schemaVersion: 1, mode: mode as SeedanceWorkflowMode,
      durationSec: effectiveDurationSec, durationOption: rawDurationOption, aspectRatio, hasVideoInput, inputVideoDurationSec,
      seedanceEditSource, seedanceSourceAspectRatio, attachments: processedAttachments, trustedMediaReferences: attachmentProcessing.trustedMediaReferences ?? [] }) };

  return executePreparedVideoGeneration({
    lumaGenerationSource,
    body,
    routeContext,
    requestOptions: inheritedShape ? { ...requestOptions, aspectRatio: inheritedShape } : requestOptions,
    userId,
    localKey,
    requestStartedAt,
    logMetric,
    walletReservation,
    ...(funding ? { funding } : {}),
    preReservedInitialState,
    adapters: params.adapters,
    billing,
    effectiveDurationSec,
    effectiveDurationLabel,
    initialImageUrl,
    resolvedFirstFrameUrl,
    endImageUrl,
    normalizedReferenceImages,
    videoUrls,
    resolvedAudioUrl,
    audioUrls,
    inputSchema: engine.inputSchema,
    referenceValuesByField,
    placeholderThumb,
    falPayload,
    falInputSummary,
    settingsSnapshot,
    seedanceWorkflow: params.seedanceWorkflow,
  });
}
