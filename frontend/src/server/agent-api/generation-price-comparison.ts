import { isVisualGuideSelection } from '@/lib/video-image-intent';
import {editOutputSeconds,editSourceAspect} from '@/lib/video-edit-output-defaults';
import {videoInheritsSourceFraming} from '@/lib/video-workflow-capabilities';
import { resolveVideoOperationEngine } from '@/lib/video-operation';
import { customerDisplayPrice } from "@/lib/customer-price-presentation";
import { recordedGenerationOutputDuration, recordedGenerationSourceVideoOutput } from "@/lib/generation-output-duration";
import { getRuntimeModelById } from "@/config/model-runtime";
import { AgentApiError, type AgentApiErrorCode } from "./errors";
import {
  requireGenerationActor,
  type GenerationActor,
} from "./generation-actor";
import {createHash} from 'node:crypto';
import { GenerationNormalizationError,normalizeGenerationRequest,normalizeGenerationComparisonRequest,orderedGenerationReferenceRole,stableJson } from "./generation-normalization";
import type {AgentPublicGenerationEngine} from './model-catalog';
import type {Mode} from '@/types/engines';
import type { CanonicalGenerationRequest } from "./generation-types";
import {
  readGenerationPricing,
  GenerationPriceLookupError,
  type GenerationPricingReadDependencies,
} from "./generation-pricing-read";
import { projectAgentModelModeDetails } from "./model-details";
import {
  getAgentModelEditorialSummary,
  isAgentModelRecommendationEligible,
} from "./model-editorial-policy";
import { getAgentModelGuidance } from "./model-guidance";
import { resolveGenerationReferencesForActor } from "./resolve-generation-references";
import {GenerationCapabilityError,validateCanonicalGenerationCapabilities} from './generation-capability-validation';
import type { ResolvedReference } from "./reference-types";
import type { StudioPricingEstimate } from "@/lib/studio/conversation-pricing-contract";

export type GenerationPriceComparisonInput = Pick<
  CanonicalGenerationRequest,
  "surface" | "mode" | "prompt" | "settings" | "references" | "operation" | "sourceJobId" | "sourceOutputId"
> & {
  /** Only supply when the client asks to compare against this exact model. Repriced, never a stored amount. */
  baselineModelId?: string;
  baselineSettings?: CanonicalGenerationRequest["settings"];
  candidateModelIds?: string[];
  /** Studio recommendations for an existing clip. Applied after price and capability validation. */
  studioEdit?: {preferred: readonly string[]};
};
export type GenerationPriceOption = StudioPricingEstimate & {
  modelLabel: string;
  audio: "optional" | "always_generated" | "unavailable";
  references: CanonicalGenerationRequest["references"];
  defaultedSettings: string[];
  editorialGuidance: ReturnType<typeof getAgentModelEditorialSummary>;
  bestFor: readonly string[];
  savings?: {
    baselineModelId: string;
    amountCents: number;
    percent: number;
    configurationDiffers: boolean;
  };
};
export type GenerationPriceComparison = {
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

function comparisonEngine(candidate: AgentPublicGenerationEngine, input: GenerationPriceComparisonInput) {
  const sourceEdit = input.studioEdit && input.mode === 'v2v' && input.references.some(ref => ref.role === 'source');
  const operation = input.operation ?? (sourceEdit
    ? candidate.engine.operationCaps?.['kling-edit']?.operation : undefined);
  if (!operation) return { candidate, operation };
  const engine = resolveVideoOperationEngine(candidate.engine, input.mode as Mode, operation);
  return { candidate: {...candidate, engine, modeCaps: {...candidate.modeCaps, ...engine.modeCaps}}, operation };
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
  return createHash('sha256').update(stableJson(JSON.parse(JSON.stringify({validationPolicy:'canonical-video-references-v2',surface:input.surface,mode:input.mode,...(input.operation ? {operation:input.operation}:{}),models})))).digest('hex');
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

/** Prices only: validates actual owned references and executability through the quote's canonical read seam. */
export async function compareGenerationPrices(
  input: GenerationPriceComparisonInput,
  actor: GenerationActor,
  deps: GenerationPricingReadDependencies,
): Promise<GenerationPriceComparison> {
  requireGenerationActor(actor);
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
    } catch {
      throw new AgentApiError('PARAMETER_INVALID', 'Use supported canonical comparison settings, including durationSec for video.');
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
  let references = base.references.length ? await resolveRefs(base, actor) : [];
  if (guideIntent && !nativeGuidesOnly) {
    const images = new Set(references.filter(ref => ref.mediaKind === 'image').map(ref => ref.assetId));
    const allImages = images.size === base.references.length && references.length === images.size
      && base.references.every(ref => ref.kind === 'asset' && images.has(ref.assetId));
    if (!allImages) {
      base = envelope(input.mode, input.references);
      references = await resolveRefs(base, actor);
    }
  }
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
  // Small batches bound concurrent database price reads; no provider inference calls.
  for (let start = 0; start < scenarios.length; start += 4) {
    await Promise.all(
      scenarios.slice(start, start + 4).map(async (scenario) => {
        const modelId = scenario.candidate.engine.id;
        let validatedInput=false;
        try {
          const { candidate, operation } = comparisonEngine(scenario.candidate, input);
          const details = projectAgentModelModeDetails(candidate, base.mode);
          const settings = { ...scenario.settings };
          const defaultedSettings: string[] = [];
          if (settings.audio !== undefined && details.audio !== "optional") {
            if (settings.audio !== (details.audio === "always_generated"))
              throw new GenerationCapabilityError("audio");
            delete settings.audio;
          }
          const defaults: Record<string, unknown> = {
            resolution: details.resolutions.find(
              (value) => value !== "auto" && value !== "custom",
            ),
            aspectRatio: defaultAspectRatio(details.aspectRatios, references),
          };
          if (input.studioEdit && base.mode === 'v2v') {
            const source = references.find(ref => ref.role === 'source' && ref.mediaKind === 'video');
            defaults.aspectRatio = videoInheritsSourceFraming(candidate.engine, 'v2v') ? undefined :
              editSourceAspect(details.aspectRatios, source?.width ?? null, source?.height ?? null);
            if (details.durationPolicy === 'requested') {
            // This is an OUTPUT default. The pricing resolver retains the exact measured input duration.
            const duration = candidate.modeCaps.v2v?.duration;
            defaults.durationSec = editOutputSeconds(duration,candidate.engine.maxDurationSec,source?.durationSec ?? null);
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
          for (const [key, value] of Object.entries(defaults))
            if (
              settings[key] === undefined &&
              value !== undefined &&
              value !== null
            ) {
              settings[key] = value as string | number | boolean;
              defaultedSettings.push(key);
            }
          const orderedRole=orderedGenerationReferenceRole(base.mode,modelId,modelId==='minimax-h3-max'&&typeof settings.referenceOrder==='string');
          const request = normalizeGenerationRequest({
            ...base,
            ...(input.sourceJobId ? { sourceJobId: input.sourceJobId, sourceOutputId: input.sourceOutputId } : {}),
            ...(operation ? {operation}:{}),
            engineId: modelId,
            settings,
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
          validatedInput=true;
          const { pricing, pricingSnapshot } = await readGenerationPricing(
            request,
            actor,
            {
              ...deps,
              listPublicEngines: async () => catalog,
              resolveGenerationReferences: async () => candidateReferences,
              resolveMembershipPricing: async () => membership,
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
          const option: GenerationPriceOption = {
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
          };
          if (scenario.baseline) originalBaseline = option;
          else options.push(option);
        } catch (error) {
          if(error instanceof GenerationCapabilityError){
            const code=error.kind==='reference_required'?'REFERENCE_REQUIRED':error.kind==='reference_invalid'?'REFERENCE_INVALID':'PARAMETER_INVALID';
            // Fixed canonical fields/reasons only: no provider field names,
            // exception messages, media identities or original URLs.
            const field=['mode','prompt','references','outputCount','durationSec','resolution','aspectRatio','audio','fps'].includes(error.field)?error.field:'settings';
            validationFailures.push({modelId,code,field,reason:error.referenceFailure??error.kind});
            incompatibleInputs++;
            unavailable.push({modelId,code,...(scenario.baseline?{baseline:true as const}:{})});
            return;
          }
          if(error instanceof GenerationNormalizationError){
            incompatibleInputs++;
            unavailable.push({modelId,code:'PARAMETER_INVALID',...(scenario.baseline?{baseline:true as const}:{})});
            return;
          }
          if (!(error instanceof AgentApiError)) throw error;
          if (!scenario.baseline && error instanceof GenerationPriceLookupError) failedOptionPriceLookups++;
          if(!validatedInput&&['PARAMETER_INVALID','REFERENCE_INVALID','REFERENCE_REQUIRED'].includes(error.code)&&!error.retryable)incompatibleInputs++;
          unavailable.push({
            modelId,
            code: error.code,
            ...(scenario.baseline ? { baseline: true as const } : {}),
          });
        }
      }),
    );
  }
  if (!options.length) {
    // An exact scenario with no match is different from malformed input. Keep
    // the single-output contract and provide live facts for a workflow decision.
    const models = candidates.flatMap(entry => {
      try {
        const { candidate } = comparisonEngine(entry, input);
        const details = projectAgentModelModeDetails(candidate, base.mode);
        const {mode,duration,durationPolicy,audio,resolutions,aspectRatios,references,settings}=details;
        return [{modelId: candidate.engine.id,mode,duration,durationPolicy,audio,resolutions,aspectRatios,references,settings}];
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
    const mismatchMessage = priceLookupRejected
      ? "The pricing lookup could not return an amount for any eligible model. Report unavailable pricing for this setup and keep the requested settings. No quote or generation was created."
      : "No current model could be verified and priced for all these constraints and references. Keep the requirements; use the returned mode facts to explain the mismatch or unavailable pricing. No quote or generation was created.";
    throw new AgentApiError(
      "PARAMETER_INVALID",
      durationMismatch
        ? `No current model in this comparison supports ${requestedDurationSec} seconds as a single clip. Keep the requested total duration; propose a supported multi-clip workflow and separate scripted voiceover when needed. No quote or generation was created.`
        : mismatchMessage,
      false,
      {type: 'generation_comparison', reason: 'no_matching_scenario', surface: base.surface, mode: base.mode,
        requestedDurationSec, durationMismatch, constraintMismatch:scenarios.length>0&&incompatibleInputs===scenarios.length, catalogFingerprint:generationComparisonCatalogFingerprint({...input,surface:base.surface,mode:base.mode},catalog),
        ...(priceLookupRejected ? { priceLookupRejected: true } : {}),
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
  const baseline = input.baselineSettings
    ? originalBaseline
    : (options.find((option) => option.modelId === input.baselineModelId) ??
      null);
  const currencies = [
    ...new Set(options.map((option) => option.price.currency)),
  ];
  const comparisonCurrency =
    baseline?.price.currency ??
    currencies.sort(
      (a, b) =>
        options.filter((option) => option.price.currency === b).length -
          options.filter((option) => option.price.currency === a).length ||
        a.localeCompare(b),
    )[0];
  const comparable = options.filter(
    (option) => option.price.currency === comparisonCurrency,
  );
  const excludedCurrencies = options
    .filter((option) => option.price.currency !== comparisonCurrency)
    .map((option) => ({
      modelId: option.modelId,
      currency: option.price.currency,
    }));
  if (baseline)
    for (const option of options) {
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
