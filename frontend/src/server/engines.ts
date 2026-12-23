import { getKlingV45ControlViolation } from '@/lib/kling-v4-5-preview';
import { isSeedance26EngineId } from '@/lib/seedance-model-variants';
import { isFluxLtxSourceOperation } from '@/lib/flux-ltx-operations';
import { isHappyWanEngineId, isHappyWanSourceDuration } from '@/lib/happywan';
import { isH3SourceOperation } from '@/lib/h3-source-operations';
import { isGptImage26EngineId, normalizeGptImage26Settings } from '@/lib/image/gptImage26';
import { resolveVideoOperationEngine } from '@/lib/video-operation';
import {
  cloneEngine,
  getBaseEngineIncludingHidden,
  getBaseEngines,
  getBaseEnginesByCategory,
  normalizeMemberTier,
  toItemization,
  type EngineCategory,
} from '@/lib/engines';
import { computeCanonicalPublicSnapshot } from '@/server/pricing/quote-public';
import type { EngineCaps } from '@/types/engines';
import {
  fetchEngineOverrides,
  fetchEngineOverridesWithExecutor,
} from '@/server/engine-overrides';
import {
  ensureEngineSettingsSeed,
  fetchEngineSettings,
  fetchEngineSettingsWithExecutor,
} from '@/server/engine-settings';
import type { TransactionQueryExecutor } from '@/lib/db';
import type { PreflightRequest, PreflightResponse } from '@/types/engines';
import type { PricingSnapshot } from '@maxvideoai/pricing';
import { ensureBillingSchema } from '@/lib/schema';
import {
  getLumaRay2DurationInfo,
  isLumaRay2EngineId,
  isLumaRay2AspectRatio,
  normaliseLumaRay2Loop,
  LUMA_RAY2_ERROR_UNSUPPORTED,
} from '@/lib/luma-ray2';
import { applyEngineVariantPricing, buildEngineAddonInput } from '@/lib/pricing-addons';
import { videoPricingExtras } from '@/lib/pricing-video-extras';
import { getEngineCaps } from '@/fixtures/engineCaps';
import {
  applyConfiguredEngineRuntimeOptions,
  projectConfiguredEngine,
} from '@/server/engine-configuration-projection';
import { getPrivateRuntimeEngineById } from '@/server/video-generation/private-engine-registry';
import { getKlingV4Native4kAvailabilityError, resolveRuntimeResolutionPolicy } from '@/server/video-generation/runtime-resolution';
import {
  getReadOnlyConfiguredEngine,
  getReadOnlyConfiguredEnginesByCategory,
  getReadOnlyConfiguredEnginesByCategoryInExecutor,
} from '@/server/agent-api/read-only-engine-catalog';
import { projectSeededEngineSettings } from '@/server/engine-settings-defaults';

async function getConfiguredEnginesForBase(
  baseEngines: EngineCaps[],
  includeDisabled = false,
  options?: { bootstrap?: boolean }
): Promise<EngineCaps[]> {
  if (!process.env.DATABASE_URL) {
    return includeDisabled ? baseEngines.map(cloneEngine) : baseEngines.map(cloneEngine);
  }

  const bootstrap = options?.bootstrap !== false;
  if (bootstrap) {
    await ensureBillingSchema();
    await ensureEngineSettingsSeed();
  }
  const [settingsMap, overridesMap] = await Promise.all([
    fetchEngineSettings(),
    fetchEngineOverrides(),
  ]);

  return baseEngines
    .map((engine) => projectConfiguredEngine(engine, settingsMap, overridesMap))
    .filter((entry) => includeDisabled || !entry.disabled)
    .map((entry) => applyConfiguredEngineRuntimeOptions(entry.engine));
}

export async function getConfiguredEnginesByCategory(
  category: EngineCategory = 'video',
  includeDisabled = false
): Promise<EngineCaps[]> {
  const baseEngines = getBaseEnginesByCategory(category);
  return getConfiguredEnginesForBase(baseEngines, includeDisabled);
}

export async function getPublicConfiguredEnginesByCategory(
  category: EngineCategory = 'video',
  includeDisabled = false
): Promise<EngineCaps[]> {
  return getReadOnlyConfiguredEnginesByCategory(category, includeDisabled);
}

export async function getPublicConfiguredEnginesByCategoryInExecutor(
  category: EngineCategory,
  executor: TransactionQueryExecutor,
): Promise<EngineCaps[]> {
  return getReadOnlyConfiguredEnginesByCategoryInExecutor(category, executor);
}

export async function getConfiguredEngines(includeDisabled = false): Promise<EngineCaps[]> {
  const baseEngines = getBaseEngines();
  return getConfiguredEnginesForBase(baseEngines, includeDisabled);
}

export async function getConfiguredEngine(engineId: string, includeDisabled = false): Promise<EngineCaps | undefined> {
  if (!engineId) return undefined;
  const engines = await getConfiguredEngines(includeDisabled);
  return engines.find((engine) => engine.id === engineId);
}

export async function getConfiguredEngineIncludingHidden(
  engineId: string,
  includeDisabled = false
): Promise<EngineCaps | undefined> {
  if (!engineId) return undefined;
  const publicEngine = await getConfiguredEngine(engineId, includeDisabled);
  if (publicEngine) return publicEngine;
  const hiddenBase = getBaseEngineIncludingHidden(engineId) ?? getPrivateRuntimeEngineById(engineId);
  if (!hiddenBase) return undefined;
  const [configured] = await getConfiguredEnginesForBase([hiddenBase], includeDisabled);
  return configured;
}

export async function getConfiguredEngineIncludingHiddenInExecutor(
  engineId: string,
  executor: TransactionQueryExecutor,
): Promise<EngineCaps | undefined> {
  if (!engineId) return undefined;
  const hiddenBase = getBaseEngineIncludingHidden(engineId) ?? getPrivateRuntimeEngineById(engineId);
  if (!hiddenBase) return undefined;
  await executor.query('LOCK TABLE engine_settings, engine_overrides IN SHARE MODE');
  const [settingsMap, overridesMap] = await Promise.all([
    fetchEngineSettingsWithExecutor(executor),
    fetchEngineOverridesWithExecutor(executor),
  ]);
  const effectiveSettings = projectSeededEngineSettings(getBaseEngines(), settingsMap);
  const merged = projectConfiguredEngine(hiddenBase, effectiveSettings, overridesMap);
  if (merged.disabled) return undefined;
  return applyConfiguredEngineRuntimeOptions(merged.engine);
}

export type TrustedPreflightMediaPricingFacts = Readonly<{
  seedanceSourceAspectRatio?: import('@/types/engines').AspectRatio;
  seedanceEditSource?: import('@/lib/seedance-edit-source').SeedanceEditSourceFacts;
  referenceImageCount?: number;
  inputAudioDurationSec?: number;
  inputVideoDurationSec?: number;
  referenceTokenBudget?: number;
  verifiedReferenceTokenCount?: number;
  inputImageCount?: number;
  inheritedDurationSec?: number;
}>;

export type ComputeConfiguredPreflightOptions = Readonly<{
  computePublicSnapshot?: typeof computeCanonicalPublicSnapshot;
  seedanceWorkflowStep?: 'draft' | 'final';
  resolvedEngine?: EngineCaps;
  trustedMediaPricingFacts?: TrustedPreflightMediaPricingFacts;
  bootstrap?: boolean;
}>;

async function getConfiguredEngineForPreflight(
  engineId: string,
  includeDisabled: boolean,
  bootstrap: boolean,
): Promise<EngineCaps | undefined> {
  if (bootstrap) return getConfiguredEngine(engineId, includeDisabled);
  return getReadOnlyConfiguredEngine(engineId, includeDisabled);
}

export async function computeConfiguredPreflight(
  request: PreflightRequest,
  options: ComputeConfiguredPreflightOptions = {},
): Promise<PreflightResponse> {
  const engineId = typeof request.engine === 'string' ? request.engine : '';
  const bootstrap = options.bootstrap !== false;
  const resolvedEngine = options.resolvedEngine
    ?? await getConfiguredEngineForPreflight(engineId, false, bootstrap);
  let engine = resolvedEngine?.id === engineId ? resolvedEngine : undefined;
  if (engine) {
    try { engine = resolveVideoOperationEngine(engine, request.mode, request.operation); }
    catch { return { ok: false, messages: ['Invalid operation'], error: { code: 'OPERATION_INVALID', message: 'Invalid operation' } }; }
  }
  if (!engine) {
    const disabledEngine = await getConfiguredEngineForPreflight(engineId, true, bootstrap);
    if (disabledEngine) {
      return {
        ok: false,
        messages: ['Engine is temporarily unavailable'],
        error: {
          code: 'ENGINE_DISABLED',
          message: 'Engine is temporarily unavailable',
        },
      };
    }
    return {
      ok: false,
      messages: ['Unknown engine selection'],
      error: {
        code: 'ENGINE_NOT_FOUND',
        message: 'Unknown engine',
      },
    };
  }

  if (engine.id === 'kling-v4-5-preview') {
    const message = getKlingV45ControlViolation(request.mode, { ...request })
      ?? (!Number.isInteger(request.durationSec) ? 'Choose a whole number of seconds.' : null);
    if (message) return { ok: false, messages: [message], error: { code: 'ENGINE_CONSTRAINT', message } };
  }
  // Never silently downgrade a 2.6 quote (e.g. Flash 4K → 720p).
  if (isSeedance26EngineId(engine.id) && (
    !engine.modes.includes(request.mode) || !Number.isInteger(request.durationSec) ||
    request.durationSec < 4 || request.durationSec > engine.maxDurationSec ||
    request.durationOption === 'auto' || request.seedanceWorkflow ||
    (request.hasVideoInput && !['ref2v', 'v2v', 'extend'].includes(request.mode)) ||
    (request.mode === 'v2v' && !options.trustedMediaPricingFacts?.seedanceEditSource) ||
    (request.mode === 'extend' && !options.trustedMediaPricingFacts?.seedanceSourceAspectRatio) ||
    (request.resolution != null && !engine.resolutions.includes(request.resolution)) ||
    (request.aspectRatio != null && !engine.aspectRatios.includes(request.aspectRatio))
  )) {
    return { ok: false, messages: ['Unsupported Seedance 2.6 settings'],
      error: { code: 'ENGINE_CONSTRAINT', message: 'Unsupported Seedance 2.6 settings' } };
  }
  const isLumaRay2 = isLumaRay2EngineId(engine.id);
  const pricingEngine = applyEngineVariantPricing(engine, request.mode);
  const capability = getEngineCaps(engine.id, request.mode);
  const resolutionPolicy = resolveRuntimeResolutionPolicy(engine, request.mode);
  const supportsDuration = Boolean(capability?.duration || capability?.frames);
  const supportsResolution = resolutionPolicy.supportsResolution;
  const supportsAspectRatio = Boolean(capability?.aspectRatio?.length);
  const requestedResolution = request.resolution;
  const resolutionError = getKlingV4Native4kAvailabilityError(engine, requestedResolution);
  if (resolutionError) {
    return { ok: false, messages: [resolutionError], error: { code: 'ENGINE_CONSTRAINT', message: resolutionError } };
  }
  const availableResolutions: string[] = engine.resolutions.map((value) => value);
  const fallbackResolution = resolutionPolicy.pricingFallbackResolution as NonNullable<typeof requestedResolution>;
  let effectiveResolution = (
    requestedResolution
    ?? resolutionPolicy.defaultResolution
    ?? fallbackResolution
  ) as NonNullable<PreflightRequest['resolution']>;
  if (isLumaRay2) {
    if (!supportsResolution) {
      effectiveResolution =
        (availableResolutions.find((value) => value !== 'auto') ?? availableResolutions[0] ?? '540p') as typeof effectiveResolution;
    } else if (requestedResolution === 'auto') {
      effectiveResolution = '540p';
    } else if (requestedResolution !== undefined && !availableResolutions.includes(requestedResolution)) {
      return {
        ok: false,
        messages: [LUMA_RAY2_ERROR_UNSUPPORTED],
        error: {
          code: 'ENGINE_CONSTRAINT',
          message: LUMA_RAY2_ERROR_UNSUPPORTED,
        },
      };
    }
  } else if (requestedResolution === 'auto') {
    effectiveResolution =
      (engine.resolutions.find((value) => value !== 'auto') ?? engine.resolutions[0] ?? '1080p') as typeof effectiveResolution;
  } else if (requestedResolution !== undefined && !availableResolutions.includes(requestedResolution)) {
    const fallback =
      availableResolutions.find((value) => value !== 'auto') ?? availableResolutions[0] ?? engine.resolutions[0];
    effectiveResolution = (fallback ?? '1080p') as typeof effectiveResolution;
  }

  const durationInfo = isLumaRay2 && supportsDuration ? getLumaRay2DurationInfo(request.durationSec) : null;
  if (isLumaRay2 && supportsDuration && !durationInfo) {
    return {
      ok: false,
      messages: [LUMA_RAY2_ERROR_UNSUPPORTED],
      error: {
        code: 'ENGINE_CONSTRAINT',
        message: LUMA_RAY2_ERROR_UNSUPPORTED,
      },
    };
  }

  if (
    isLumaRay2 &&
    supportsAspectRatio &&
    request.aspectRatio &&
    !isLumaRay2AspectRatio(request.aspectRatio, { includeSquare: request.mode === 'reframe' })
  ) {
    return {
      ok: false,
      messages: [LUMA_RAY2_ERROR_UNSUPPORTED],
      error: {
        code: 'ENGINE_CONSTRAINT',
        message: LUMA_RAY2_ERROR_UNSUPPORTED,
      },
    };
  }

  const durationSecRaw = Number.isFinite(request.durationSec) ? Math.max(isFluxLtxSourceOperation(request.operation)?Number.MIN_VALUE:1, (request.operation === 'kling-edit' || isH3SourceOperation(request.operation) || isFluxLtxSourceOperation(request.operation)) ? request.durationSec : Math.round(request.durationSec)) : 4;
  const durationSec = durationInfo ? durationInfo.seconds : durationSecRaw;
  const memberTier = normalizeMemberTier(request.user?.memberTier);
  const loop = isLumaRay2 && supportsDuration ? normaliseLumaRay2Loop(request.loop) : undefined;
  const audioEnabled = typeof request.audio === 'boolean' ? request.audio : undefined;
  const addons = buildEngineAddonInput(pricingEngine, {
    audioEnabled,
    voiceControl: request.voiceControl,
  });
  const rawExtraInputValues =
    request.extraInputValues && typeof request.extraInputValues === 'object' && !Array.isArray(request.extraInputValues)
      ? request.extraInputValues
      : {};
  if (
    Object.prototype.hasOwnProperty.call(rawExtraInputValues, 'referenceImageCount')
    || Object.prototype.hasOwnProperty.call(rawExtraInputValues,'inputImageCount')
    || Object.prototype.hasOwnProperty.call(rawExtraInputValues,'inheritedDurationSec')
    || Object.prototype.hasOwnProperty.call(rawExtraInputValues, 'inputAudioDurationSec')
    || Object.prototype.hasOwnProperty.call(rawExtraInputValues, 'inputVideoDurationSec')
    || Object.prototype.hasOwnProperty.call(rawExtraInputValues, 'verifiedReferenceTokenCount')
    || Object.prototype.hasOwnProperty.call(rawExtraInputValues, 'referenceTokenBudget')
    || Object.prototype.hasOwnProperty.call(rawExtraInputValues, 'seedanceSourceAspectRatio')
  ) {
    return {
      ok: false,
      messages: ['Unable to verify media pricing facts'],
      error: {
        code: 'PRICING_MEDIA_FACTS_UNTRUSTED',
        message: 'Client-declared media pricing facts are not accepted.',
      },
    };
  }
  const {
    referenceImageCount,
    inputAudioDurationSec,
    inputVideoDurationSec,
    referenceTokenBudget,
    verifiedReferenceTokenCount,
    inputImageCount,
    inheritedDurationSec,
    seedanceEditSource,
    seedanceSourceAspectRatio,
  } = options.trustedMediaPricingFacts ?? {};
  const happyWanEdit = isHappyWanEngineId(engine.id) && request.mode === 'v2v';
  if (happyWanEdit && !isHappyWanSourceDuration(inheritedDurationSec)) {
    return { ok: false, messages: ['A verified source duration is required for HappyWan editing.'],
      error: { code: 'PRICING_MEDIA_FACTS_UNVERIFIED', message: 'A verified source duration is required for HappyWan editing.' } };
  }
  const pricingAddons = {
    ...(addons ?? {}),
    ...videoPricingExtras(pricingEngine.id, request.mode, rawExtraInputValues),
  };
  let snapshot: PricingSnapshot;
  try {
    // Image field IDs arrive in extraInputValues. Keep the canonical image
    // normalizer authoritative over size, quality and the unrounded output count.
    const gpt26 = isGptImage26EngineId(engine.id) ? normalizeGptImage26Settings({
      resolution: requestedResolution, numImages: request.durationSec,
      quality: rawExtraInputValues.quality, complexity: rawExtraInputValues.complexity,
      ...(rawExtraInputValues.image_width !== undefined || rawExtraInputValues.image_height !== undefined
        ? { customImageSize: { width: rawExtraInputValues.image_width, height: rawExtraInputValues.image_height } }
        : {}),
    } as Parameters<typeof normalizeGptImage26Settings>[0]) : null;
    snapshot = await (options.computePublicSnapshot ?? computeCanonicalPublicSnapshot)({
      workflowStep: options.seedanceWorkflowStep,
      operation: request.operation,
      engine: pricingEngine,
      durationSec: gpt26?.numImages ?? seedanceEditSource?.billedDurationSec
        ?? (happyWanEdit || (engine.id === 'kling-v4' && request.mode === 'v2v') ? inheritedDurationSec : undefined)
        ?? durationSec,
      resolution: gpt26?.resolution ?? effectiveResolution,
      ...(gpt26 ? { quality: gpt26.quality, complexity: gpt26.complexity, customImageSize: gpt26.customImageSize } : {}),
      aspectRatio: seedanceEditSource?.pricingAspectRatio ?? request.aspectRatio,
      mode: request.mode,
      membershipTier: memberTier,
      loop,
      hasVideoInput: request.hasVideoInput,
      durationOption: durationInfo?.label ?? request.durationOption,
      addons: Object.keys(pricingAddons).length ? pricingAddons : undefined,
      referenceImageCount,
      inputAudioDurationSec,
      inputVideoDurationSec,
      referenceTokenBudget,
      verifiedReferenceTokenCount,
      inputImageCount,
      inheritedDurationSec,
      seedanceEditSource,
      seedanceSourceAspectRatio,
    });
  } catch (error) {
    return {
      ok: false,
      messages: ['Unable to compute pricing'],
      error: {
        code: 'PRICING_ERROR',
        message: error instanceof Error ? error.message : 'Pricing calculation failed',
      },
    };
  }

  return {
    ok: true,
    currency: snapshot.currency,
    total: snapshot.totalCents,
    itemization: toItemization(snapshot, memberTier),
    pricing: snapshot,
    caps: {
      id: engine.id,
      label: engine.label,
      maxDurationSec: engine.maxDurationSec,
      resolutions: engine.resolutions,
      aspectRatios: engine.aspectRatios,
      fps: engine.fps,
      params: engine.params,
      inputLimits: engine.inputLimits,
      inputSchema: engine.inputSchema,
      pricing: pricingEngine.pricing,
      pricingDetails: pricingEngine.pricingDetails,
    },
  };
}
