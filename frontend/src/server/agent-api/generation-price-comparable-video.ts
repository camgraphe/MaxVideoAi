import type { GenerationPriceOption, VideoPriceComparisonAssumptions } from './generation-price-comparison';
import { videoResolutionHeight } from './generation-price-scenario';

function assumptions(option: GenerationPriceOption, resolution: string): VideoPriceComparisonAssumptions {
  const {settings, sourceVideoOutput} = option;
  return {
    resolution: resolution.toLowerCase(),
    // An inherited frame is the same owned source throughout this comparison.
    aspectRatio: sourceVideoOutput ? 'source' : typeof settings.aspectRatio === 'string' ? settings.aspectRatio : null,
    durationSec: sourceVideoOutput?.durationSec ?? option.outputDurationSec ??
      (!['v2v', 'extend', 'a2v', 'reframe', 'retake'].includes(option.mode) && typeof settings.durationSec === 'number' ? settings.durationSec : null),
    audio: option.audio === 'always_generated' || settings.audio === true,
    fps: typeof settings.fps === 'number' ? settings.fps : null,
  };
}

type Group = {
  assumptions: VideoPriceComparisonAssumptions;
  members: {option: GenerationPriceOption; resolution: string; price: GenerationPriceOption['price']}[];
  primaryCount: number;
};

function withComparableResolution({option, resolution, price}: Group['members'][number]): GenerationPriceOption {
  if (option.settings.resolution === resolution) return option;
  const alternatives = [{resolution: String(option.settings.resolution), price: option.price},
    ...(option.resolutionOptions ?? []).filter(other => other.resolution !== resolution)];
  return {...option, settings: {...option.settings, resolution}, price, resolutionOptions: alternatives};
}

/** Choose one executable delivery scenario, then compare customer prices only within it. */
export function comparableVideoPrices(options: GenerationPriceOption[], baseline: GenerationPriceOption | null) {
  const groups = new Map<string, Group>();
  for (const option of options) {
    const primary = {resolution: String(option.settings.resolution), price: option.price};
    for (const tier of [primary, ...(option.resolutionOptions ?? [])]) {
      const facts = assumptions(option, tier.resolution);
      // Unknown duration or framing cannot establish equivalence between two different models.
      const nativeDefaults = facts.durationSec === null || !facts.aspectRatio || facts.aspectRatio === 'auto' ? option.modelId : '';
      const key = JSON.stringify([facts, nativeDefaults]);
      const group: Group = groups.get(key) ?? {assumptions: facts, members: [], primaryCount: 0};
      group.members.push({option, ...tier});
      if (tier === primary) group.primaryCount++;
      groups.set(key, group);
    }
  }
  const baselineFacts = baseline && assumptions(baseline, String(baseline.settings.resolution));
  const matchesBaseline = (group: Group) => {
    if (!baseline || !baselineFacts) return false;
    const facts = group.assumptions;
    return facts.resolution === baselineFacts.resolution && facts.aspectRatio === baselineFacts.aspectRatio
      && facts.durationSec === baselineFacts.durationSec
      && (baseline.audio === 'optional' && baseline.settings.audio === undefined || facts.audio === baselineFacts.audio)
      && (baselineFacts.fps === null || facts.fps === baselineFacts.fps);
  };
  const selected = [...groups.entries()].sort(([keyA, a], [keyB, b]) =>
    Number(matchesBaseline(b)) - Number(matchesBaseline(a)) || b.members.length - a.members.length || b.primaryCount - a.primaryCount
      || videoResolutionHeight(b.assumptions.resolution) - videoResolutionHeight(a.assumptions.resolution)
      || keyA.localeCompare(keyB))[0][1];
  return {assumptions: selected.assumptions, options: selected.members.map(withComparableResolution)
    .sort((a, b) => a.price.amountCents - b.price.amountCents || a.modelId.localeCompare(b.modelId))};
}
