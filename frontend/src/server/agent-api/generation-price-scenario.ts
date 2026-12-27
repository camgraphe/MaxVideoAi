import { isGptImage26EngineId } from '@/lib/image/gptImage26';
import { getDefaultResolution } from '@/lib/image/inputSchema';
import { studioGpt26Resolution } from '@/lib/studio/image-defaults';
import { editOutputSeconds, editSourceAspect } from '@/lib/video-edit-output-defaults';
import { videoResolutionHeight } from '@/lib/video-resolution-height';
import { videoInheritsSourceFraming } from '@/lib/video-workflow-capabilities';
import { resolveActiveVideoInputField } from '@/lib/video-input-schema';
import { resolveVideoOperationEngine } from '@/lib/video-operation';
import { customerDisplayPrice } from '@/lib/customer-price-presentation';
import { recordedGenerationOutputDuration, recordedGenerationSourceVideoOutput } from '@/lib/generation-output-duration';
import { isImageToVideoWithoutReferences } from '@/lib/video-image-intent';
import type { Mode } from '@/types/engines';
import { AgentApiError, type AgentApiErrorCode } from './errors';
import type { GenerationActor } from './generation-actor';
import { GenerationCapabilityError, validateCanonicalGenerationCapabilities } from './generation-capability-validation';
import { GenerationNormalizationError, klingV45GenerationDefaults, normalizeGenerationRequest, orderedGenerationReferenceRole } from './generation-normalization';
import { readGenerationPricing, GenerationPriceLookupError, type GenerationPricingReadDependencies } from './generation-pricing-read';
import type { GenerationPriceComparisonInput, GenerationPriceOption } from './generation-price-comparison';
import type { CanonicalGenerationRequest } from './generation-types';
import type { AgentPublicGenerationEngine } from './model-catalog';
import { projectAgentModelModeDetails } from './model-details';
import { getAgentModelEditorialSummary } from './model-editorial-policy';
import { getAgentModelGuidance } from './model-guidance';
import type { createComparisonReferenceChecks } from './comparison-reference-checks';
import type { ResolvedReference } from './reference-types';

export function comparisonEngine(candidate: AgentPublicGenerationEngine, input: GenerationPriceComparisonInput) {
  const sourceEdit = input.studioEdit && input.mode === 'v2v' && input.references.some(ref => ref.role === 'source');
  const operation = input.operation ?? (sourceEdit
    ? candidate.engine.operationCaps?.['kling-edit']?.operation : undefined);
  if (!operation) return { candidate, operation };
  const engine = resolveVideoOperationEngine(candidate.engine, input.mode as Mode, operation);
  return { candidate: {...candidate, engine, modeCaps: {...candidate.modeCaps, ...engine.modeCaps}}, operation };
}

function defaultAspectRatio(
  values: readonly string[],
  references: readonly ResolvedReference[],
): string | undefined {
  const image = references.find(
    (ref) => ref.mediaKind === "image" && ref.width && ref.height,
  );
  const ratio = image?.width && image.height ? image.width / image.height : 1;
  return values
    .filter((value) => /^\d+:\d+$/.test(value))
    .sort((a, b) => {
      const numeric = (value: string) => {
        const [w, h] = value.split(":").map(Number);
        return w / h;
      };
      return (
        Math.abs(Math.log(numeric(a) / ratio)) -
        Math.abs(Math.log(numeric(b) / ratio))
      );
    })[0];
}

type Scenario = {
  candidate: AgentPublicGenerationEngine;
  settings: CanonicalGenerationRequest['settings'];
  baseline: boolean;
};

type ScenarioFailure = {
  code: AgentApiErrorCode;
  incompatible: boolean;
  priceLookup: boolean;
  validation?: { field: string; reason: string };
};

function scenarioFailure(error: unknown, validated: boolean): ScenarioFailure {
  if (error instanceof GenerationCapabilityError) {
    const code = error.kind === 'reference_required' ? 'REFERENCE_REQUIRED'
      : error.kind === 'reference_invalid' ? 'REFERENCE_INVALID' : 'PARAMETER_INVALID';
    // Only canonical field names and fixed reasons are safe in public diagnostics.
    const fields = ['mode','prompt','references','outputCount','durationSec','resolution','aspectRatio','audio','fps','loop','exrExport'];
    const field = fields.includes(error.field) ? error.field : 'settings';
    return {code, incompatible: true, priceLookup: false, validation: {field, reason: error.referenceFailure ?? error.kind}};
  }
  if (error instanceof GenerationNormalizationError) return {code: 'PARAMETER_INVALID', incompatible: true, priceLookup: false};
  if (!(error instanceof AgentApiError)) throw error;
  return {code: error.code, priceLookup: error instanceof GenerationPriceLookupError,
    ...(!validated && error.code === 'REFERENCE_INVALID'
      ? {validation:{field:'references',reason:'reference_invalid'}} : {}),
    incompatible: !validated && !error.retryable && ['PARAMETER_INVALID','REFERENCE_INVALID','REFERENCE_REQUIRED'].includes(error.code)};
}

export { videoResolutionHeight };

/** One primary and its independently verified variants for each currency. */
function resolutionOptionsByCurrency(prices: GenerationPriceOption[]): GenerationPriceOption[] {
  const groups = new Map<string, GenerationPriceOption[]>();
  for (const option of prices) {
    const group = groups.get(option.price.currency);
    if (group) group.push(option);
    else groups.set(option.price.currency, [option]);
  }
  return Array.from(groups.values(), group => {
    group.sort((a, b) => a.price.amountCents - b.price.amountCents
      || videoResolutionHeight(b.settings.resolution) - videoResolutionHeight(a.settings.resolution));
    const [primary, ...alternatives] = group;
    if (alternatives.length) primary.resolutionOptions = alternatives.map(option => ({
      resolution: String(option.settings.resolution), price: option.price,
    }));
    return primary;
  });
}

export async function priceComparisonScenario(
  scenario: Scenario, input: GenerationPriceComparisonInput, base: CanonicalGenerationRequest,
  referencesFor: ReturnType<typeof createComparisonReferenceChecks>, actor: GenerationActor, estimatedAt: string, deps: GenerationPricingReadDependencies,
): Promise<{options: GenerationPriceOption[]} | {failure: ScenarioFailure}> {
  const modelId = scenario.candidate.engine.id;
  try {
    const { candidate, operation } = comparisonEngine(scenario.candidate, input);
    const details = projectAgentModelModeDetails(candidate, base.mode, false);
    const settings = { ...scenario.settings };
    const defaultedSettings: string[] = [];
    if (settings.audio !== undefined && details.audio !== "optional") {
      if (settings.audio !== (details.audio === "always_generated"))
        throw new GenerationCapabilityError("audio");
      delete settings.audio;
    }
    const references = await referencesFor(modelId, operation);
    const defaults: Record<string, unknown> = {
      resolution: details.resolutions.find(
        (value) => value !== "auto" && value !== "custom",
      ),
      aspectRatio: defaultAspectRatio(details.aspectRatios, references),
      ...klingV45GenerationDefaults(modelId, base.mode),
    };
    // An initial OAuth comparison can include both source-timed and requested-length
    // edits. Use the same disclosed defaults as Studio, never replacing explicit settings.
    if (base.mode === 'v2v' && (input.studioEdit || (actor.authMethod === 'oauth' && !scenario.baseline
      // Like validateVideoModeCaps, preserve Kling 4's optional source timing.
      && modelId !== 'kling-v4' && details.durationPolicy === 'requested'
      && settings.durationSec === undefined && settings.durationOption === undefined
      && references.some(ref => ref.role === 'source' && ref.mediaKind === 'video')))) {
      const source = references.find(ref => ref.role === 'source' && ref.mediaKind === 'video');
      defaults.aspectRatio = videoInheritsSourceFraming(candidate.engine, 'v2v') ? undefined :
        editSourceAspect(details.aspectRatios, source?.width ?? null, source?.height ?? null);
      if (details.durationPolicy === 'requested') {
        // The pricing resolver retains the exact measured input duration.
        const duration = candidate.modeCaps.v2v?.duration;
        defaults.durationSec = editOutputSeconds(duration, candidate.engine.maxDurationSec, source?.durationSec ?? null);
      }
    }
    for (const setting of details.settings) {
      if (
        ["imageWidth", "imageHeight"].includes(setting.key) &&
        (settings.resolution ?? defaults.resolution) !== "custom"
      )
        continue;
      if (setting.default !== null)
        defaults[setting.key] = setting.default;
    }
    const studioRecommendation=actor.authMethod==='studio-session' && input.modelOrder==='recommended';
    if (!scenario.baseline && (input.modelOrder === 'lowest_price' || studioRecommendation) && base.surface === 'video') {
      const field = (candidateFieldIds: string[]) => resolveActiveVideoInputField({
        inputSchema: candidate.engine.inputSchema, mode: base.mode as Mode, candidateFieldIds,
      })?.default;
      if (details.audio === 'optional') {
        const audio = field(['generate_audio', 'audio']);
        // Bind a concrete sound setting for comparison, including the native control's default.
        if (typeof audio === 'boolean') defaults.audio = audio;
        else if (!studioRecommendation) defaults.audio = true;
      }
      const fps = Number(field(['fps']));
      if (!studioRecommendation) {
        if (details.fps.includes(fps)) defaults.fps = fps;
        else if (details.fps.length === 1) defaults.fps = details.fps[0];
      }
    }
    if (actor.authMethod === 'studio-session' && (base.mode === 't2i' || base.mode === 'i2i') && isGptImage26EngineId(modelId)) {
      const ratio = settings.aspectRatio ?? 'auto';
      if (typeof ratio !== 'string') throw new GenerationCapabilityError('aspectRatio');
      const resolution = studioGpt26Resolution(details.resolutions, settings, ratio, getDefaultResolution(candidate.engine, base.mode));
      if (!resolution) throw new GenerationCapabilityError('resolution');
      defaults.resolution = resolution;
      delete settings.aspectRatio;
      delete defaults.aspectRatio;
    }
    for (const [key, value] of Object.entries(defaults))
      if (
        settings[key] === undefined &&
        value !== undefined &&
        value !== null
      ) {
        settings[key] = value as string | number | boolean;
        defaultedSettings.push(key);
      }

    // Named presets never relax. The original baseline keeps its historical defaulting policy.
    const explore = !scenario.baseline && base.surface === 'video' && scenario.settings.resolution === undefined;
    const ordinary = explore ? [...new Set(details.resolutions.filter(value => videoResolutionHeight(value) > 0))] : [];
    const resolutions = ordinary.length ? ordinary : [undefined];
    const prices: GenerationPriceOption[] = [];
    const failures: ScenarioFailure[] = [];
    for (const resolution of resolutions) {
      let validated = false;
      try {
        const orderedRole=orderedGenerationReferenceRole(base.mode,modelId,modelId==='minimax-h3-max'&&typeof settings.referenceOrder==='string');
        const request = normalizeGenerationRequest({
          ...base,
          ...(input.sourceJobId ? { sourceJobId: input.sourceJobId, sourceOutputId: input.sourceOutputId } : {}),
          ...(operation ? {operation}:{}),
          engineId: modelId,
          settings: resolution === undefined ? settings : { ...settings, resolution },
          references:base.references.map(reference=>{
            if(reference.role===orderedRole)return reference;
            const identity={...reference};
            delete identity.slot;
            return identity;
          }),
        });
        const candidateReferences=request.references.map(reference=>{
          const resolved=references.find(value=>reference.kind==='asset'&&value.assetId===reference.assetId&&value.role===reference.role
            &&(reference.slot===undefined||value.slot===reference.slot));
          if(!resolved)throw new AgentApiError('REFERENCE_INVALID','A selected reference could not be verified.');
          const facts={...resolved};
          if(reference.slot===undefined)delete facts.slot;
          else facts.slot=reference.slot;
          return facts;
        });
        validateCanonicalGenerationCapabilities(request,candidate,{resolvedReferences:candidateReferences});
        validated = true;
        const { pricing, pricingSnapshot } = await readGenerationPricing(
          request,
          actor,
          {
            ...deps,
            resolveGenerationReferences: async () => candidateReferences,
          },
        );
        const scalarSettings: Record<
          string,
          string | number | boolean | null
        > = {};
        for (const [key, value] of Object.entries(request.settings)) {
          if (
            value !== null &&
            !["string", "number", "boolean"].includes(typeof value)
          )
            throw new AgentApiError(
              "PARAMETER_INVALID",
              "Only simple settings can be compared.",
            );
          scalarSettings[key] = value as string | number | boolean | null;
        }
        const outputDurationSec =
          request.surface === "video"
            ? recordedGenerationOutputDuration(pricingSnapshot)
            : undefined;
        const sourceVideoOutput = request.surface === "video" ? recordedGenerationSourceVideoOutput(pricingSnapshot) : undefined;
        prices.push({
          modelId,
          modelLabel: candidate.engine.label,
          ...(request.operation ? {operation:request.operation}:{}),
          surface: request.surface,
          mode: request.mode,
          settings: scalarSettings,
          references: request.references,
          referenceCount: request.references.length,
          outputCount: 1,
          ...(outputDurationSec !== undefined ? { outputDurationSec } : {}),
          ...(sourceVideoOutput ? { sourceVideoOutput } : {}),
          audio: details.audio,
          defaultedSettings,
          editorialGuidance: getAgentModelEditorialSummary(modelId),
          bestFor: getAgentModelGuidance(modelId)?.bestFor ?? [],
          price: customerDisplayPrice(pricing.priceCents, pricing.currency),
          estimatedAt,
          quoteRequired: true,
        });
      } catch (error) {
        failures.push(scenarioFailure(error, validated));
      }
    }
    if (prices.length) return {options: resolutionOptionsByCurrency(prices)};
    // At an open resolution, one usable tier may only be waiting for its frame.
    const missingFrame = explore && actor.authMethod === 'oauth' && isImageToVideoWithoutReferences(base)
      ? failures.find(item => item.code === 'REFERENCE_REQUIRED')
      : undefined;
    // An operational failure cannot establish that the scenario is incompatible.
    const failure = failures.find(item => !item.incompatible && !item.priceLookup)
      ?? failures.find(item => item.priceLookup) ?? missingFrame ?? failures[0];
    return {failure};
  } catch (error) {
    return {failure: scenarioFailure(error, false)};
  }
}
