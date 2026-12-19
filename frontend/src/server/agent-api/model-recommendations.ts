import { currentVideoWorkflowPreferenceRank, videoWorkflowPreference } from '@/lib/video-workflow-review';
import { currentWorkspaceOrder } from '@/lib/model-picker-policy';
import { HAPPYWAN_ENGINE_IDS, isHappyWanEngineId } from '@/lib/happywan';
import {
  listAgentModelCandidates,
  type AgentModelCandidate,
  type AgentModelCatalogDeps,
} from './model-catalog';
import { projectAgentModelModeDetails } from './model-details';
import { getAgentModelGuidance, getAgentModelEditorialGuidance, type AgentModelEditorialGuidance } from './model-guidance';
import { isAgentModelRecommendationEligible } from './model-editorial-policy';
import type {
  AgentModelPriority,
  AgentModelRecommendation,
  AgentModelRecommendationInput,
  AgentModelRecommendationResult,
} from './types';

function resolutionCapability(resolutions: readonly string[]): number {
  const normalized = resolutions.map((value) => value.toLowerCase());
  if (normalized.some((value) => value === '4k' || value.startsWith('4096') || value.startsWith('4704') || value.startsWith('5120'))) return 3;
  if (normalized.some((value) => value === '2k' || value === '3k' || value === '1440p')) return 2;
  if (normalized.some((value) => value === '1080p')) return 1;
  return 0;
}

function normalizedIds(values: readonly string[] | undefined): ReadonlySet<string> {
  return new Set(values?.map((value) => value.trim()).filter(Boolean));
}

function normalizedPriorities(values: readonly AgentModelPriority[] | undefined): readonly AgentModelPriority[] {
  const priorities: AgentModelPriority[] = [];
  for (const value of values ?? []) {
    if (!priorities.includes(value)) priorities.push(value);
    if (priorities.length === 6) break;
  }
  return priorities;
}

function prioritySignal(
  candidate: AgentModelCandidate,
  priority: AgentModelPriority,
  maximumDurationSec: number,
): number {
  const { model } = candidate;
  if (priority === 'speed') return candidate.latencyTier === 'fast' ? 1 : 0;
  if (priority === 'highest_resolution') return resolutionCapability(model.resolutions) / 3;
  if (priority === 'native_audio') return model.audio ? 1 : 0;
  if (priority === 'reference_control') return model.referenceImages ? 1 : 0;
  if (priority === 'longer_clips') return (model.maxDurationSec ?? 0) / maximumDurationSec;
  return 0;
}

function scoreCandidate(
  candidate: AgentModelCandidate,
  priorities: readonly AgentModelPriority[],
  maximumDurationSec: number,
): number {
  const { model } = candidate;
  let score = model.availability === 'available' ? 0.05 : 0;

  priorities.forEach((priority, index) => {
    const weight = 2 ** (priorities.length - index);
    score += prioritySignal(candidate, priority, maximumDurationSec) * weight;
  });

  return score;
}

function describeCandidate(
  candidate: AgentModelCandidate,
  input: AgentModelRecommendationInput,
  priorities: ReadonlySet<AgentModelPriority>,
  preferredModelIds: ReadonlySet<string>,
  editorial: AgentModelEditorialGuidance,
  defaultVideoChoice: boolean,
): Pick<AgentModelRecommendation, 'reasons' | 'tradeoffs'> {
  const { model } = candidate;
  const reasons: string[] = [`Supports ${model.surface} generation.`];
  const tradeoffs: string[] = [];
  const guidance = getAgentModelGuidance(model.id);

  const workflowPreference=input.mode?videoWorkflowPreference(model.id,input.mode):undefined;
  if(workflowPreference&&Number.isFinite(currentVideoWorkflowPreferenceRank(model.id,input.mode))){
    reasons.push(`Owner's Modify preference #${workflowPreference.rank}, reviewed ${workflowPreference.reviewedAt}.`);
    tradeoffs.push(workflowPreference.scope);
  }
  if (defaultVideoChoice) reasons.push('MaxVideoAI default for compatible open video requests.');
  if (input.mode) reasons.push(`Supports the requested ${input.mode} mode.`);
  if (input.aspectRatio) reasons.push(`Supports the requested ${input.aspectRatio} aspect ratio.`);
  if (input.resolution) reasons.push(`Supports the requested ${input.resolution} resolution.`);
  if (input.maxDurationSec != null) reasons.push(`Supports at least ${input.maxDurationSec} seconds.`);
  if (input.audio === true) reasons.push('Supports generated audio.');
  if (input.audio === false && model.audio) {
    reasons.push('Generated audio is optional. Set settings.audio=false and check any original soundtrack separately.');
  }
  if (input.referenceImages === false && model.referenceImages) {
    reasons.push('No image guide is required. Check other required inputs in get_model_details.');
  }
  if (input.referenceImages === true) reasons.push('Accepts reference image input.');
  if (preferredModelIds.has(model.id)) reasons.push('Matches the user’s preferred public model choice.');
  if (editorial.reviewStatus === 'current') {
    reasons.push(`MaxVideoAI editorial ${editorial.level} preference: ${editorial.rationale}`);
    tradeoffs.push('Editorial preference is not a measured quality score or execution certification.');
  } else if (editorial.reviewStatus === 'unreviewed') {
    tradeoffs.push('This exact version has no editorial review; family membership and release date do not establish quality.');
  } else {
    tradeoffs.push(`Editorial review is ${editorial.reviewStatus}; it does not boost this recommendation.`);
  }

  if (priorities.has('speed') && candidate.latencyTier === 'fast') reasons.push('Classified in the fast latency tier.');
  if (priorities.has('highest_resolution') && resolutionCapability(model.resolutions) >= 3) {
    reasons.push('Offers a 4K-class output option.');
  }
  if (priorities.has('native_audio') && model.audio && input.audio == null) {
    reasons.push('Supports generated audio.');
  }
  if (
    priorities.has('reference_control')
    && model.referenceImages
    && input.referenceImages == null
  ) {
    reasons.push('Accepts reference image input.');
  }
  if (priorities.has('longer_clips') && model.maxDurationSec != null) {
    reasons.push(`Offers a longer clip limit of up to ${model.maxDurationSec} seconds.`);
  }
  if (input.useCase && guidance?.bestFor.includes(input.useCase)) {
    reasons.push(`Reviewed guidance identifies this model for ${input.useCase}.`);
  }

  if (priorities.has('speed') && candidate.latencyTier !== 'fast') {
    tradeoffs.push('Is not classified in the fast latency tier.');
  }
  if (priorities.has('highest_resolution') && resolutionCapability(model.resolutions) < 3) {
    tradeoffs.push('Does not list a 4K-class output option.');
  }
  if (priorities.has('native_audio') && !model.audio) tradeoffs.push('Does not list generated audio support.');
  if (priorities.has('reference_control') && !model.referenceImages) {
    tradeoffs.push('Does not list reference image input support.');
  }
  if (input.useCase && !guidance?.bestFor.includes(input.useCase)) {
    tradeoffs.push(`No reviewed guidance specifically matches ${input.useCase}.`);
  }
  if (model.availability === 'limited') tradeoffs.push('Current availability is limited.');

  return { reasons, tradeoffs };
}

function selectDiverseShortlist<T extends Readonly<{
  candidate: AgentModelCandidate;
}>>(ranked: readonly T[], limit: number): T[] {
  const selected: T[] = [];
  const groups = new Set<string>();
  for (const entry of ranked) {
    if (groups.has(entry.candidate.selectionGroup)) continue;
    groups.add(entry.candidate.selectionGroup);
    selected.push(entry);
    if (selected.length === limit) break;
  }
  return selected;
}

function reviewedFitDiscoveryRank(
  candidate: AgentModelCandidate,
  input: AgentModelRecommendationInput,
): number {
  if (!input.useCase || !getAgentModelGuidance(candidate.model.id)?.bestFor.includes(input.useCase)) {
    return Number.POSITIVE_INFINITY;
  }
  return candidate.discoveryRank ?? Number.POSITIVE_INFINITY;
}

function editorialPreference(guidance: AgentModelEditorialGuidance): number {
  if (guidance.reviewStatus !== 'current') return 0;
  return guidance.level === 'reference' ? 2 : guidance.level === 'alternative' ? 1 : 0;
}

function candidatesForBrief(input: AgentModelRecommendationInput, deps?: AgentModelCatalogDeps) {
  const checkSource = input.mode === 'v2v' && (input.maxDurationSec != null || input.aspectRatio != null);
  if (!checkSource && input.audio !== false && input.referenceImages !== false) {
    return listAgentModelCandidates(input, deps, { generationEnabledOnly: true });
  }
  // The catalog filters capabilities. A brief can omit a capability that the
  // model supports, provided the chosen mode does not force the user to use it.
  const filter = { ...input };
  if (input.audio === false) delete filter.audio;
  if (input.referenceImages === false) delete filter.referenceImages;
  return listAgentModelCandidates(filter, deps, {
    generationEnabledOnly: true,
    matchesMode: (entry, mode) => {
      const details = projectAgentModelModeDetails(entry, mode, false);
      if (input.aspectRatio && details.inheritsSourceFraming) return false;
      if (mode === 'v2v' && input.maxDurationSec != null && details.durationPolicy === 'source_video') {
        const length = input.maxDurationSec;
        const source = details.references.find(field => field.type === 'video' && field.roles.includes('source'));
        const range = source?.durationSec;
        if ((range?.min != null && length < range.min) || (range?.max != null && length > range.max)) return false;
      }
      if (input.audio === false && details.audio === 'always_generated') return false;
      if (input.referenceImages !== false) return true;
      if (details.references.some(field => field.type === 'image' && field.required)) return false;
      const alternatives = details.referenceRequirement?.alternatives;
      if (alternatives) return alternatives.some(field => 'setting' in field || field.type !== 'image');
      // A reference-only mode with exclusively image slots still needs a photo
      // even when a model offers several individually optional slots.
      return mode !== 'ref2v' || details.references.some(field => field.type !== 'image');
    },
  });
}

function noRecommendationMessage(input: AgentModelRecommendationInput): string {
  if (input.mode === 'v2v' && input.aspectRatio) {
    return 'No edit matches all constraints. If the ratio describes the source, omit aspectRatio and check inheritsSourceFraming in get_model_details. If it must change, keep the target and discuss reframing.';
  }
  if (input.mode === 'v2v' && input.maxDurationSec != null) {
    return 'No edit matches all constraints. Check the original clip length against the source video limits in get_model_details. Ask before trimming or changing the timing.';
  }
  if (input.surface !== 'image' && input.mode !== 't2i' && input.mode !== 'i2i' && input.maxDurationSec != null) {
    return 'No single clip matches all constraints. If this is the total film length, keep it exact, check shorter takes in get_model_details and use calculate_project_budget. If a continuous take is required, ask before introducing a cut.';
  }
  return 'No public model matches all requested capabilities. Relax or clarify one or more requirements.';
}

export async function recommendAgentModels(
  request: AgentModelRecommendationInput,
  deps?: AgentModelCatalogDeps,
): Promise<AgentModelRecommendationResult> {
  const input: AgentModelRecommendationInput =
    request.surface === 'video' && request.useCase === 'source_edit' && request.mode == null
      ? { ...request, mode: 'v2v' }
      : request;
  const priorities = normalizedPriorities(input.priorities);
  const prioritySet = new Set(priorities);
  const preferredModelIds = normalizedIds([...(input.preferredModelIds ?? []),...(input.id ? [input.id] : [])]);
  const excludedModelIds = normalizedIds(input.excludedModelIds);
  const candidates = (await candidatesForBrief(input, deps))
    .filter((candidate) => !excludedModelIds.has(candidate.model.id))
    .filter((candidate) => isAgentModelRecommendationEligible(
      candidate.model.id,
      candidate.model.lifecycle,
      preferredModelIds.has(candidate.model.id),
    ));

  if (!candidates.length) {
    return {
      recommendations: [],
      nextAction: 'clarify_requirements',
      message: noRecommendationMessage(input),
    };
  }

  const hasCostIntent = prioritySet.has('lower_cost') || typeof input.budgetCeilingCents === 'number';
  const nextAction = hasCostIntent ? 'calculate_project_budget' : 'discuss_and_choose';
  const rankedPriorities = priorities.filter((priority) => priority !== 'lower_cost');
  const maximumDurationSec = Math.max(
    1,
    ...candidates.map((candidate) => candidate.model.maxDurationSec ?? 0),
  );
  const workflowMode = hasCostIntent ? undefined : input.mode;
  const preferDefaultVideoModels = !hasCostIntent && !input.useCase && priorities.length === 0 &&
    input.mode !== 'v2v' && candidates.every(({ model }) => model.surface === 'video');
  // A portrait with spoken action is a specific reviewed fit. Resolve close matches
  // with the current creation order, after task fit and explicit priorities.
  const spokenPortrait = input.mode === 'ref2v' && input.referenceImages === true && input.audio === true
    && (input.useCase === 'character_scene' || input.useCase === 'social_video' || input.useCase === 'product_video');
  // Never infer a price from a category or use a creation order to rank edits.
  const openMode = input.mode ?? (input.surface === 'image' ? 't2i' : input.surface === 'video' ? 't2v' : undefined);
  const preferred = !hasCostIntent && (spokenPortrait || (!input.useCase && !priorities.length)) && openMode && openMode !== 'v2v'
    ? currentWorkspaceOrder(new Set(candidates.filter(({ model }) => model.modes.includes(openMode)).map(({ model }) => model.id)), openMode)
    : [];
  const workspaceOrder = new Map(preferred.map((id, index) => [id, index]));
  const rankedCandidates = candidates
    .map((candidate) => ({
      candidate,
      editorial: getAgentModelEditorialGuidance(candidate.model.id),
      workspaceRank: workspaceOrder.get(candidate.model.id) ?? Infinity,
      useCaseMatch: Boolean(input.useCase && getAgentModelGuidance(candidate.model.id)?.bestFor.includes(input.useCase)),
      score: scoreCandidate(candidate, rankedPriorities, maximumDurationSec),
      workflowRank: currentVideoWorkflowPreferenceRank(candidate.model.id, workflowMode),
      defaultVideoRank: preferDefaultVideoModels && isHappyWanEngineId(candidate.model.id)
        ? HAPPYWAN_ENGINE_IDS.indexOf(candidate.model.id)
        : Infinity,
    }))
    .sort((a, b) =>
      Number(preferredModelIds.has(b.candidate.model.id)) - Number(preferredModelIds.has(a.candidate.model.id)) ||
      b.score - a.score ||
      a.workflowRank - b.workflowRank ||
      Number(b.useCaseMatch) - Number(a.useCaseMatch) ||
      (spokenPortrait ? 0 : a.workspaceRank - b.workspaceRank) ||
      a.defaultVideoRank - b.defaultVideoRank ||
      editorialPreference(b.editorial) - editorialPreference(a.editorial) ||
      (spokenPortrait ? a.workspaceRank - b.workspaceRank : 0) ||
      reviewedFitDiscoveryRank(a.candidate, input) - reviewedFitDiscoveryRank(b.candidate, input) ||
      a.candidate.model.id.localeCompare(b.candidate.model.id)
    );
  // A reviewed Modify preference must not be reordered merely to vary families.
  const hasCurrentWorkflowPreference = rankedCandidates.some(({ workflowRank }) => Number.isFinite(workflowRank));
  const ranked = hasCurrentWorkflowPreference ? rankedCandidates.slice(0, 3) : selectDiverseShortlist(rankedCandidates, 3);

  // Choose the reviewed Seedance version within its existing family slot.
  // Never move another family or let a creative preference override a quote comparison.
  const storyCreation = (input.useCase === 'cinematic_story' || input.useCase === 'multi_shot')
    && (input.mode == null || input.mode === 't2v' || input.mode === 'i2v' || input.mode === 'ref2v');
  if (storyCreation && !hasCostIntent && !preferredModelIds.size && !hasCurrentWorkflowPreference) {
    const slot = ranked.findIndex(row => row.candidate.model.id === 'seedance-2-5');
    const current = ranked[slot];
    const film = rankedCandidates.find(row => row.candidate.model.id === 'seedance-2-6');
    if (current && film && film.useCaseMatch && film.editorial.reviewStatus === 'current'
      && film.editorial.level === 'reference' && film.score === current.score
      && film.candidate.selectionGroup === current.candidate.selectionGroup) {
      ranked[slot] = film;
    }
  }

  return {
    recommendations: ranked.map(({ candidate, editorial, defaultVideoRank }, index) => ({
      rank: index + 1,
      model: candidate.model,
      ...describeCandidate(candidate, input, prioritySet, preferredModelIds, editorial, Number.isFinite(defaultVideoRank)),
      editorialGuidance: editorial,
      nextAction,
    })),
    nextAction,
    ...(hasCostIntent
      ? { message: 'Use calculate_project_budget to calculate current comparable scenarios before choosing a production plan.' }
      : { message: 'Discuss these factual matches and let the user choose before preparing any generation.' }),
  };
}
