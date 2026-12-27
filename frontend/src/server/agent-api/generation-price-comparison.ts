import { STUDIO_DEFAULT_IMAGE_MODEL_ID } from '@/lib/studio/image-defaults';
import { isImageToVideoWithoutReferences, isVisualGuideSelection, VIDEO_FRAME_IMAGE_GUIDANCE } from '@/lib/video-image-intent';
import { getRuntimeModelById } from "@/config/model-runtime";
import { AgentApiError, type AgentApiErrorCode } from "./errors";
import {
  requireGenerationActor,
  type GenerationActor,
} from "./generation-actor";
import {createHash} from 'node:crypto';
import { generationInputCorrection, SOURCE_FRAMING_GUIDANCE, SOURCE_TIMING_GUIDANCE } from './generation-request-guidance';
import { normalizeGenerationComparisonRequest, stableJson } from "./generation-normalization";
import type {AgentPublicGenerationEngine} from './model-catalog';
import type {Mode} from '@/types/engines';
import type { CanonicalGenerationRequest } from "./generation-types";
import type { GenerationPricingReadDependencies } from "./generation-pricing-read";
import { projectAgentModelModeDetails } from "./model-details";
import {
  getAgentModelEditorialSummary,
  isAgentModelRecommendationEligible,
} from "./model-editorial-policy";
import { createComparisonReferenceChecks, type ComparisonMediaChecks } from './comparison-reference-checks';
import { comparisonEngine, priceComparisonScenario, videoResolutionHeight } from './generation-price-scenario';
import { comparableVideoPrices } from './generation-price-comparable-video';
import { getPickerRecommendations } from '@/lib/model-picker-policy';
import { currentVideoWorkflowPreferenceRank } from '@/lib/video-workflow-review';
import { resolveGenerationReferencesForActor } from "./resolve-generation-references";
import type { StudioPricingEstimate } from "@/lib/studio/conversation-pricing-contract";

export type GenerationPriceComparisonInput = Pick<
  CanonicalGenerationRequest,
  "surface" | "mode" | "prompt" | "settings" | "references" | "operation" | "sourceJobId" | "sourceOutputId"
> & {
  /** Only supply when the client asks to compare against this exact model. Repriced, never a stored amount. */
  baselineModelId?: string;
  baselineSettings?: CanonicalGenerationRequest["settings"];
  candidateModelIds?: string[];
  modelOrder?: "recommended" | "lowest_price";
  /** Internal multi-clip planning must consider complete cut costs before shortlisting. */
  includeAllModels?: true;
  /** Per-output ceiling in customer USD cents. */
  maxPriceCents?: number;
  /** Studio recommendations for an existing clip. Applied after price and capability validation. */
  studioEdit?: {preferred: readonly string[]};
};
export type GenerationPriceOption = StudioPricingEstimate & {
  modelLabel: string;
  audio: "optional" | "always_generated" | "unavailable";
  references: CanonicalGenerationRequest["references"];
  defaultedSettings: string[];
  resolutionOptions?: Array<{resolution: string; price: StudioPricingEstimate["price"]}>;
  editorialGuidance: ReturnType<typeof getAgentModelEditorialSummary>;
  bestFor: readonly string[];
  savings?: {
    baselineModelId: string;
    amountCents: number;
    percent: number;
    configurationDiffers: boolean;
  };
};
export type VideoPriceComparisonAssumptions = {
  resolution: string; aspectRatio: string | null; durationSec: number | null; audio: boolean; fps: number | null;
};
export type GenerationPriceComparison = {
  comparisonAssumptions?: VideoPriceComparisonAssumptions;
  options: GenerationPriceOption[];
  baseline: GenerationPriceOption | null;
  comparisonCurrency?: string;
  excludedCurrencies?: { modelId: string; currency: string }[];
  unavailable: { modelId: string; code: AgentApiErrorCode; baseline?: true }[];
  estimatedAt: string;
  quoteRequired: true;
};

type ComparisonCatalogScope=Pick<CanonicalGenerationRequest,'surface'|'mode'> & {operation?:CanonicalGenerationRequest['operation']|null;candidateModelIds?:readonly string[]|null;baselineModelId?:string|null};
function supportsComparisonOperation(candidate: AgentPublicGenerationEngine, input: ComparisonCatalogScope): boolean {
  return !input.operation || candidate.engine.operationCaps?.[input.operation]?.mode === input.mode;
}

function comparisonCandidates(input:ComparisonCatalogScope,catalog:readonly AgentPublicGenerationEngine[]) {
  const explicitIds=new Set([...(input.candidateModelIds??[]),...(input.baselineModelId?[input.baselineModelId]:[])]);
  return catalog.filter(candidate=>candidate.surface===input.surface&&candidate.publicModes.includes(input.mode)
    &&supportsComparisonOperation(candidate, input)
    &&(!input.candidateModelIds||explicitIds.has(candidate.engine.id))
    &&(explicitIds.has(candidate.engine.id)||isAgentModelRecommendationEligible(candidate.engine.id,getRuntimeModelById(candidate.engine.id)?.lifecycle)));
}

/** Validation depends on more than public mode details (for example prompt limits). */
export function generationComparisonCatalogFingerprint(input:ComparisonCatalogScope,catalog:readonly AgentPublicGenerationEngine[]):string {
  const models=comparisonCandidates(input,catalog).map(candidate=>({modelId:candidate.engine.id,engine:candidate.engine,modeCaps:candidate.modeCaps,publicModes:candidate.publicModes}))
    .sort((a,b)=>a.modelId.localeCompare(b.modelId));
  return createHash('sha256').update(stableJson(JSON.parse(JSON.stringify({validationPolicy:input.surface === 'video' ? 'canonical-video-delivery-tiers-v4' : 'canonical-video-references-v2',surface:input.surface,mode:input.mode,...(input.operation ? {operation:input.operation}:{}),models})))).digest('hex');
}

/** Prices only: validates actual owned references and executability through the quote's canonical read seam. */
export async function compareGenerationPrices(
  input: GenerationPriceComparisonInput,
  actor: GenerationActor,
  deps: GenerationPricingReadDependencies & { comparisonMedia?: ComparisonMediaChecks },
): Promise<GenerationPriceComparison> {
  requireGenerationActor(actor);
  if (input.maxPriceCents !== undefined && (!Number.isSafeInteger(input.maxPriceCents) || input.maxPriceCents < 0))
    throw new AgentApiError("PARAMETER_INVALID", "Use a nonnegative whole number of USD cents for maxPriceCents.");
  if (input.baselineSettings && !input.baselineModelId)
    throw new AgentApiError(
      "PARAMETER_INVALID",
      "Original settings require a baselineModelId for comparison.",
    );
  const guideIntent = actor.authMethod === 'oauth' && input.surface === 'video' && !input.operation
    && !input.baselineSettings && !input.sourceJobId && !input.sourceOutputId
    && Array.isArray(input.references) && input.references.every(ref => ref?.kind === 'asset')
    && new Set(input.references.map(ref => ref.kind === 'asset' && ref.assetId)).size === input.references.length
    && isVisualGuideSelection(input.mode, input.references.map(ref => ref.role), Object.keys(input.settings ?? {}));
  function envelope(mode: CanonicalGenerationRequest['mode'], references: CanonicalGenerationRequest['references']) {
    try {
      return normalizeGenerationComparisonRequest({
        surface: input.surface, mode, prompt: input.prompt, settings: input.settings, references,
        engineId: input.baselineModelId ?? 'comparison', outputCount: 1,
      });
    } catch (error) {
      if (actor.authMethod === 'oauth') {
        const correction = generationInputCorrection(error);
        if (correction) throw correction;
      }
      throw new AgentApiError('PARAMETER_INVALID', 'Check the mode in get_model_details. Use durationSec for requested output timing and omit it for source_video timing.');
    }
  }
  // Validate authored reference slots in the intended mode. Ownership and image kind are
  // checked before any candidate is priced. Other media keep their original typed scenario.
  let base = guideIntent
    ? envelope('ref2v', input.references.map(ref => ({ ...ref, role: 'reference' })))
    : envelope(input.mode, input.references);
  if (base.references.some((ref) => ref.kind !== 'asset'))
    throw new AgentApiError('REFERENCE_INVALID', 'Import saved owned media before comparing reference-based generation.');

  const catalog = await deps.listPublicEngines();
  const nativeGuidesOnly = guideIntent && input.references.every(ref => ref.role === 'reference')
    && (input.candidateModelIds?.length || input.baselineModelId)
    && comparisonCandidates({...input, mode: 'ref2v'}, catalog).length === 0;
  if (nativeGuidesOnly) base = envelope(input.mode, input.references);
  const resolveRefs = deps.resolveGenerationReferences ?? resolveGenerationReferencesForActor;
  // Preserve the named model's request normalization (e.g. ordered images and shot plans).
  // Ownership is common. Measurements and validation are specific to each candidate.
  const resolveOwned = (request: CanonicalGenerationRequest) => resolveRefs({ ...request, engineId: 'comparison' }, actor);
  let references = base.references.length ? await resolveOwned(base) : [];
  if (guideIntent && !nativeGuidesOnly) {
    const images = new Set(references.filter(ref => ref.mediaKind === 'image').map(ref => ref.assetId));
    const allImages = images.size === base.references.length && references.length === images.size
      && base.references.every(ref => ref.kind === 'asset' && images.has(ref.assetId));
    if (!allImages) {
      base = envelope(input.mode, input.references);
      references = await resolveOwned(base);
    }
  }
  const referencesFor = createComparisonReferenceChecks(base, actor, references, deps.comparisonMedia);
  const membership = await deps.resolveMembershipPricing(actor.userId);
  const estimatedAt = new Date().toISOString();
  const unavailable: GenerationPriceComparison["unavailable"] = [];
  const options: GenerationPriceOption[] = [];
  let originalBaseline: GenerationPriceOption | null = null;
  const explicitIds = new Set([
    ...(input.candidateModelIds ?? []),
    ...(input.baselineModelId ? [input.baselineModelId] : []),
  ]);
  for (const id of explicitIds)
    if (!catalog.some((candidate) => candidate.engine.id === id))
      unavailable.push({ modelId: id, code: "ENGINE_UNAVAILABLE" });
  const candidates = comparisonCandidates({...input,surface:base.surface,mode:base.mode},catalog);
  const scenarios = candidates.map((candidate) => ({
    candidate,
    settings: base.settings,
    baseline: false,
  }));
  if (input.baselineSettings && input.baselineModelId) {
    const candidate = catalog.find(
      (candidate) =>
        candidate.engine.id === input.baselineModelId &&
        candidate.surface === base.surface &&
        candidate.publicModes.includes(base.mode),
    );
    if (candidate && !supportsComparisonOperation(candidate, input)) {
      unavailable.push({ modelId: candidate.engine.id, code: 'PARAMETER_INVALID', baseline: true });
    } else if (candidate)
      scenarios.push({
        candidate,
        settings: input.baselineSettings,
        baseline: true,
      });
  }
  let incompatibleInputs=0;
  let failedOptionPriceLookups = 0;
  const validationFailures:{modelId:string;code:AgentApiErrorCode;field:string;reason:string}[]=[];
  const pricingDeps: GenerationPricingReadDependencies = {
    ...deps,
    listPublicEngines: async () => catalog,
    resolveMembershipPricing: async () => membership,
    comparisonCatalogRevisions: new WeakMap(),
  };
  // Each model reads its finite set of native delivery tiers sequentially, with four models in flight.
  for (let start = 0; start < scenarios.length; start += 4) {
    const batch = scenarios.slice(start, start + 4);
    const results = await Promise.all(batch.map(scenario =>
      priceComparisonScenario(scenario, input, base, referencesFor, actor, estimatedAt, pricingDeps)));
    for (const [index, result] of results.entries()) {
      const scenario = batch[index];
      if ('options' in result) {
        if (scenario.baseline) originalBaseline = result.options[0];
        else options.push(...result.options);
        continue;
      }
      const modelId = scenario.candidate.engine.id;
      const {code, incompatible, priceLookup, validation} = result.failure;
      if (incompatible) incompatibleInputs++;
      if (priceLookup && !scenario.baseline) failedOptionPriceLookups++;
      if (validation) validationFailures.push({modelId, code, ...validation});
      unavailable.push({modelId, code, ...(scenario.baseline ? {baseline: true as const} : {})});
    }
  }
  if (!options.length) {
    // An exact scenario with no match is different from malformed input. Keep
    // the single-output contract and provide live facts for a workflow decision.
    const models = candidates.flatMap(entry => {
      try {
        const { candidate } = comparisonEngine(entry, input);
        const details = projectAgentModelModeDetails(candidate, base.mode);
        const {mode,duration,durationPolicy,audio,resolutions,aspectRatios,references,referenceRequirement,settings}=details;
        return [{modelId: candidate.engine.id,mode,duration,durationPolicy,audio,resolutions,aspectRatios,references,referenceRequirement,settings,
          ...(details.inheritsSourceFraming ? { inheritsSourceFraming: true } : {})}];
      } catch (error) {
        if (!(error instanceof AgentApiError)) throw error;
        return [];
      }
    });
    const requestedDurationSec = base.surface === 'video' && typeof base.settings.durationSec === 'number'
      ? base.settings.durationSec : null;
    const durationMismatch = requestedDurationSec !== null && models.length > 0 && models.length === candidates.length
      && models.every(({durationPolicy, duration}) => durationPolicy === 'requested' && duration !== null
        && (duration.options !== null ? !duration.options.includes(requestedDurationSec)
          : duration.range !== null && (requestedDurationSec < duration.range.min || requestedDurationSec > duration.range.max)));
    // The bounded diagnostic must retain longer component choices for a film,
    // rather than hiding them behind the first eight shorter catalog entries.
    if(durationMismatch)models.sort((a,b)=>{
      const longest=(model:typeof a)=>model.duration?.range?.max??Math.max(0,...(model.duration?.options??[]));
      return longest(b)-longest(a)||a.modelId.localeCompare(b.modelId);
    });
    const priceLookupRejected = candidates.length > 0 && failedOptionPriceLookups === candidates.length;
    // In an open catalog, short-only models must not hide a missing frame on
    // other candidates. Preserve conflicts for explicitly named comparisons.
    const allNeedFrame = validationFailures.every(failure => failure.code === 'REFERENCE_REQUIRED');
    const openFrameChoice = explicitIds.size === 0 && unavailable.some(entry => entry.code === 'REFERENCE_REQUIRED');
    const frameImageRequired = actor.authMethod === 'oauth' && isImageToVideoWithoutReferences(base)
      && !durationMismatch && scenarios.length > 0
      && (openFrameChoice || (validationFailures.length === scenarios.length && allNeedFrame));
    let mismatchMessage = "No current model could be verified and priced for all these constraints and references. Keep the requirements; use the returned mode facts to explain the mismatch or unavailable pricing. No quote or generation was created.";
    if (actor.authMethod === 'oauth' && input.candidateModelIds?.length && candidates.length === 0) {
      mismatchMessage = "No named model is available for this mode. Check exact IDs in list_models and modes in get_model_details. Keep the requested settings and use only a verified ID. Do not silently substitute another model. No quote or generation was created.";
    }
    if (priceLookupRejected) {
      mismatchMessage = "The pricing lookup could not return an amount for any eligible model. Report unavailable pricing for this setup and keep the requested settings. No quote or generation was created.";
    }
    if (actor.authMethod === 'oauth' && base.mode === 'v2v' && models.length > 0
      && models.length === candidates.length && scenarios.length > 0 && validationFailures.length === scenarios.length) {
      if (requestedDurationSec !== null && models.every(model => model.durationPolicy === 'source_video')
        && validationFailures.every(failure => failure.field === 'durationSec')) {
        mismatchMessage = SOURCE_TIMING_GUIDANCE;
      } else if (base.settings.aspectRatio != null && models.every(model => model.inheritsSourceFraming)
        && validationFailures.every(failure => failure.field === 'aspectRatio')) {
        mismatchMessage = SOURCE_FRAMING_GUIDANCE;
      }
    }
    if (frameImageRequired) {
      mismatchMessage = (allNeedFrame ? '' : 'Some models cannot meet the requested settings. Keep those settings. ')
        + 'For a planning estimate before upload, use calculate_project_budget with supported referenceRoles where pricing allows. '
        + VIDEO_FRAME_IMAGE_GUIDANCE;
    }
    throw new AgentApiError(
      frameImageRequired ? "REFERENCE_REQUIRED" : "PARAMETER_INVALID",
      durationMismatch
        ? `No current model in this comparison supports ${requestedDurationSec} seconds as a single clip. Keep the requested total duration; propose a supported multi-clip workflow and separate scripted voiceover when needed. No quote or generation was created.`
        : mismatchMessage,
      false,
      {type: 'generation_comparison', reason: 'no_matching_scenario', surface: base.surface, mode: base.mode,
        requestedDurationSec, durationMismatch, constraintMismatch:scenarios.length>0&&incompatibleInputs===scenarios.length, catalogFingerprint:generationComparisonCatalogFingerprint({...input,surface:base.surface,mode:base.mode},catalog),
        ...(priceLookupRejected ? { priceLookupRejected: true } : {}),
        ...(frameImageRequired ? { frameImageRequired: true } : {}),
        ...(durationMismatch?{modelsOrder:'longest_supported_clip'}:{}),
        models: models.slice(0, 8), modelsTruncated: models.length > 8,
        validationFailures:validationFailures.sort((a,b)=>a.modelId.localeCompare(b.modelId)).slice(0,8),validationFailuresTruncated:validationFailures.length>8},
    );
  }
  options.sort(
    (a, b) =>
      a.price.currency.localeCompare(b.price.currency) ||
      a.price.amountCents - b.price.amountCents ||
      a.modelId.localeCompare(b.modelId),
  );
  const currencies = [...new Set(options.map(option => option.price.currency))];
  currencies.sort((a, b) => options.filter(option => option.price.currency === b).length
    - options.filter(option => option.price.currency === a).length || a.localeCompare(b));
  const baselineOptions = options.filter(option => option.modelId === input.baselineModelId);
  const comparisonCurrency = input.maxPriceCents !== undefined ? 'USD'
    : originalBaseline?.price.currency ?? currencies.find(currency => baselineOptions.some(option => option.price.currency === currency))
      ?? currencies[0];
  const baseline = input.baselineSettings ? originalBaseline
    : baselineOptions.find(option => option.price.currency === comparisonCurrency) ?? baselineOptions[0] ?? null;
  const ceiling = input.maxPriceCents;
  let comparable = options.filter(option => option.price.currency === comparisonCurrency
    && (ceiling === undefined || option.price.amountCents <= ceiling));
  if (ceiling !== undefined) {
    for (const option of comparable) {
      if (!option.resolutionOptions) continue;
      const underCeiling = option.resolutionOptions.filter(other => other.price.amountCents <= ceiling);
      if (underCeiling.length) option.resolutionOptions = underCeiling;
      else delete option.resolutionOptions;
    }
  }
  const excludedCurrencies = options
    .filter((option) => option.price.currency !== comparisonCurrency)
    .map((option) => ({
      modelId: option.modelId,
      currency: option.price.currency,
    }));
  let comparisonAssumptions: VideoPriceComparisonAssumptions | undefined;
  if (base.surface === 'video' && input.modelOrder === 'lowest_price' && comparable.length) {
    const group = comparableVideoPrices(comparable, baseline);
    comparable = group.options;
    comparisonAssumptions = group.assumptions;
  }
  if (baseline)
    for (const option of comparable) {
      if (
        option.price.currency !== baseline.price.currency ||
        option.price.amountCents >= baseline.price.amountCents
      )
        continue;
      const amountCents = baseline.price.amountCents - option.price.amountCents;
      option.savings = {
        baselineModelId: baseline.modelId,
        amountCents,
        percent:
          Math.round((amountCents / baseline.price.amountCents) * 1000) / 10,
        configurationDiffers:
          JSON.stringify({
            ...option.settings,
            audio:
              option.audio === "always_generated" ||
              option.settings.audio === true,
          }) !==
          JSON.stringify({
            ...baseline.settings,
            audio:
              baseline.audio === "always_generated" ||
              baseline.settings.audio === true,
          }),
      };
    }
  // Keep the cheapest, the requested baseline/editorial preference, and a distinct price between them.
  // A high price is never a quality rank. Live editorial facts accompany every option.
  if (!comparable.length)
    return {
      options: [],
      baseline,
      comparisonCurrency,
      excludedCurrencies,
      unavailable,
      estimatedAt,
      quoteRequired: true,
    };
  const studioImage = actor.authMethod === 'studio-session' && base.surface === 'image';
  if (input.modelOrder && (base.surface === 'video' || studioImage)) {
    if (input.modelOrder === 'recommended') {
      const mode = base.mode as Mode;
      const picker = getPickerRecommendations(candidates.map(candidate => candidate.engine), mode, 'assistant').flatMap(group => group.ids);
      const priorities = studioImage && !input.operation && !input.baselineModelId && !input.candidateModelIds?.length
        ? [STUDIO_DEFAULT_IMAGE_MODEL_ID]
        : [...new Set([...(input.candidateModelIds ?? []), ...(input.studioEdit?.preferred ?? [])])];
      const rank = (ids: string[], id: string) => {
        const index = ids.indexOf(id);
        return index === -1 ? Infinity : index;
      };
      const editorial = (option: GenerationPriceOption) =>
        option.editorialGuidance.reviewStatus === 'current' ? {reference: 2, alternative: 1, on_request: 0}[option.editorialGuidance.level] : 0;
      comparable.sort((a, b) => rank(priorities, a.modelId) - rank(priorities, b.modelId)
        || currentVideoWorkflowPreferenceRank(a.modelId, mode) - currentVideoWorkflowPreferenceRank(b.modelId, mode)
        || rank(picker, a.modelId) - rank(picker, b.modelId)
        || editorial(b) - editorial(a)
        || a.modelId.localeCompare(b.modelId));
      // Missing low-tier tariffs can leave an expensive HD-only result in a
      // discovery list. Keep the creative order among affordable previews.
      // Named models, source edits, comparable budgets and MCP retain all their choices.
      if (actor.authMethod === 'studio-session' && base.surface === 'video'
          && ['t2v','i2v','ref2v','fl2v'].includes(mode) && !input.operation && !input.includeAllModels
          && !input.candidateModelIds?.length && !input.baselineModelId && base.settings.resolution == null) {
        const preview = comparable.find(option => {
          const height = videoResolutionHeight(option.settings.resolution);
          return height > 0 && height <= 720;
        });
        if (preview) comparable = comparable.filter(option =>
          videoResolutionHeight(option.settings.resolution) < 1080 || option.price.amountCents <= preview.price.amountCents);
      }
    }
    return {options: input.includeAllModels ? comparable : comparable.slice(0, 3), baseline, comparisonCurrency, excludedCurrencies,
      ...(comparisonAssumptions ? {comparisonAssumptions} : {}),
      unavailable: unavailable.sort((a,b) => a.modelId.localeCompare(b.modelId)), estimatedAt, quoteRequired: true};
  }
  if (input.studioEdit?.preferred.length && base.surface === 'video' && base.mode === 'v2v' && !input.baselineModelId && !input.candidateModelIds?.length) {
    const preferred = input.studioEdit.preferred.flatMap(id => comparable.filter(option => option.modelId === id));
    return {options:[...preferred,...comparable.filter(option=>!preferred.includes(option))].slice(0,3),
      baseline, comparisonCurrency, excludedCurrencies, unavailable:unavailable.sort((a,b)=>a.modelId.localeCompare(b.modelId)), estimatedAt,quoteRequired:true};
  }
  const selected = [comparable[0]];
  const preferred =
    comparable.find((option) => option.modelId === input.baselineModelId) ??
    comparable.find(
      (option) => option.editorialGuidance.level === "reference",
    ) ??
    comparable.at(-1)!;
  if (preferred.price.amountCents === selected[0].price.amountCents)
    selected[0] = preferred;
  else selected.push(preferred);
  const remaining = comparable.filter((option) => !selected.includes(option));
  const target =
    (selected[0].price.amountCents + preferred.price.amountCents) / 2;
  while (remaining.length && selected.length < 3) {
    remaining.sort((a, b) => {
      const distinct = (option: GenerationPriceOption) =>
        selected.every(
          (chosen) => chosen.price.amountCents !== option.price.amountCents,
        )
          ? 0
          : 1;
      return (
        distinct(a) - distinct(b) ||
        Math.abs(a.price.amountCents - target) -
          Math.abs(b.price.amountCents - target) ||
        a.modelId.localeCompare(b.modelId)
      );
    });
    selected.push(remaining.shift()!);
  }
  selected.sort(
    (a, b) =>
      a.price.currency.localeCompare(b.price.currency) ||
      a.price.amountCents - b.price.amountCents,
  );
  return {
    options: selected,
    baseline,
    comparisonCurrency,
    excludedCurrencies,
    unavailable: unavailable.sort((a, b) => a.modelId.localeCompare(b.modelId)),
    estimatedAt,
    quoteRequired: true,
  };
}
