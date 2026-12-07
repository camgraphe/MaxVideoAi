import { getKlingV4FlashControlViolation } from '@/lib/kling-v4-flash';
import { isKlingV4FalQueueEngineId } from '@/lib/kling-v4-family';
import { HAPPYWAN_DEFAULT_DURATION_SEC, isHappyWanEngineId, isHappyWanMode, parseHappyWanOutputDuration } from '@/lib/happywan';
import { withoutRetiredOutputControls } from '@/lib/generation-output-policy';
import { resolveVideoOperationRequestEngine } from '@/lib/video-operation';
import { getEngineCaps } from '@/fixtures/engineCaps';
import {
  getLumaRay2DurationInfo,
  getLumaRay2ResolutionInfo,
  isLumaRay2AspectRatio,
  isLumaRay2EngineId,
  normaliseLumaRay2Loop,
  toLumaRay2DurationLabel,
  LUMA_RAY2_ERROR_UNSUPPORTED,
  type LumaRay2DurationLabel,
} from '@/lib/luma-ray2';
import { isLumaRay32EngineId, isLumaRay32PublicMode } from '@/lib/luma-agents';
import { isSoraEngineId, type SoraRequest } from '@/lib/sora';
import type { EngineCaps, Mode } from '@/types/engines';
import { normalizeBytePlusOptions } from './request-options-byteplus';
import {
  normalizeGenerationControls,
  normalizeSeed,
  normalizeStringArray,
  trimString,
  type GenerationElement,
  type MultiPromptEntry,
} from './request-option-normalizers';
import { buildSoraRequestOptions } from './request-options-sora';
import { deriveRuntimeSchemaCaps, getRuntimeDurationDefault, getRuntimeSchemaEnumDefault } from './runtime-schema-options';
import { getKlingV4Native4kAvailabilityError, resolveRuntimeResolutionPolicy } from '@/server/video-generation/runtime-resolution';
export type { GenerationElement, MultiPromptEntry } from './request-option-normalizers';
export type VideoMode = Extract<
  Mode,
  't2v' | 'i2v' | 'ref2v' | 'fl2v' | 'i2i' | 'v2v' | 'r2v' | 'a2v' | 'extend' | 'retake' | 'reframe'
>;
export type GenerateRequestOptionsMetric = {
  errorCode: string;
  meta?: Record<string, unknown>;
};

export type GenerateRequestOptions = {
  prompt: string;
  multiPrompt: MultiPromptEntry[] | null;
  audioEnabled: boolean | undefined;
  isLumaRay2: boolean;
  supportsDuration: boolean;
  supportsResolution: boolean;
  supportsFps: boolean;
  supportsAspectRatio: boolean;
  rawDurationOption: number | string | null;
  rawDurationLabel: LumaRay2DurationLabel | undefined;
  durationLabel: string | undefined;
  durationSec: number;
  lumaDurationInfo: ReturnType<typeof getLumaRay2DurationInfo>;
  shotType: 'customize' | 'intelligent' | null;
  seed: number | null;
  cameraFixed: boolean | null;
  safetyChecker: boolean | null;
  voiceIds: string[];
  voiceControl: boolean;
  elements: GenerationElement[] | null;
  endImageUrl: string | null;
  rawAudioUrl: string | null;
  aspectRatio: string | null;
  batchId: string | null;
  groupId: string | null;
  iterationIndex: number | null;
  iterationCount: number | null;
  renderIds: string[] | null;
  heroRenderId: string | null;
  message: string | null;
  etaSeconds: number | null;
  etaLabel: string | null;
  rawExtraInputValues: Record<string, unknown> | null;
  requestedResolution: string;
  pricingResolution: string;
  effectiveResolution: string;
  numFrames: number | null;
  loop: boolean;
  soraRequest: SoraRequest | null;
};

export type GenerateRequestOptionsResult =
  | {
      ok: true;
      options: GenerateRequestOptions;
    }
  | {
      ok: false;
      status: number;
      body: Record<string, unknown>;
      metric?: GenerateRequestOptionsMetric;
    };
export function isVideoMode(value: unknown): value is VideoMode {
  return typeof value === 'string' && ['t2v', 'i2v', 'ref2v', 'fl2v', 'i2i', 'v2v',
    'r2v', 'a2v', 'extend', 'retake', 'reframe'].includes(value);
}
export function buildGenerateRequestOptions(params: {
  body: Record<string, unknown>;
  engine: EngineCaps;
  mode: Mode;
  isBytePlusV1a: boolean;
}): GenerateRequestOptionsResult {
  const { body, mode, isBytePlusV1a } = params; let engine = params.engine;
  try { engine = resolveVideoOperationRequestEngine(engine, mode, body); }
  catch { return { ok: false, status: 400, body: { ok: false, error: 'Invalid operation' } }; }
  if (engine.id === 'kling-v4-flash') {
    const violation = getKlingV4FlashControlViolation(mode, body);
    if (violation) return {ok:false,status:400,body:{ok:false,error:'ENGINE_CONSTRAINT',message:violation}};
  }
  const isHappyWan = isHappyWanEngineId(engine.id);
  if (isHappyWan && !isHappyWanMode(mode)) return { ok: false, status: 400,
    body: { ok: false, error: 'ENGINE_CONSTRAINT', field: 'mode', message: 'Choose a supported HappyWan generation mode.' } };
  const prompt = isHappyWan && typeof body.prompt !== 'string' ? '' : String(body.prompt || '');
  const controls = normalizeGenerationControls(body, engine.id);
  if (!controls.ok) return {ok:false, status:400, body:{ok:false, error:controls.error}};
  const {multiPrompt, elements} = controls;
  if (isHappyWan && multiPrompt) {
    return { ok: false, status: 400, body: { ok: false, error: 'ENGINE_CONSTRAINT', field: 'multiPrompt',
      message: 'Use a single prompt for HappyWan.' } };
  }
  if (isHappyWan && [body.audio, body.generate_audio].some(value => value != null && typeof value !== 'boolean')) {
    return { ok: false, status: 400, body: { ok: false, error: 'ENGINE_CONSTRAINT', field: 'audio',
      message: 'Choose whether to generate audio.' } };
  }
  const multiPromptTotalSec = multiPrompt
    ? multiPrompt.reduce((sum: number, entry: MultiPromptEntry) => sum + (entry.duration || 0), 0)
    : 0;
  let audioEnabled =
    typeof body.audio === 'boolean'
      ? body.audio
      : typeof body.generate_audio === 'boolean'
        ? body.generate_audio
        : isHappyWan ? true : undefined;
  const isLumaRay2 = isLumaRay2EngineId(engine.id);
  const fixtureCapability = body.operation ? engine.modeCaps?.[mode] : getEngineCaps(engine.id, mode);
  const resolutionPolicy = resolveRuntimeResolutionPolicy(engine, mode);
  const usesRuntimeSchema = resolutionPolicy.usesSchemaDefaults;
  const capability = fixtureCapability
    ?? (usesRuntimeSchema ? deriveRuntimeSchemaCaps(engine.inputSchema, mode) : undefined);
  const activeEnumDefault = (fieldId: string) => (
    usesRuntimeSchema ? getRuntimeSchemaEnumDefault(engine.inputSchema, mode, fieldId) : undefined
  );
  const supportsDuration = capability ? Boolean(capability.duration || capability.frames) : true;
  const supportsResolution = resolutionPolicy.supportsResolution;
  const supportsFps = capability
    ? Array.isArray(capability.fps)
      ? capability.fps.length > 0
      : typeof capability.fps === 'number'
    : true;
  const supportsAspectRatio = capability ? Boolean(capability.aspectRatio && capability.aspectRatio.length) : true;
  const rawDurationOption =
    typeof body.durationOption === 'number' || typeof body.durationOption === 'string' ? body.durationOption : null;
  if (isHappyWan && mode === 'v2v' && rawDurationOption !== null) {
    return { ok: false, status: 400, body: { ok: false, error: 'ENGINE_CONSTRAINT', field: 'durationOption',
      message: 'HappyWan editing uses the duration of the selected source video.' } };
  }
  const defaultDurationSec = usesRuntimeSchema ? getRuntimeDurationDefault(capability, 4) : 4;
  let durationSec = Number(body.durationSec || body.duration || defaultDurationSec);
  if (isHappyWan && mode !== 'v2v') {
    const rawDuration = body.durationSec ?? body.duration;
    const normalized = parseHappyWanOutputDuration(rawDurationOption ?? rawDuration ?? HAPPYWAN_DEFAULT_DURATION_SEC);
    if (normalized === undefined || (rawDuration !== undefined && parseHappyWanOutputDuration(rawDuration) !== normalized)) {
      return { ok: false, status: 400, body: { ok: false, error: 'ENGINE_CONSTRAINT', field: 'durationSec',
        message: 'Choose a whole number between 2 and 45 seconds.' } };
    }
    durationSec = normalized;
  }
  if (multiPromptTotalSec > 0) {
    durationSec = multiPromptTotalSec;
  }
  const lumaDurationInfo =
    isLumaRay2 && supportsDuration ? getLumaRay2DurationInfo(rawDurationOption ?? durationSec) : null;
  if (isLumaRay2 && supportsDuration && !lumaDurationInfo) {
    return {
      ok: false,
      status: 400,
      metric: {
        errorCode: 'LUMA_DURATION_UNSUPPORTED',
        meta: { durationOption: rawDurationOption, durationSec: body.durationSec },
      },
      body: { ok: false, error: LUMA_RAY2_ERROR_UNSUPPORTED },
    };
  }
  if (lumaDurationInfo) {
    durationSec = lumaDurationInfo.seconds;
  }
  const shotTypeRaw = !isHappyWan && typeof body.shotType === 'string' ? body.shotType.trim().toLowerCase() : '';
  const shotType = shotTypeRaw === 'intelligent' ? 'intelligent' : shotTypeRaw === 'customize' ? 'customize' : null;
  const seed = isHappyWan ? null : normalizeSeed(body.seed);
  const cameraFixed = !isHappyWan && typeof body.cameraFixed === 'boolean' ? body.cameraFixed : null;
  const safetyChecker = !isHappyWan && typeof body.safetyChecker === 'boolean' ? body.safetyChecker : null;
  const voiceIds = isHappyWan ? [] : normalizeStringArray(body.voiceIds);
  const voiceControl = !isHappyWan && (Boolean(body.voiceControl) || voiceIds.length > 0);
  if (voiceControl) {
    audioEnabled = true;
  }
  const endImageUrl =
    typeof body.endImageUrl === 'string' && body.endImageUrl.trim().length ? body.endImageUrl.trim() : null;
  const rawAudioUrl =
    typeof body.audioUrl === 'string' && body.audioUrl.trim().length
      ? body.audioUrl.trim()
      : typeof body.audio_url === 'string' && body.audio_url.trim().length
        ? body.audio_url.trim()
        : null;
  const rawAspectRatio =
    supportsAspectRatio && typeof body.aspectRatio === 'string' && body.aspectRatio.trim().length
      ? body.aspectRatio.trim()
      : null;
  const fallbackAspectRatio = supportsAspectRatio
    ? activeEnumDefault('aspect_ratio') ??
      capability?.aspectRatio?.find((value) => value !== 'auto') ??
      engine.aspectRatios?.find((value) => value !== 'auto') ??
      engine.aspectRatios?.[0] ??
      '16:9'
    : null;
  let aspectRatio =
    rawAspectRatio && fallbackAspectRatio
      ? rawAspectRatio === 'auto' && !isHappyWan && !isBytePlusV1a && !(isKlingV4FalQueueEngineId(engine.id) && mode === 'ref2v')
        ? fallbackAspectRatio
        : rawAspectRatio
      : rawAspectRatio ?? fallbackAspectRatio ?? null;
  if (isLumaRay2 && supportsAspectRatio) {
    if (aspectRatio && !isLumaRay2AspectRatio(aspectRatio, { includeSquare: mode === 'reframe' })) {
      return {
        ok: false,
        status: 400,
        metric: {
          errorCode: 'LUMA_ASPECT_UNSUPPORTED',
          meta: { aspectRatio },
        },
        body: { ok: false, error: LUMA_RAY2_ERROR_UNSUPPORTED },
      };
    }
    if (!aspectRatio) {
      aspectRatio = fallbackAspectRatio ?? '16:9';
    }
  }
  const batchId = trimString(body.batchId);
  const groupId = trimString(body.groupId);
  const iterationIndex =
    typeof body.iterationIndex === 'number' && Number.isFinite(body.iterationIndex)
      ? Math.max(0, Math.trunc(body.iterationIndex))
      : null;
  const iterationCount =
    typeof body.iterationCount === 'number' && Number.isFinite(body.iterationCount)
      ? Math.max(1, Math.trunc(body.iterationCount))
      : null;
  const renderIds =
    Array.isArray(body.renderIds) && body.renderIds.length
      ? body.renderIds.map((value: unknown) => trimString(value)).filter((value): value is string => Boolean(value))
      : null;
  const heroRenderId = trimString(body.heroRenderId);
  const message = trimString(body.message);
  const etaSeconds =
    typeof body.etaSeconds === 'number' && Number.isFinite(body.etaSeconds)
      ? Math.max(0, Math.trunc(body.etaSeconds))
      : null;
  const etaLabel = trimString(body.etaLabel);
  const rawExtraInputValues =
    body.extraInputValues && typeof body.extraInputValues === 'object' && !Array.isArray(body.extraInputValues)
      ? withoutRetiredOutputControls(body.extraInputValues as Record<string, unknown>)
      : null;
  let requestedResolution =
    typeof body.resolution === 'string' && body.resolution.trim().length
      ? body.resolution.trim()
      : resolutionPolicy.defaultResolution ?? resolutionPolicy.pricingFallbackResolution;
  const resolutionError = getKlingV4Native4kAvailabilityError(engine, requestedResolution);
  if (resolutionError) {
    return { ok: false, status: 400, body: { ok: false, error: 'ENGINE_CONSTRAINT', message: resolutionError } };
  }
  let pricingResolution =
    requestedResolution === 'auto'
      ? engine.resolutions.find((value) => value !== 'auto') ?? engine.resolutions[0] ?? '1080p'
      : requestedResolution;
  let effectiveResolution = requestedResolution === 'auto' ? pricingResolution : requestedResolution;
  let lumaResolutionInfo = isLumaRay2 && supportsResolution ? getLumaRay2ResolutionInfo(requestedResolution) : null;
  if (isLumaRay2 && supportsResolution) {
    if (requestedResolution === 'auto') {
      requestedResolution = '540p';
      lumaResolutionInfo = getLumaRay2ResolutionInfo(requestedResolution);
    }
    if (!lumaResolutionInfo) {
      return {
        ok: false,
        status: 400,
        body: { ok: false, error: LUMA_RAY2_ERROR_UNSUPPORTED },
      };
    }
    pricingResolution = lumaResolutionInfo.value;
    effectiveResolution = lumaResolutionInfo.value;
    requestedResolution = lumaResolutionInfo.value;
  } else if (!supportsResolution) {
    const fallbackResolution = resolutionPolicy.pricingFallbackResolution;
    pricingResolution = fallbackResolution;
    effectiveResolution = fallbackResolution;
    requestedResolution = fallbackResolution;
  }
  if ((engine.id === 'ltx-2-fast' || engine.id === 'ltx-2-3-fast') && durationSec > 10) {
    requestedResolution = '1080p';
    pricingResolution = '1080p';
    effectiveResolution = '1080p';
  }
  if (isBytePlusV1a) {
    const bytePlusResult = normalizeBytePlusOptions({
      engineId: engine.id,
      durationSec,
      durationOption: rawDurationOption,
      ...(body.seedanceWorkflow && typeof body.seedanceWorkflow === 'object'
        && ['draft', 'final'].includes(String((body.seedanceWorkflow as { step?: string }).step))
        ? { workflowStep: (body.seedanceWorkflow as { step: 'draft' | 'final' }).step } : {}),
      requestedResolution,
      aspectRatio,
      mode,
    });
    if (!bytePlusResult.ok) {
      return bytePlusResult;
    }
    durationSec = bytePlusResult.durationSec;
    requestedResolution = bytePlusResult.resolution;
    pricingResolution = bytePlusResult.resolution;
    effectiveResolution = bytePlusResult.resolution;
    aspectRatio = bytePlusResult.aspectRatio;
    audioEnabled = bytePlusResult.generatedAudio
      ? audioEnabled ?? true
      : false;
  }

  const rawNumFrames =
    typeof body.numFrames === 'number'
      ? body.numFrames
      : typeof body.num_frames === 'number'
        ? body.num_frames
        : null;
  const numFrames =
    rawNumFrames != null && Number.isFinite(rawNumFrames) && rawNumFrames > 0 ? Math.round(rawNumFrames) : null;
  const supportsLoop = isLumaRay2 || (isLumaRay32EngineId(engine.id) && (isLumaRay32PublicMode(mode) || mode === 'extend'));
  const loopValue = supportsLoop ? normaliseLumaRay2Loop(body.loop) : undefined;
  const loop = supportsLoop ? loopValue === true : false;

  let soraRequest: SoraRequest | null = null;
  if (isSoraEngineId(engine.id)) {
    const soraResult = buildSoraRequestOptions({
      body,
      engine,
      mode,
      prompt,
      requestedResolution,
      rawAspectRatio,
      durationSec,
    });
    if (!soraResult.ok) {
      return soraResult;
    }
    soraRequest = soraResult.soraRequest;
    durationSec = soraRequest.duration;
    requestedResolution = soraRequest.resolution;
    const fallbackResolution =
      engine.resolutions.find((value) => value !== 'auto') ?? engine.resolutions[0] ?? '720p';
    pricingResolution = soraRequest.resolution === 'auto' ? fallbackResolution : soraRequest.resolution;
    effectiveResolution = soraRequest.resolution === 'auto' ? fallbackResolution : soraRequest.resolution;
    const fallbackAspectNormalized =
      engine.aspectRatios?.find((value) => value !== 'auto') ?? engine.aspectRatios?.[0] ?? '16:9';
    aspectRatio =
      soraRequest.mode === 'i2v' && soraRequest.aspect_ratio === 'auto'
        ? fallbackAspectNormalized
        : soraRequest.aspect_ratio === 'auto'
          ? fallbackAspectNormalized
          : soraRequest.aspect_ratio;
  }

  const rawDurationLabel: LumaRay2DurationLabel | undefined =
    typeof rawDurationOption === 'string' && ['5s', '9s'].includes(rawDurationOption)
      ? (rawDurationOption as LumaRay2DurationLabel)
      : undefined;
  const durationLabel = lumaDurationInfo?.label ?? toLumaRay2DurationLabel(durationSec, rawDurationLabel) ?? undefined;

  return {
    ok: true,
    options: {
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
      aspectRatio,
      batchId,
      groupId,
      iterationIndex,
      iterationCount,
      renderIds,
      heroRenderId,
      message,
      etaSeconds,
      etaLabel,
      rawExtraInputValues,
      requestedResolution,
      pricingResolution,
      effectiveResolution,
      numFrames,
      loop,
      soraRequest,
    },
  };
}
