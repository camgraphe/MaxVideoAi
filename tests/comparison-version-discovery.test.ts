import assert from 'node:assert/strict';
import test from 'node:test';
import { locales } from '../frontend/i18n/locales';
import { getRuntimeModelByCanonicalSlug, isRuntimeModelPublicCurrent } from '../frontend/config/model-runtime.ts';
import { getHubComparisonSlugsForSitemap, getPopularComparisons, getRankedComparisonPairs, getHubEngines } from '../frontend/lib/compare-hub/data';
import { isComparisonIndexable } from '../frontend/lib/compare-hub/indexation';
import { versionChoices } from '../frontend/lib/compare-hub/version-choices';
import { buildLlmsModelDiscoveryProjection } from '../frontend/lib/seo/llms-text';
import { getHubCopy } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_lib/ai-video-engines-copy';
import { buildHubCollection } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_lib/compare-hub-schema';

test('llms comparison links stay unique, canonical and indexable in the real English sitemap', () => {
  const { primaryComparisons } = buildLlmsModelDiscoveryProjection();
  const published = new Set(getHubComparisonSlugsForSitemap());
  assert.equal(new Set(primaryComparisons.map(pair => pair.href)).size, primaryComparisons.length);
  for (const pair of primaryComparisons) {
    assert.ok(published.has(pair.slug) && isComparisonIndexable('en', pair.slug), pair.slug);
    assert.equal(pair.href, 'https://maxvideoai.com/ai-video-engines/' + pair.slug);
  }
  for (const choice of versionChoices) {
    assert.ok(primaryComparisons.some(pair => pair.slug === choice.slug), choice.slug);
  }
});

test('version questions lead to current published comparisons in every language', () => {
  const entries = getRankedComparisonPairs(getHubEngines({ includeLimited: true, includeWaitlist: true }));
  assert.equal(new Set(versionChoices.map(choice => choice.slug)).size, versionChoices.length);
  for (const choice of versionChoices) {
    const pair = entries.find(entry => entry.slug === choice.slug);
    assert.ok(pair, choice.slug);
    for (const slug of [pair.leftSlug, pair.rightSlug]) {
      assert.ok(isRuntimeModelPublicCurrent(getRuntimeModelByCanonicalSlug(slug)), slug);
    }
    for (const locale of locales) {
      assert.ok(choice[locale] && isComparisonIndexable(locale, pair.slug), locale + pair.slug);
    }
  }
});

test('collection schema follows the visible localized cards and their order', () => {
  const paths = { en: '/ai-video-engines', fr: '/fr/comparatif', es: '/es/comparativa' };
  for (const locale of locales) {
    const pairs = getPopularComparisons().filter(pair => isComparisonIndexable(locale, pair.slug)).slice(0, 6);
    const schema = buildHubCollection(locale, getHubCopy(locale), pairs);
    assert.equal(schema.url, 'https://maxvideoai.com' + paths[locale]);
    assert.equal(schema.mainEntity.numberOfItems, pairs.length);
    assert.deepEqual(schema.mainEntity.itemListElement, pairs.map((pair, index) => ({
      '@type': 'ListItem', name: pair.label, position: index + 1, url: schema.url + '/' + pair.slug,
    })));
  }
});
