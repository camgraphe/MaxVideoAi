import test from 'node:test';
import assert from 'node:assert/strict';
import { cinemaComparisons } from '../frontend/config/cinema-comparisons';
import { isComparisonIndexable } from '../frontend/lib/compare-hub/indexation';
import { getPartnerBrandMark } from '../frontend/src/lib/brand-partners';
import { cinemaHeader, cinemaFooter } from '../frontend/config/cinema-navigation';
import { marketingHeaderNavigation, marketingFooterNavigation } from '../frontend/config/public-marketing-navigation';
import { createPublishedComparisonSlugLookup } from '../frontend/lib/compare-hub/pairs';
import { listRuntimeModels } from '../frontend/config/model-runtime';
import type { MarketingNavDropdown, MarketingNavItem } from '../frontend/config/navigation';

function preserves(original: readonly MarketingNavItem[], candidate: readonly MarketingNavItem[]) {
  for (const before of original) {
    const after = candidate.find(entry => entry.key === before.key);
    assert.deepEqual(after?.href, before.href, before.key);
    if (before.badge) assert.equal(after?.badge, before.badge);
  }
  assert.equal(new Set(candidate.map(entry => entry.key)).size, candidate.length);
}
function entries(menu?: MarketingNavDropdown) {
  return [...menu?.items ?? [], ...menu?.sections?.flatMap(group => group.items) ?? []];
}

test('independent menu and footer switches preserve published entries and their targets', () => {
  const snapshot = JSON.stringify([marketingHeaderNavigation, marketingFooterNavigation]);
  const header = cinemaHeader();
  const footer = cinemaFooter();
  assert.deepEqual(header.links, marketingHeaderNavigation.links);
  for (const [section, before] of Object.entries(marketingHeaderNavigation.dropdowns)) {
    const after = header.dropdowns[section];
    assert.deepEqual(after?.allHref, before?.allHref);
    preserves(entries(before), entries(after));
  }
  for (const key of ['models', 'examples', 'comparisons', 'assistants'] as const) {
    preserves(marketingFooterNavigation[key], footer[key]);
  }
  assert.equal(JSON.stringify([marketingHeaderNavigation, marketingFooterNavigation]), snapshot);
  const published = createPublishedComparisonSlugLookup(listRuntimeModels());
  for (const {key} of [...footer.comparisons, ...header.dropdowns.compare!.items]) assert.ok(published(key), key);
  assert.equal(entries(header.dropdowns.connect).filter(entry => entry.key === 'mcp-docs').length, 1);
  assert.deepEqual(header.dropdowns.connect?.items[0].href, '/integrations/chatgpt');
  assert.ok(footer.examples.some(entry => entry.key === 'hailuo'));
  assert.ok(footer.comparisons.some(entry => entry.key === 'magi-2-vs-seedance-2-5'));
});

for (const locale of ['en', 'fr', 'es'] as const) {
  test(`${locale} recommendations agree across the home, header and footer`, () => {
    const header = cinemaHeader(locale).dropdowns.compare!.items;
    const footer = cinemaFooter(locale).comparisons;
    const published = createPublishedComparisonSlugLookup(listRuntimeModels());
    const expected = locale === 'en' ? 'seedance-2-5-vs-wan-3' : 'kling-v4-vs-wan-3-prime';
    const featured = cinemaComparisons(locale);
    assert.ok(featured.some(([slug]) => slug === expected));
    for (const list of [header, footer]) {
      assert.equal(new Set(list.map(item => item.key)).size, list.length);
      assert.equal(list.length, list === header ? 17 : 11);
      for (const { key } of list) {
        assert.ok(published(key), key);
        assert.ok(isComparisonIndexable(locale, key), key);
      }
      for (const [slug, label] of featured) {
        const entry = list.find(item => item.key === slug);
        assert.equal(entry?.label, label);
        assert.deepEqual(entry.href, { pathname: '/ai-video-engines/[slug]', params: { slug } });
        assert.deepEqual(entry.comparisonBrands?.map(brand => brand.id), slug.split('-vs-'));
        for (const brand of entry.comparisonBrands!) assert.ok(getPartnerBrandMark(brand), brand.id);
      }
    }
  });
}
