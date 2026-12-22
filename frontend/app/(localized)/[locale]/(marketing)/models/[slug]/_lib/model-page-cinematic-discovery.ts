import { isSeedance26EngineId } from '@/lib/seedance-model-variants';
import { getFalEngineBySlug } from '@/config/falEngines';
import { getRuntimeModelByCanonicalSlug, listPublicCurrentRuntimeModels } from '@/config/model-runtime';
import type { AppLocale } from '@/i18n/locales';
import { isComparisonIndexable } from '@/lib/compare-hub/indexation';
import { getPopularComparisons, isPublishedComparisonSlug } from '@/lib/compare-hub/data';
import type { ModelCinematicContent } from './model-page-cinematic-content';
import type { ModelDecisionLink } from './model-page-decision-data';
import flashMedia from '@/config/model-cinematic-create-media.json';
import { buildCanonicalComparePath, CANONICAL_ONLY_COMPARE_SLUGS, COMPARE_BASE_PATH_MAP, MODELS_BASE_PATH_MAP } from './model-page-links';

/** Keep authored model links in workflow comparisons even beyond the three automatic siblings. */
export function buildCinematicDetailLinks(content: ModelCinematicContent, quickLinks: readonly ModelDecisionLink[], locale: AppLocale) {
  if (content.specialty || content.capabilities) {
    return quickLinks.filter(({ href }) => !href.startsWith('#') && !/\/(pricing|tarifs|precios)/.test(href));
  }
  if (!content.workflows || !content.alternatives) return [];
  const prefix = locale === 'en' ? '' : `/${locale}`;
  const base = `${prefix}/${MODELS_BASE_PATH_MAP[locale]}/`;
  const published = new Set(listPublicCurrentRuntimeModels()
    .filter(model => model.slug !== content.modelSlug && model.publication.model.published)
    .map(model => base + model.slug));
  return quickLinks.filter(link => published.has(link.href));
}

/** Discoverable siblings come from publication policy, never guessed comparison URLs. */
export function buildCinematicFamilyLinks(slug: string, locale: AppLocale) {
  const model = getRuntimeModelByCanonicalSlug(slug);
  if (!model) return [];
  const rank = (entry: typeof model) => isSeedance26EngineId(model.id) && isSeedance26EngineId(entry.id)
    ? -1 : entry.publication.examples.familyRank ?? 99;
  return listPublicCurrentRuntimeModels()
    .filter(entry => entry.family === model.family && entry.category === model.category && entry.slug !== slug && entry.publication.app.published)
    .sort((a, b) => rank(a) - rank(b))
    .flatMap(entry => {
      const engine = getFalEngineBySlug(entry.slug);
      return engine ? [{ label: engine.marketingName, href: `/${MODELS_BASE_PATH_MAP[locale]}/${entry.slug}` }] : [];
    }).slice(0, 3);
}

export const cinematicDiscoveryCopy = {
  en: { title: 'Compare your options.', versions: 'Explore other versions', allComparisons: 'All video model comparisons' },
  fr: { title: 'Comparez vos options.', versions: 'Explorer les autres versions', allComparisons: 'Tous les comparatifs de modèles vidéo' },
  es: { title: 'Compara tus opciones.', versions: 'Explorar otras versiones', allComparisons: 'Todas las comparativas de modelos de video' },
};

const alternativesPosters: Readonly<Record<string, string>> = {
  // The Kling 4.0 tram poster and the Seedance 2.6 Every Floor opening.
  'kling-v4': '/assets/model-examples/kling-v4/00a65f0d00c44b9ce6a016a17135cf2f992183be9f435cee97f194eb123885ef.webp',
  'seedance-2-6': '/assets/model-examples/cinematic-heroes/4fd5b1958b5db0577d85cc851951db4a371b894549c3652f2a7ea6f7077f4058.avif',
  'seedance-2-5-flash': flashMedia.create.poster,
  'seedance-2-5': '/hero/showcase-seedance-2-5-cat-15s.webp',
  // Compartment 9, the published Kling 4.0 Flash hero (job_external_fal_6712f839e8fdd81095934387795fdac464ae58ac).
  'kling-v4-flash': '/assets/model-examples/kling-v4-flash/80010ee9e26bd73f0a921255ebe90621d342c857bfab746cba2a9699c49d212d.webp',
  // Public MiniMax H3 model-page poster, b9aec85c-9114-4bc0-a8e7-2cf990c3490f.jpg.
  'minimax-h3': '/assets/model-examples/minimax-h3/8faa476af43165998ede409240b2c589ca515acb1babdc650c3c4554031c76f2.webp',
  // Public FLUX 3 example 7a4db1b2-bfee-4279-a936-651a6c091995, an illustrated Andalusian courtyard.
  'flux-3': '/assets/model-examples/flux-3/be8b45a6256f9ded1ade7dfe52ab920ff1642b87bb2bf73e61420f42d8a0350f.webp',
  'happywan': '/assets/model-examples/happywan/09d6f07340e8c374cbac8340997d9ebb894632c6de3de754f571351622dc3a5f.webp',
  'happywan-prime': '/assets/model-examples/happywan-prime/d9b62883551c7ebfa7751d75c0ac137a8a809466c9337eeece01fc49b1dfcc73.webp',
  // Public Happy Horse 1.1 night-market render job_8eb8ed71-cead-45d9-b2f2-47827e47c628.
  'happy-horse-1-1': 'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/e1676ced-d175-4892-8ab8-0b915c8206c6.jpg',
  'wan-3': '/hero/showcase-wan-3-city-22s.webp',
  // Accepted Wan 3 Prime example feccb90c-11ed-48ef-a96b-b7c80e5fe1c5.
  'wan-3-prime': 'https://media.maxvideoai.com/mcp-render-staging/1a3c083f-bbda-4dc0-9e2a-75d46a6b5cbb/4a0e6028-7d74-4d74-bce3-0a31f0a3894e.jpg',
  'minimax-h3-max': '/hero/showcase-minimax-h3-max-12s.webp',
};

export function buildCinematicAlternatives(slug: string, locale: AppLocale, choices: { slug: string; reason: string }[]) {
  const published = new Set(listPublicCurrentRuntimeModels().filter(model => model.category === 'video').map(model => model.slug));
  const current = getFalEngineBySlug(slug);
  const prefix = locale === 'en' ? '' : `/${locale}`;
  return choices.flatMap(choice => {
    if (choice.slug === slug || !published.has(choice.slug)) return [];
    const target = getFalEngineBySlug(choice.slug);
    if (!target) return [];
    const pair = [slug, choice.slug].sort().join('-vs-');
    const compareHref = isPublishedComparisonSlug(pair) ? prefix + buildCanonicalComparePath({
      compareBase: COMPARE_BASE_PATH_MAP[locale], pairSlug: pair,
      orderSlug: CANONICAL_ONLY_COMPARE_SLUGS.has(pair) ? undefined : slug,
    }) : null;
    return [{ ...choice, label: target.marketingName, poster: alternativesPosters[choice.slug],
      href: `/${MODELS_BASE_PATH_MAP[locale]}/${choice.slug}`, compareHref,
      comparisonLabel: `${current?.marketingName ?? slug} vs ${target.marketingName}` }];
  });
}

// Supplement the authored choices with up to two featured duels. The hub
// controls their order and the publication graph controls their eligibility.
export function featuredModelComparisons(slug: string, locale: AppLocale, existing: readonly string[]) {
  const current = new Set(listPublicCurrentRuntimeModels().map(model => model.slug));
  const shown = new Set(existing.map(href => href.split(/[?#]/)[0].split('/').pop()));
  return getPopularComparisons()
    .filter(pair => (pair.leftSlug === slug || pair.rightSlug === slug) &&
      current.has(pair.leftSlug) && current.has(pair.rightSlug) &&
      !shown.has(pair.slug) && isComparisonIndexable(locale, pair.slug))
    .slice(0, 2)
    .map(pair => ({
      label: pair.label,
      href: buildCanonicalComparePath({ compareBase: COMPARE_BASE_PATH_MAP[locale], pairSlug: pair.slug }),
    }));
}
