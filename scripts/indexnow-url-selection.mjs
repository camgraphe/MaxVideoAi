import { readFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';

const COMPARISON_PATH_BY_LOCALE = {
  en: '/ai-video-engines',
  fr: '/fr/comparatif',
  es: '/es/comparativa',
};
const comparisonIndexation = JSON.parse(
  readFileSync(new URL('../frontend/config/comparison-indexation.json', import.meta.url), 'utf8'),
);
const runtimeModels = JSON.parse(
  readFileSync(new URL('../frontend/config/model-runtime.json', import.meta.url), 'utf8'),
).models;
const COMPARISON_NOINDEX_BY_LOCALE = {
  en: new Set(),
  fr: new Set(comparisonIndexation.noindexByLocale.fr),
  es: new Set(comparisonIndexation.noindexByLocale.es),
};

const EXCLUDED_ENGINE_SLUGS = new Set([
  'nano-banana',
  'nano-banana-lite',
  'nano-banana-pro',
  'nano-banana-2',
  'gpt-image-2',
  'seedream',
  'seedream-5-0-pro',
  'luma-uni-1',
  'luma-uni-1-max',
]);

function canonicalCompareSlug(left, right) {
  if (!left || !right || left === right) return null;
  const [canonicalLeft, canonicalRight] = [left.trim(), right.trim()].sort((a, b) => a.localeCompare(b, 'en'));
  if (!canonicalLeft || !canonicalRight) return null;
  return `${canonicalLeft}-vs-${canonicalRight}`;
}

function canonicalizeComparisonSlug(slug) {
  if (typeof slug !== 'string' || !slug.includes('-vs-')) return null;
  const [left, right] = slug.split('-vs-');
  return canonicalCompareSlug(left, right);
}

function toAbsoluteUrl(site, pathname) {
  const normalizedSite = site.replace(/\/+$/, '');
  return `${normalizedSite}${pathname.startsWith('/') ? pathname : `/${pathname}`}`;
}

// compare-config.json also owns the editorial guides. Narrow the batch only
// when only the content of existing guides has changed.
// Missing history, structural changes and pair changes keep the full selection.
export function getRevisedGuideSlugs(before, after) {
  const { bestForPages: previous, ...oldComparisons } = before ?? {};
  const { bestForPages: current, ...newComparisons } = after ?? {};
  if (!Array.isArray(previous) || !Array.isArray(current) || previous.length !== current.length ||
      !isDeepStrictEqual(oldComparisons, newComparisons)) return null;
  const changed = [];
  for (const [i, guide] of current.entries()) {
    const slug = guide?.slug;
    if (typeof slug !== 'string' || !/^[a-z0-9-]+$/.test(slug) || previous[i]?.slug !== slug) return null;
    if (!isDeepStrictEqual(previous[i], guide)) changed.push(slug);
  }
  return changed;
}

export function getPublishedComparisonSlugs(catalog, publicationModels = runtimeModels) {
  const entries = Array.isArray(catalog) ? catalog : [];
  const indexableSlugs = new Set(publicationModels
    .filter((model) => model.publication.compare.published && model.publication.compare.indexed)
    .map((model) => model.slug));
  const validSlugs = new Set(entries.map((entry) => entry?.modelSlug).filter(Boolean));
  const published = new Set();

  entries.forEach((entry) => {
    const left = entry?.modelSlug;
    if (!left || !indexableSlugs.has(left) || EXCLUDED_ENGINE_SLUGS.has(left)) return;
    const opponents = entry?.surfaces?.compare?.publishedPairs;
    if (!Array.isArray(opponents)) return;

    opponents.forEach((right) => {
      if (!validSlugs.has(right) || !indexableSlugs.has(right) || right === left || EXCLUDED_ENGINE_SLUGS.has(right)) return;
      const slug = canonicalCompareSlug(left, right);
      if (slug) published.add(slug);
    });
  });

  return Array.from(published).sort((a, b) => a.localeCompare(b, 'en'));
}

export function getPublishedComparisonSlugsForModels(catalog, changedModelSlugs, publicationModels = runtimeModels) {
  const changed = changedModelSlugs instanceof Set ? changedModelSlugs : new Set(changedModelSlugs ?? []);
  return getPublishedComparisonSlugs(catalog, publicationModels).filter((slug) => {
    const [left, right] = slug.split('-vs-');
    return changed.has(left) || changed.has(right);
  });
}

export function getIndexableComparisonLocalesForIndexNow(slug) {
  return Object.keys(COMPARISON_PATH_BY_LOCALE).filter(
    (locale) => !COMPARISON_NOINDEX_BY_LOCALE[locale].has(slug),
  );
}

export function addComparisonUrls(urls, site, comparisonSlug) {
  const slug = canonicalizeComparisonSlug(comparisonSlug);
  if (!slug) return;
  getIndexableComparisonLocalesForIndexNow(slug).forEach((locale) => {
    urls.add(toAbsoluteUrl(site, `${COMPARISON_PATH_BY_LOCALE[locale]}/${slug}`));
  });
}

export function addComparisonHubUrls(urls, site) {
  urls.add(toAbsoluteUrl(site, '/ai-video-engines'));
  urls.add(toAbsoluteUrl(site, '/fr/comparatif'));
  urls.add(toAbsoluteUrl(site, '/es/comparativa'));
}
