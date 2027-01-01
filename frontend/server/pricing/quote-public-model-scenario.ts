import { isKlingV4SubjectEngineId } from '@/lib/kling-v4-family';
import { ltx23SourceLabel, ltx23SourceScenario } from './quote-public-ltx23';
import { isHappyWanEngineId, HAPPYWAN_REFERENCE_LIMITS } from '@/lib/happywan';
import { isKlingImageV4EngineId } from '@/lib/image/kling-image-v4';
import { isNewSeedreamEngineId } from '@/lib/image/seedream-pricing';
import { NANO_BANANA_3_ENGINE_ID } from '@/lib/image/nano-banana-3';
import { supportsSeedanceDraftSetup } from '@/lib/seedance-draft-setup';
import { isUnifiedSeedanceEngineId } from '@/lib/seedance-workflow';
import { isSeedance25EngineId, isSeedance26EngineId, seedanceModelArkReferenceLimits } from '@/lib/seedance-model-variants';
import { videoOperationTariffContexts } from '@/lib/pricing-audit/video-operation-tariff-inventory';
import { operationContinuousTariffBounds } from './video-operation-continuous-tariff';
import { createHash } from 'node:crypto';

import type { PricingSnapshot } from '@maxvideoai/pricing';
import type { PricingContext } from '@/lib/pricing-context';

import { getFalEngineById } from '@/config/falEngines';
import { getRuntimeModelById } from '@/config/model-runtime';
import { loadPricingPolicyOverrides, type PricingPolicyOverrideLoadResult } from '@/lib/pricing-rule-store';
import { buildManualTariffCoverageScenario, collectSellableManualTariffCoverage, type ManualTariffCoverageScenario } from '@/lib/pricing-audit/manual-tariff-coverage';
import type { PublicModelQuote, PublicModelQuoteInput } from '@/lib/pricing-public-model-contract';
import { isLumaAgentsImageEngineId } from '@/lib/luma-agents';
import { isGptImageFamilyEngineId } from '@/lib/image/gptImage2';
import { isGptImage26EngineId, normalizeGptImage26Settings } from '@/lib/image/gptImage26';
import { gptImage26PixelSize, gptImage26SizeMatchesRatio } from '@/lib/image/gptImage26Dimensions';
import { resolvePublicGptImageQuoteSize } from '@/lib/image/gpt-image-quote-size';
import { supportsWan3TariffInputDuration, withWan3TariffInputDuration } from '@/lib/pricing-audit/wan3-tariff-scenario';
import { ltx25AudioTariffBounds, validateLtx25AudioTariffDuration } from '@/lib/ltx25-audio-tariff';
import { withLtx25AudioTariffDuration } from '@/lib/pricing-audit/ltx25-audio-tariff-scenario';
import { supportsOmniTariffMedia, withOmniTariffMedia } from '@/lib/pricing-audit/omni-tariff-scenario';
import { isSeedance2TokenPricing, resolveSeedance2TariffAspectRatio } from '@/lib/seedance-2-pricing';
import { manualTariffReferenceCounts } from '@/lib/pricing-audit/manual-tariff-dimensions';
import { applyEngineVariantPricing, buildEngineAddonInput } from '@/lib/pricing-addons';
import { numericTariffDuration } from '@/lib/pricing-audit/manual-tariff-durations';
import { buildBillingPricingFacts } from '@/lib/pricing-billing-facts';
import { openTariffQuantityKey, withOpenTariffQuantity } from '@/lib/pricing-audit/open-quantity-tariff-scenario';
import { seedanceInputTariffMaximum, supportsSeedanceInputTariff } from '@/lib/seedance-input-tariff';
import { withSeedanceTariffInputDuration } from '@/lib/pricing-audit/seedance-input-tariff-scenario';
import { withKlingV4TariffInput } from '@/lib/pricing-audit/kling-v4-tariff-scenario';
import { getBytePlusSeedanceModeResolutions } from '@/lib/byteplus-mode-capabilities';
import { resolveSeedance25ModeAvailability } from '@/server/engine-mode-availability';
import { resolveBytePlusTransport } from '@/server/video-providers/byteplus-modelark-transport';

import { computeCanonicalPublicSnapshot, computeCurrentPublicSnapshot, createScopedCurrentPublicSnapshot } from './quote-public';
import { createScopedPublicPolicyLoader } from './scoped-public-policy';

export async function quoteWithVerifiedPolicy(
  scenario: ManualTariffCoverageScenario,
  loadOverrides: () => Promise<PricingPolicyOverrideLoadResult> = loadPricingPolicyOverrides,
): Promise<PricingSnapshot> {
  const policy = await loadOverrides();
  if (policy.status !== 'loaded') throw new Error('CURRENT_PRICING_POLICY_UNAVAILABLE');
  return computeCanonicalPublicSnapshot(scenario.context, {
    pricingPolicy: { loadOverrides: async () => policy },
  });
}

/** One render owns its first successful policy; failed attempts remain retryable. */
export function createScopedPublicPricingReaders(
  loadOverrides: () => Promise<PricingPolicyOverrideLoadResult> = loadPricingPolicyOverrides,
): {
  currentSnapshot: (context: PricingContext) => Promise<PricingSnapshot>;
  imageGridSnapshot: (context: PricingContext) => Promise<PricingSnapshot>;
  quoteModel: (input: PublicModelQuoteInput) => Promise<PublicModelQuote>;
} {
  const loadScopedPolicy = createScopedPublicPolicyLoader(loadOverrides);
  return {
    // Only the public image table submits simultaneous cells. Use the same render policy
    // and the selected, read-only tariff batch reader already used by comparisons.
    imageGridSnapshot: createScopedCurrentPublicSnapshot(loadScopedPolicy),
    currentSnapshot: (context) => computeCurrentPublicSnapshot(context, { pricingPolicy: { loadOverrides: loadScopedPolicy } }),
    quoteModel: (input) => quotePublicModelScenario(input, (scenario) => quoteWithVerifiedPolicy(scenario, loadScopedPolicy)),
  };
}

export function createScopedPublicModelQuoter(
  loadOverrides: () => Promise<PricingPolicyOverrideLoadResult> = loadPricingPolicyOverrides,
): (input: PublicModelQuoteInput) => Promise<PublicModelQuote> {
  return createScopedPublicPricingReaders(loadOverrides).quoteModel;
}

const coverageByModel = new Map<string, Map<string, readonly ManualTariffCoverageScenario[]>>();

function supportedScenarios(modelId: string, mode: string): readonly ManualTariffCoverageScenario[] {
  let modes = coverageByModel.get(modelId);
  if (!modes) {
    modes = new Map();
    coverageByModel.set(modelId, modes);
  }
  let scenarios = modes.get(mode);
  if (!scenarios) {
    scenarios = collectSellableManualTariffCoverage({ modelId, mode }).scenarios;
    modes.set(mode, scenarios);
  }
  return scenarios;
}

function catalogDefault(modelId: string, mode: string, fieldId: string): string | undefined {
  const engine = getFalEngineById(modelId)?.engine;
  const field = [...(engine?.inputSchema?.required ?? []), ...(engine?.inputSchema?.optional ?? [])]
    .find((candidate) => candidate.id === fieldId && (!candidate.modes || candidate.modes.some((value) => value === mode)));
  return typeof field?.default === 'string' ? field.default : undefined;
}

function resolveGpt26PublicScenario(input: PublicModelQuoteInput): ManualTariffCoverageScenario | null {
  const entry = getFalEngineById(input.modelId);
  const mode = entry?.modes.find(candidate => candidate.mode === input.mode);
  if (!entry || !mode || !['t2i', 'i2i'].includes(input.mode)
    || !(mode.ui.resolution ?? entry.engine.resolutions).some(value => value === input.resolution)
    || input.audio || input.voiceControl || input.hdr || input.exrExport || input.hasVideoInput
    || [input.durationOption, input.inputVideoDurationSec, input.inputAudioDurationSec,
      input.inheritedDurationSec, input.referenceTokenBudget].some(value => value !== undefined)) return null;
  try {
    const settings = normalizeGptImage26Settings({ resolution: input.resolution, quality: input.quality, complexity: input.complexity,
      numImages: input.durationSec, customImageSize: input.customImageSize } as Parameters<typeof normalizeGptImage26Settings>[0]);
    const size = gptImage26PixelSize(settings.resolution, settings.customImageSize);
    if (input.aspectRatio !== undefined && input.aspectRatio !== 'auto'
      && (!size || !gptImage26SizeMatchesRatio(size, input.aspectRatio))) return null;
    return buildManualTariffCoverageScenario({ engine: entry.engine, mode: mode.mode, resolution: settings.resolution,
      customImageSize: settings.customImageSize, durationSec: settings.numImages, quality: settings.quality, complexity: settings.complexity,
      referenceImageCount: input.referenceImageCount ?? (input.mode === 'i2i' ? 1 : 0),
      ...(input.aspectRatio !== undefined ? { aspectRatio: input.aspectRatio } : {}) }, `${input.modelId}:${input.mode}:raster`);
  } catch { return null; }
}

function resolveHappyWanPublicScenario(input: PublicModelQuoteInput): ManualTariffCoverageScenario | null {
  const entry = getFalEngineById(input.modelId);
  const mode = entry?.modes.find(candidate => candidate.mode === input.mode);
  if (!entry || !mode || !mode.ui.resolution?.some(resolution => resolution === input.resolution)) return null;
  if (input.aspectRatio !== undefined && !mode.ui.aspectRatio?.some(ratio => ratio === input.aspectRatio)) return null;
  if (input.operation !== undefined || input.durationOption !== undefined || input.quality !== undefined
    || input.inputAudioDurationSec !== undefined || input.referenceTokenBudget !== undefined
    || input.customImageSize !== undefined || input.voiceControl || input.hdr || input.exrExport) return null;
  if (input.inheritedDurationSec !== undefined &&
    (input.mode !== 'v2v' || input.inheritedDurationSec !== input.durationSec)) return null;
  const maxImages = input.mode === 't2v' ? 0 : input.mode === 'i2v' ? 2 : HAPPYWAN_REFERENCE_LIMITS.image;
  if (input.referenceImageCount !== undefined && (!Number.isSafeInteger(input.referenceImageCount)
    || input.referenceImageCount < 0 || input.referenceImageCount > maxImages)) return null;

  try {
    return buildManualTariffCoverageScenario({
      engine: entry.engine, mode: mode.mode, resolution: input.resolution, durationSec: input.durationSec,
      aspectRatio: input.aspectRatio, inputVideoDurationSec: input.inputVideoDurationSec,
      hasVideoInput: input.hasVideoInput, referenceImageCount: input.referenceImageCount,
      ...(input.audio === undefined ? {} : { addons: { audio: input.audio } }),
    }, `${entry.id}:${mode.mode}:${input.resolution}`);
  } catch {
    return null;
  }
}

// A draft conversion must first resolve its owned source on the server. Public
// estimates only select a direct video, including the equivalent 1080p price.
const klingV45QuoteFields = new Set([
  'modelId', 'mode', 'durationSec', 'resolution', 'aspectRatio', 'referenceImageCount', 'audio', 'quantity', 'hasVideoInput',
]);

function resolveKlingV45PublicScenario(input: PublicModelQuoteInput): ManualTariffCoverageScenario | null {
  const engine = getFalEngineById(input.modelId)?.engine;
  const { mode, resolution, durationSec, aspectRatio } = input;
  if (!engine || (mode !== 't2v' && mode !== 'i2v') || (input.audio !== undefined && input.audio !== true)
    || input.hasVideoInput || Object.entries(input).some(([key, value]) => value !== undefined && !klingV45QuoteFields.has(key))) return null;
  const inputImageCount = input.referenceImageCount ?? (mode === 'i2v' ? 1 : 0);
  if (mode === 'i2v' && (inputImageCount < 1 || aspectRatio !== undefined)) return null;
  try {
    return buildManualTariffCoverageScenario({
      engine, mode, resolution, durationSec, aspectRatio, inputImageCount, hasVideoInput: false, addons: { audio: true },
    }, `${engine.id}:${mode}:${resolution}`);
  } catch { return null; }
}

/** Public quoting accepts only catalog-supported exact scenarios and public model identities. */
export function resolvePublicModelScenario(input: PublicModelQuoteInput): ManualTariffCoverageScenario | null {
  const model = getRuntimeModelById(input.modelId);
  if (!model || !model.publication.app.published ||
      !(model.publication.pricing.published || model.publication.model.published) ||
      !Number.isFinite(input.durationSec) || (input.operation !== 'kling-edit' && !(isHappyWanEngineId(input.modelId) && input.mode === 'v2v')
        && !ltx25AudioTariffBounds(input.modelId, input.mode)
        && !(supportsOmniTariffMedia(input.modelId, input.mode) && input.mode !== 'extend') && !Number.isInteger(input.durationSec))
      || input.durationSec < 1 || (openTariffQuantityKey(input.modelId, input.mode) === 'durationSec'
        ? !Number.isSafeInteger(input.durationSec) : input.durationSec > 120) ||
      !input.mode || !input.resolution || (input.quantity ?? 1) !== 1) return null;
  if (input.workflowStep !== undefined) {
    if (input.workflowStep !== 'draft' || input.resolution !== '480p' || input.operation ||
      !supportsSeedanceDraftSetup({ engineId: model.id, mode: input.mode, iterations: input.quantity ?? 1,
        aspectRatio: input.aspectRatio ?? 'auto' })) return null;
    const { workflowStep, ...dimensions } = input;
    const base = resolvePublicModelScenario(dimensions);
    return base && buildManualTariffCoverageScenario({ ...base.context, workflowStep }, 'seedance-2-5:draft');
  }
  if (input.complexity !== undefined && !isGptImage26EngineId(model.id)) return null;
  if (input.enableWebSearch !== undefined) {
    const schema = getFalEngineById(model.id)?.engine.inputSchema;
    const allowed = [...(schema?.required ?? []), ...(schema?.optional ?? [])].some(field =>
      field.id === 'enable_web_search' && field.type === 'boolean' &&
      (!field.modes?.length || field.modes.some(mode => mode === input.mode)));
    if (!allowed || typeof input.enableWebSearch !== 'boolean') return null;
  }
  // Older Seedance templates enumerate reference images starting at one. A video
  // (or a supported audio reference) can be the sole input. 2.6 has its own grid.
  const mediaOnly = input.mode === 'ref2v' && input.referenceImageCount === 0 &&
    isUnifiedSeedanceEngineId(model.id) && !isSeedance26EngineId(model.id);
  if (input.referenceAudioCount !== undefined && (!mediaOnly || !isSeedance25EngineId(model.id)
      || !Number.isSafeInteger(input.referenceAudioCount) || input.referenceAudioCount < 1
      || input.referenceAudioCount > seedanceModelArkReferenceLimits(model.id).audio)) return null;
  if (mediaOnly && !(input.hasVideoInput && (input.inputVideoDurationSec ?? 0) > 0) && !input.referenceAudioCount) return null;
  if (isHappyWanEngineId(model.id)) return resolveHappyWanPublicScenario(input);
  if (model.id === 'kling-v4-5-preview') return resolveKlingV45PublicScenario(input);
  if (input.referenceImageCount !== undefined && (!Number.isSafeInteger(input.referenceImageCount)
    || input.referenceImageCount < 0 || input.referenceImageCount > 32)) return null;
  if (input.operation !== undefined) {
    if (input.operation !== 'kling-edit' || input.mode !== 'v2v' || input.hasVideoInput !== true ||
      input.inputVideoDurationSec !== input.durationSec || input.aspectRatio !== undefined ||
      input.durationOption !== undefined || input.audio !== undefined || input.quality !== undefined ||
      input.inputAudioDurationSec !== undefined || input.inheritedDurationSec !== undefined ||
      input.referenceTokenBudget !== undefined || input.customImageSize !== undefined ||
      input.voiceControl || input.hdr || input.exrExport || (input.referenceImageCount ?? 0) > 4) return null;
    const template = videoOperationTariffContexts({ modelId: model.id, mode: input.mode })
      .find(context => context.operation === input.operation && context.resolution === input.resolution);
    if (!template) return null;
    const { minimum, maximum } = operationContinuousTariffBounds(template);
    if (input.durationSec < minimum || input.durationSec > maximum) return null;
    return buildManualTariffCoverageScenario({ ...template, durationSec: input.durationSec,
      inputVideoDurationSec: input.durationSec, referenceImageCount: input.referenceImageCount ?? 0 }, 'kling-edit');
  }
  if (isNewSeedreamEngineId(model.id)) {
    const entry = getFalEngineById(model.id);
    const mode = entry?.modes.find(candidate => candidate.mode === input.mode)?.mode;
    if (!entry || (mode !== 't2i' && mode !== 'i2i') || input.durationSec !== 1
      || input.customImageSize !== undefined || input.durationOption !== undefined
      || input.audio === true || input.voiceControl === true || input.hdr === true || input.exrExport === true) return null;
    try {
      return buildManualTariffCoverageScenario({ engine: entry.engine, mode, durationSec: 1,
        resolution: input.resolution, aspectRatio: input.aspectRatio ?? 'auto',
        inputImageCount: input.mode === 'i2i' ? 1 : 0, referenceImageCount: input.referenceImageCount ?? 0 },
      `${model.id}:${input.mode}:${input.resolution}`);
    } catch { return null; }
  }
  if (isKlingImageV4EngineId(model.id)) {
    const engine = getFalEngineById(model.id)?.engine;
    const mode = input.mode;
    if (!engine || (mode !== 't2i' && mode !== 'i2i') || input.audio || input.voiceControl || input.hdr || input.exrExport || input.hasVideoInput
      || [input.quality, input.customImageSize, input.durationOption, input.inputVideoDurationSec, input.inputAudioDurationSec,
        input.inheritedDurationSec, input.referenceTokenBudget].some(value => value !== undefined)) return null;
    try {
      return buildManualTariffCoverageScenario({
        engine, mode, durationSec: input.durationSec, resolution: input.resolution, aspectRatio: input.aspectRatio,
        inputImageCount: input.referenceImageCount ?? (mode === 'i2i' ? 1 : 0),
      }, `${model.id}:${mode}:${input.resolution}`);
    } catch { return null; }
  }
  if (isGptImage26EngineId(model.id)) return resolveGpt26PublicScenario(input);
  if (model.id === NANO_BANANA_3_ENGINE_ID) {
    const engine = getFalEngineById(model.id)?.engine;
    const { mode, resolution } = input;
    if (!engine || (mode !== 't2i' && mode !== 'i2i') || input.durationSec !== 1 ||
        input.audio || input.voiceControl || input.hdr || input.exrExport || input.hasVideoInput ||
        [input.quality, input.customImageSize, input.durationOption, input.inputVideoDurationSec,
          input.inputAudioDurationSec, input.inheritedDurationSec, input.referenceTokenBudget].some(value => value !== undefined)) return null;
    try {
      return buildManualTariffCoverageScenario({
        engine, mode, durationSec: 1, resolution, aspectRatio: input.aspectRatio,
        referenceImageCount: input.referenceImageCount ?? (mode === 'i2i' ? 1 : 0),
      }, `${model.id}:${mode}:${resolution}`);
    } catch { return null; }
  }
  // The H3 starting frame is part of i2v. Only ref2v bills additional references.
  const h3BaseMode = model.id === 'minimax-h3' && (input.mode === 't2v' || input.mode === 'i2v');
  if (h3BaseMode && (input.hasVideoInput || input.inputVideoDurationSec !== undefined)) return null;
  const defaultReferences = h3BaseMode || isLumaAgentsImageEngineId(model.id) || model.id === 'seedream-5-0-pro' ? 0 : 1;
  const gptImage = isGptImageFamilyEngineId(model.id);
  const entry = getFalEngineById(model.id);
  const mode = entry?.modes.find(candidate => candidate.mode === input.mode);
  if (!mode || (!gptImage && input.customImageSize !== undefined)) return null;
  if (model.id === 'ltx-2-3' && (mode.mode === 'a2v' || mode.mode === 'extend'))
    return ltx23SourceScenario(input, supportedScenarios(model.id, input.mode));
  // Historical tariff coverage must not reopen unsupported provider durations.
  if (model.id === 'luma-ray-3-2' && mode.mode === 'reframe' && ![5, 10].includes(input.durationSec)) return null;
  if (isSeedance25EngineId(entry!.id) && mode.mode === 'v2v'
    && !getBytePlusSeedanceModeResolutions(entry!.id, mode.mode, mode.ui.resolution ?? entry!.engine.resolutions,
      resolveBytePlusTransport(entry!.id, mode.mode))
      .some((resolution) => resolution.toLowerCase() === input.resolution.toLowerCase())) return null;
  const automaticDuration = mode.ui.duration && 'options' in mode.ui.duration && mode.ui.duration.options.includes('auto');
  if ([input.hdr, input.exrExport].some(value => value !== undefined && typeof value !== 'boolean')
    || (input.exrExport && !input.hdr)
    || ((input.hdr || input.exrExport) && (entry!.id !== 'luma-ray-3-2' || !['t2v', 'i2v', 'v2v'].includes(input.mode)))) return null;
  if (input.durationOption !== undefined && (input.durationOption !== 'auto' || !automaticDuration)) return null;
  if (automaticDuration && input.durationOption !== 'auto' && mode.ui.duration && 'options' in mode.ui.duration
    && !mode.ui.duration.options.some(value => numericTariffDuration(value) === input.durationSec)) return null;
  let billedDuration = input.durationSec;
  const inheritsEditSource = mode.mode === 'v2v' && (isSeedance26EngineId(entry!.id) ||
    (isSeedance25EngineId(entry!.id) && resolveSeedance25ModeAvailability(entry!.engine, mode.mode)?.inheritsSourceVideo === true));
  if (inheritsEditSource) {
    if (typeof input.inputVideoDurationSec !== 'number' || !Number.isFinite(input.inputVideoDurationSec)
      || input.inputVideoDurationSec < 4 || input.inputVideoDurationSec > 30) return null;
    billedDuration = Math.ceil(input.inputVideoDurationSec);
  }
  if (input.durationOption === 'auto') {
    try { billedDuration = buildBillingPricingFacts({ engine: entry!.engine, mode: mode.mode, durationSec: input.durationSec,
      resolution: input.resolution, aspectRatio: input.aspectRatio, hasVideoInput: input.hasVideoInput,
      durationOption: 'auto' }, entry!.engine.pricingDetails, 'USD').facts.quantity; }
    catch { return null; }
  }
  const aspects = mode.ui.aspectRatio?.length ? mode.ui.aspectRatio : entry!.engine.aspectRatios;
  if (input.aspectRatio !== undefined && !aspects.includes(input.aspectRatio)) return null;
  const tokenPricing = isSeedance2TokenPricing(entry!.engine.pricingDetails) ? entry!.engine.pricingDetails : null;
  if (input.voiceControl !== undefined && typeof input.voiceControl !== 'boolean') return null;
  const pricingEngine = applyEngineVariantPricing(entry!.engine, mode.mode);
  if (input.voiceControl && !pricingEngine.pricingDetails?.addons?.voice_control) return null;
  const audio = input.voiceControl ? true : input.audio;
  const referenceCounts = h3BaseMode ? [0] : manualTariffReferenceCounts(entry!, mode.mode).values;
  if (!mediaOnly && input.referenceImageCount !== undefined && !referenceCounts.includes(input.referenceImageCount)
    && !(referenceCounts.includes(undefined) && input.referenceImageCount === 1)) return null;
  if (input.hasVideoInput !== undefined && typeof input.hasVideoInput !== 'boolean') return null;
  const hasVideoInput = input.hasVideoInput ?? (['v2v', 'extend'].includes(input.mode) || (input.inputVideoDurationSec ?? 0) > 0);
  const klingV4 = isKlingV4SubjectEngineId(model.id);
  const klingVideoSource = klingV4 && hasVideoInput;
  if (klingV4) {
    // With no source video, an explicit zero would price a reference request with no media.
    if (input.mode === 'ref2v' && !hasVideoInput && input.referenceImageCount === 0) return null;
    if (input.inheritedDurationSec !== undefined || (input.mode === 'v2v' && !hasVideoInput)) return null;
    if (klingVideoSource && (!['ref2v', 'v2v'].includes(input.mode) || input.inputVideoDurationSec === undefined)) return null;
    if (!hasVideoInput && (input.inputVideoDurationSec !== undefined
      || (input.mode === 'ref2v' && input.hasVideoInput !== false))) return null;
  }
  const videoAllowed = [...(entry!.engine.inputSchema?.required ?? []), ...(entry!.engine.inputSchema?.optional ?? [])]
    .some(field => field.type === 'video' && (!field.modes || field.modes.includes(mode.mode)));
  if (tokenPricing && hasVideoInput && !videoAllowed && !['v2v', 'extend'].includes(input.mode)) return null;
  if (tokenPricing && input.inputVideoDurationSec !== undefined && (!hasVideoInput
    || !Number.isFinite(input.inputVideoDurationSec) || input.inputVideoDurationSec <= 0
    || input.inputVideoDurationSec > (seedanceInputTariffMaximum(model.id) ?? 15))) return null;
  const seedanceInput = supportsSeedanceInputTariff(model.id, input.mode, hasVideoInput ? 'video_input' : undefined);
  if (seedanceInput && input.inputVideoDurationSec === undefined) return null;
  let requestedAspect = input.aspectRatio;
  try {
    if (tokenPricing && requestedAspect !== undefined) requestedAspect = resolveSeedance2TariffAspectRatio(tokenPricing, input.resolution, requestedAspect);
  } catch { return null; }
  const size = gptImage ? resolvePublicGptImageQuoteSize(input.resolution, input.customImageSize) : null;
  if (gptImage && (!size || !(mode.ui.resolution ?? entry!.engine.resolutions)
      .some(value => value.toLowerCase() === input.resolution.toLowerCase()) ||
      (input.aspectRatio !== undefined && !(mode.ui.aspectRatio ?? entry!.engine.aspectRatios).includes(input.aspectRatio)))) return null;
  const resolution = size?.billingKey ?? input.resolution;
  const wanInputDuration = supportsWan3TariffInputDuration(model.id, input.mode);
  const openKey = openTariffQuantityKey(model.id, input.mode);
  if (openKey === 'referenceTokenBudget' && (!Number.isSafeInteger(input.referenceTokenBudget) || input.referenceTokenBudget! < 0)) return null;
  const ltxAudioDuration = Boolean(ltx25AudioTariffBounds(model.id, input.mode));
  const omniMedia = supportsOmniTariffMedia(model.id, input.mode);
  const omniInherits = omniMedia && input.mode !== 'extend';
  const omniInherited = input.inheritedDurationSec ?? (input.mode === 'v2v' ? input.inputVideoDurationSec : undefined);
  if (input.inheritedDurationSec !== undefined && !omniInherits) return null;
  if (omniMedia && ((input.mode !== 'retake' && input.inputVideoDurationSec === undefined)
    || !Number.isFinite(input.inputVideoDurationSec ?? 0) || (input.inputVideoDurationSec ?? 0) < 0 || (input.inputVideoDurationSec ?? 0) > 10
    || (input.mode !== 'retake' && (input.inputVideoDurationSec ?? 0) <= 0)
    || (input.mode === 'retake' && (input.inputVideoDurationSec ?? 0) !== 0)
    || (input.mode === 'v2v' && omniInherited !== input.inputVideoDurationSec)
    || (omniInherits && (!Number.isFinite(omniInherited) || omniInherited! < 3 || omniInherited! > 10)))) return null;
  if (ltxAudioDuration) {
    try { validateLtx25AudioTariffDuration(model.id, input.mode, input.inputAudioDurationSec ?? NaN); }
    catch { return null; }
  }
  if (wanInputDuration && (typeof input.inputVideoDurationSec !== 'number'
    || !Number.isFinite(input.inputVideoDurationSec) || input.inputVideoDurationSec < 0
    || (input.mode !== 'ref2v' && input.inputVideoDurationSec === 0))) {
    if (!(input.mode === 'ref2v' && input.inputVideoDurationSec === undefined)) return null;
  }
  // Match a supported template only. Rebuild the selector with the actual
  // reference count before resolving any customer tariff.
  const coverageImageCount = mediaOnly ? 1 : input.referenceImageCount ?? defaultReferences;
  const candidates = supportedScenarios(model.id, input.mode).filter((scenario) =>
    scenario.selector.mode === input.mode &&
    scenario.selector.operation !== 'kling-edit' &&
    scenario.selector.resolution.toLowerCase() === resolution.toLowerCase() &&
    (openKey === 'durationSec' || ltxAudioDuration || omniInherits || scenario.selector.durationSec === String(billedDuration)) &&
    (scenario.selector.referenceImageCount === undefined
      ? scenario.selector.inputImageCount === undefined || input.mode !== 'ref2v'
        || scenario.selector.inputImageCount === String(coverageImageCount)
      : scenario.selector.referenceImageCount === String(coverageImageCount)) &&
    (!(tokenPricing || klingV4) || scenario.selector.billingInputType === (hasVideoInput ? 'video_input' : 'no_video_input')) &&
    !scenario.context.loop &&
    (audio === undefined || scenario.selector.audio === undefined || scenario.selector.audio === String(audio)) &&
    (scenario.selector.voiceControl === 'true') === Boolean(input.voiceControl) &&
    (scenario.selector.hdr === 'true') === Boolean(input.hdr) &&
    (scenario.selector.exrExport === 'true') === Boolean(input.exrExport) &&
    (gptImage || scenario.selector.aspectRatio === undefined || input.aspectRatio === undefined || scenario.selector.aspectRatio === requestedAspect) &&
    (input.quality === undefined || scenario.selector.quality === input.quality) &&
    (wanInputDuration || omniMedia || tokenPricing || klingVideoSource || input.inputVideoDurationSec === undefined || scenario.selector.inputVideoDurationSec === String(input.inputVideoDurationSec)) &&
    (ltxAudioDuration || input.inputAudioDurationSec === undefined || scenario.selector.inputAudioDurationSec === String(input.inputAudioDurationSec)) &&
    (openKey === 'referenceTokenBudget' || input.referenceTokenBudget === undefined || scenario.selector.referenceTokenBudget === String(input.referenceTokenBudget))
  );
  if (!candidates.length) return null;
  if (candidates.some((scenario) =>
    (scenario.selector.inputVideoDurationSec && input.inputVideoDurationSec === undefined && !((wanInputDuration && input.mode === 'ref2v') || (omniMedia && input.mode === 'retake'))) ||
    (scenario.selector.inputAudioDurationSec && input.inputAudioDurationSec === undefined) ||
    (scenario.selector.referenceTokenBudget && input.referenceTokenBudget === undefined))) return null;
  const defaultAspect = tokenPricing?.tokenPricing.defaultAspectRatio ?? catalogDefault(model.id, input.mode, 'aspect_ratio') ?? '16:9';
  const defaultQuality = catalogDefault(model.id, input.mode, 'quality');
  let selected = candidates.sort((left, right) => {
    const score = (scenario: ManualTariffCoverageScenario) =>
      (input.aspectRatio === undefined && scenario.selector.aspectRatio !== defaultAspect ? 4 : 0) +
      (input.quality === undefined && defaultQuality && scenario.selector.quality !== defaultQuality ? 2 : 0) +
      (input.audio === undefined && scenario.selector.audio === 'true' ? 1 : 0);
    return score(left) - score(right) || left.id.localeCompare(right.id);
  })[0] ?? null;
  if (selected && input.durationOption === 'auto') selected = { ...selected, context: { ...selected.context,
    durationSec: input.durationSec, durationOption: 'auto' } };
  if (selected && input.aspectRatio !== undefined) selected = { ...selected, context: { ...selected.context, aspectRatio: input.aspectRatio } };
  if (selected && audio !== undefined) {
    const addons = Object.fromEntries(Object.entries(selected.context.addons ?? {})
      .filter(([key]) => !['audio', 'audio_off', 'voice_control'].includes(key)));
    selected = { ...selected, context: { ...selected.context, addons: { ...addons, audio,
      ...buildEngineAddonInput(pricingEngine, { audioEnabled: audio, voiceControl: input.voiceControl }) } } };
  }
  if (selected && (input.referenceImageCount !== undefined || tokenPricing)) selected = { ...selected, context: { ...selected.context,
    ...(input.referenceImageCount !== undefined ? { referenceImageCount: input.referenceImageCount,
      ...(input.mode === 'ref2v' ? { inputImageCount: input.referenceImageCount } : {}) } : {}),
    ...(tokenPricing ? { hasVideoInput, ...(input.inputVideoDurationSec !== undefined ? { inputVideoDurationSec: input.inputVideoDurationSec } : {}) } : {}) } };
  if (selected && input.enableWebSearch) {
    selected = buildManualTariffCoverageScenario({
      ...selected.context,
      enableWebSearch: true,
      addons: { ...selected.context.addons, enable_web_search: true },
    }, selected.capabilityKey);
  }
  if (selected && mediaOnly) selected = buildManualTariffCoverageScenario(selected.context, selected.capabilityKey);
  if (selected && wanInputDuration) {
    try { return withWan3TariffInputDuration(selected, input.inputVideoDurationSec ?? 0); }
    catch { return null; }
  }
  if (selected && seedanceInput) {
    try { return withSeedanceTariffInputDuration(selected, input.inputVideoDurationSec!); }
    catch { return null; }
  }
  if (selected && klingVideoSource) {
    try { return withKlingV4TariffInput(selected, input.inputVideoDurationSec!); }
    catch { return null; }
  }
  if (selected && openKey) {
    try { return withOpenTariffQuantity(selected, openKey === 'durationSec' ? input.durationSec : input.referenceTokenBudget!); }
    catch { return null; }
  }
  if (selected && ltxAudioDuration) {
    try { return withLtx25AudioTariffDuration(selected, input.inputAudioDurationSec!); }
    catch { return null; }
  }
  if (selected && omniMedia) {
    try { return withOmniTariffMedia(selected, { inputVideoDurationSec: input.inputVideoDurationSec ?? 0,
      ...(omniInherits ? { inheritedDurationSec: omniInherited } : {}) }); }
    catch { return null; }
  }
  if (!selected || !size) return selected;
  return { ...selected, context: { ...selected.context, resolution: input.resolution,
    customImageSize: size.customImageSize, ...(input.aspectRatio !== undefined ? { aspectRatio: input.aspectRatio } : {}) } };
}

export async function quotePublicModelScenario(
  input: PublicModelQuoteInput,
  quote: (scenario: ManualTariffCoverageScenario) => Promise<PricingSnapshot> = quoteWithVerifiedPolicy,
): Promise<PublicModelQuote> {
  const entry = getFalEngineById(input.modelId);
  const mode = entry?.modes.find((candidate) => candidate.mode === input.mode)?.mode;
  if ((entry && isSeedance25EngineId(entry.id)) && mode === 'v2v'
    && resolveSeedance25ModeAvailability(entry.engine, mode)?.available === false) return { status: 'unavailable' };
  const scenario = resolvePublicModelScenario(input);
  if (!scenario) return { status: 'unavailable' };
  try {
    const snapshot = await quote(scenario);
    if ((snapshot.meta?.workflowStep ?? undefined) !== input.workflowStep) return { status: 'unavailable' };
    if (input.complexity !== undefined && scenario.context.complexity !== input.complexity) return { status: 'unavailable' };
    if (input.enableWebSearch && !scenario.context.addons?.enable_web_search) return { status: 'unavailable' };
    if (!Number.isSafeInteger(snapshot.totalCents) || snapshot.totalCents < 0 || !snapshot.currency) {
      return { status: 'unavailable' };
    }
    const revision = createHash('sha256').update(JSON.stringify({ scenarioId: scenario.id,
      amountCents: snapshot.totalCents, currency: snapshot.currency,
      tariffRevision: snapshot.meta?.customerTariffRevision ?? null,
      policy: snapshot.meta?.pricingPolicy ?? null })).digest('hex').slice(0, 20);
    const seconds = Number(scenario.selector.durationSec);
    const inheritsEditSource = entry && mode === 'v2v' && (isSeedance26EngineId(entry.id) ||
      (isSeedance25EngineId(entry.id) && resolveSeedance25ModeAvailability(entry.engine, mode)?.inheritsSourceVideo === true));
    const automatic = snapshot.meta?.seedanceAutomaticPricing as { durationRange?: { min: number; max: number }; billedDurationSec?: number } | undefined;
    const quantityLabel = ltx23SourceLabel(input, seconds) ?? (input.operation === 'kling-edit' ? `${input.inputVideoDurationSec}s source` : automatic?.durationRange
      ? `Auto (${automatic.durationRange.min}–${automatic.durationRange.max}s) · ${automatic.billedDurationSec}s price bracket`
      : getFalEngineById(input.modelId)?.category === 'image'
      ? `${seconds} image${seconds === 1 ? '' : 's'}` : inheritsEditSource
        ? `${scenario.context.inputVideoDurationSec}s source · ${seconds}s price bracket · source format`
        : `${seconds}s${ltx25AudioTariffBounds(input.modelId, input.mode) ? ' source audio' : ''}`);
    const sourceLabel = !inheritsEditSource && ((isKlingV4SubjectEngineId(scenario.modelId) && scenario.context.hasVideoInput)
      || supportsWan3TariffInputDuration(scenario.modelId, scenario.selector.mode)
      || (isHappyWanEngineId(scenario.modelId) && Number(scenario.context.inputVideoDurationSec) > 0)
      || supportsSeedanceInputTariff(scenario.modelId, scenario.selector.mode, scenario.selector.billingInputType))
      ? ` output + ${scenario.context.inputVideoDurationSec}s input` : '';
    const outputEstimateLabel = snapshot.meta?.providerCostKind === 'conservative-list-output-bound'
      ? ' · conservative automatic-output estimate' : '';
    return { status: 'exact', amountCents: snapshot.totalCents, currency: snapshot.currency,
      ...(input.operation ? {operation:input.operation} : {}),
      ...(input.workflowStep ? { workflowStep: input.workflowStep } : {}),
      ...(input.enableWebSearch || input.complexity !== undefined ? { modelSettingsVersion: 1 as const } : {}),
      revision, scenarioLabel: `${input.mode} · ${quantityLabel}${sourceLabel} · ${input.resolution}${outputEstimateLabel}` };
  } catch {
    return { status: 'unavailable' };
  }
}
