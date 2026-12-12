import type { ModelFamilyId } from '@/config/model-families';

// The menu and the gallery share the same first choices in the cinema design.
export const CINEMA_EXAMPLE_FAMILIES = [
  'magi', 'seedance', 'happywan', 'wan', 'kling', 'hailuo', 'veo',
] as const satisfies readonly ModelFamilyId[];

export const EXAMPLES_HUB_FAMILY_PRIORITY: readonly ModelFamilyId[] = [
  'magi',
  'happywan',
  'veo',
  'seedance',
  'ltx',
  'kling',
  'wan',
  'happy-horse',
  'sora',
] as const;

export function orderExamplesHubFamilyIds(familyIds: readonly ModelFamilyId[], priority: readonly ModelFamilyId[] = EXAMPLES_HUB_FAMILY_PRIORITY): ModelFamilyId[] {
  const uniqueIds = familyIds.filter((familyId, index) => familyIds.indexOf(familyId) === index);
  const prioritizedIds = priority.filter((familyId) => uniqueIds.includes(familyId));
  const remainingIds = uniqueIds.filter((familyId) => !prioritizedIds.includes(familyId));
  return [...prioritizedIds, ...remainingIds];
}
