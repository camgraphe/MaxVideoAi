import { listFalEngines } from '@/config/falEngines';
import { getExampleFamilyIds, getExampleFamilyLabel, getExampleFamilyModelSlugs } from '@/lib/model-families';
import { isSeedance2TokenPricing } from '@/lib/seedance-2-pricing';

/** These two pages need small selectors, not a second client-side engine registry. */
export function galleryModelOptions() {
  const names = new Map(listFalEngines().map(entry => [entry.modelSlug, entry.marketingName]));
  return getExampleFamilyIds().map(id => ({
    id, label: getExampleFamilyLabel(id) ?? id,
    models: getExampleFamilyModelSlugs(id).map(slug => ({ slug, label: names.get(slug) ?? slug })),
  }));
}

export type GalleryModelOptions = ReturnType<typeof galleryModelOptions>;

/** Same exact ID lookup as getFalEngineById. The quote endpoint still validates
 * the complete scenario, subject and revision before any price can be changed. */
export function tariffModelOptions(): Record<string, boolean> {
  const requiresAspect: Record<string, boolean> = {};
  for (const entry of listFalEngines()) {
    if (!Object.hasOwn(requiresAspect, entry.id)) {
      requiresAspect[entry.id] = isSeedance2TokenPricing(entry.engine.pricingDetails);
    }
  }
  return requiresAspect;
}

export type TariffModelOptions = ReturnType<typeof tariffModelOptions>;
