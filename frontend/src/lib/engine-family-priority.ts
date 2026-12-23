import type { FalEngineEntry } from '@/config/falEngines';
import type { ModelFamilyId } from '@/config/model-families';

export const ENGINE_SELECT_FAMILY_PRIORITY: readonly ModelFamilyId[] = [
  'seedance',
  'kling',
  'hailuo',
  'veo',
  'happywan',
  'wan',
  'happy-horse',
  'ltx',
  'grok',
  'sora',
  'luma',
  'pika',
  'flux',
] as const;

const ENGINE_SELECT_FAMILY_RANK = new Map(
  ENGINE_SELECT_FAMILY_PRIORITY.map((familyId, index) => [familyId, index] as const)
);

export function getEngineSelectFamilyRank(entry: Pick<FalEngineEntry, 'family'> | null | undefined): number {
  if (!entry?.family) return Number.MAX_SAFE_INTEGER;
  return ENGINE_SELECT_FAMILY_RANK.get(entry.family as ModelFamilyId) ?? Number.MAX_SAFE_INTEGER;
}

const ENGINE_SELECT_PROMOTIONS: readonly string[] = [
  'kling-v4-5-preview',
  'seedance-2-6',
  'magi-2',
  'happywan',
  'happywan-prime',
  'kling-v4',
];

/** Reviewed catalogue placement; independent of defaults, identity and execution. */
export function getEngineSelectPromotionRank(engineId: string): number {
  const rank = ENGINE_SELECT_PROMOTIONS.indexOf(engineId);
  return rank === -1 ? Number.MAX_SAFE_INTEGER : rank;
}
