import assert from 'node:assert/strict';
import test from 'node:test';

import modelRoster from '../frontend/config/model-roster.json' with { type: 'json' };
import fixture from './fixtures/p1-production-routes-before.json' with { type: 'json' };
import { getHubComparisonSlugsForSitemap } from '../frontend/lib/compare-hub/data.ts';
import { getIndexableComparisonLocales } from '../frontend/lib/compare-hub/indexation.ts';

const comparisonPaths = getHubComparisonSlugsForSitemap().map(
  (slug) => `/ai-video-engines/${slug}`,
);
const modelPaths = modelRoster
  .filter(({ surfaces }) => surfaces.modelPage.indexable && surfaces.modelPage.includeInSitemap)
  .map(({ modelSlug }) => `/models/${modelSlug}`);
const dynamicPaths = new Set([...modelPaths, ...comparisonPaths]);
const newComparisons = [
  'kling-v4-vs-kling-v4-5-preview',
  'kling-v4-5-preview-vs-seedance-2-6',
  'happywan-vs-kling-v4-5-preview',
  'kling-v4-5-preview-vs-wan-3',
  'happywan-vs-seedance-2-6',
  'kling-v4-vs-seedance-2-6',
  'kling-v4-vs-wan-3',
  'magi-2-vs-seedance-2-6',
  'seedance-2-5-vs-seedance-2-6',
  'seedance-2-6-vs-wan-3',
];

test('P1 and subsequent candidates add the selected launch routes while retaining the historical inventory', () => {
  const releases = ['seedance-2-6','seedance-2-6-flash'].filter(slug => modelPaths.includes('/models/' + slug)).length;
  assert.equal(modelPaths.length - fixture.publishedModelCount, 20 + releases);
  for (const slug of newComparisons) {
    assert.ok(dynamicPaths.has(`/ai-video-engines/${slug}`), slug);
    assert.deepEqual(getIndexableComparisonLocales(slug), ['en', 'fr', 'es'], slug);
  }
  assert.equal(comparisonPaths.length - fixture.publishedComparisonCount, 23 + newComparisons.length);
  assert.equal(dynamicPaths.size - fixture.dynamicEnglishCanonicalCount, 43 + releases + newComparisons.length);

  const localizedLocCount = modelPaths.length * 3 + getHubComparisonSlugsForSitemap().reduce(
    (total, slug) => total + getIndexableComparisonLocales(slug).length,
    0,
  );
  // The Kling 4.5 Preview model joins the prior inventory in all three locales.
  assert.equal(
    localizedLocCount - fixture.localizedLocCount,
    38 - 82 + 3 + 6 + 15 + 3 + 6 + 21 + 3 + 15 + 3 + 9 + 3 + (releases + newComparisons.length) * 3,
  );
  const v4 = modelRoster.find(model => model.modelSlug === 'kling-v4');
  assert.ok(v4);
  assert.deepEqual(v4.surfaces.modelPage, { indexable: true, includeInSitemap: true });
  assert.equal(dynamicPaths.has('/models/kling-v4'), true);
  const klingImage = modelRoster.find(model => model.modelSlug === 'kling-image-v4');
  assert.ok(klingImage);
  assert.deepEqual(klingImage.surfaces.modelPage, { indexable: true, includeInSitemap: true });
  assert.equal(dynamicPaths.has('/models/kling-image-v4'), true);
  const nano21 = modelRoster.find(model => model.modelSlug === 'nano-banana-2-1');
  assert.ok(nano21);
  assert.deepEqual(nano21.surfaces.modelPage, { indexable: true, includeInSitemap: true });
  assert.equal(dynamicPaths.has('/models/nano-banana-2-1'), true);
  for (const path of fixture.expectedNewEnglishPaths) assert.equal(dynamicPaths.has(path), true, path);
  for (const path of [
    '/models/kling-v4-5-preview',
    '/models/magi-2',
    '/ai-video-engines/magi-2-vs-seedance-2-5',
    '/ai-video-engines/happywan-vs-magi-2',
    '/models/seedream-5-5',
    '/models/seedream-5-0-flash',
    '/models/flux-3-max',
    '/models/kling-v4-flash',
    '/models/gpt-image-2-6-flare',
    '/models/gpt-image-2-6-sunburst',
    '/models/happywan',
    '/models/happywan-prime',
    '/models/nano-banana-3',
    '/ai-video-engines/kling-v4-vs-kling-v4-flash',
    '/ai-video-engines/flux-3-vs-flux-3-max',
    '/ai-video-engines/seedance-2-5-vs-wan-3',
    '/ai-video-engines/minimax-h3-max-vs-seedance-2-5',
    '/ai-video-engines/happywan-vs-happywan-prime',
    '/ai-video-engines/happywan-vs-wan-3',
    '/ai-video-engines/happywan-vs-seedance-2-5',
    '/ai-video-engines/happywan-vs-kling-v4',
    '/ai-video-engines/happy-horse-1-1-vs-happywan',
  ]) assert.equal(dynamicPaths.has(path), true, path);
  for (const path of fixture.protectedEnglishPaths) assert.equal(dynamicPaths.has(path), true, path);
});

test('aliases, previews and excluded products add no sitemap route', () => {
  const magi = modelRoster.find(model => model.modelSlug === 'magi-2');
  assert.deepEqual(magi?.surfaces.modelPage, { indexable: true, includeInSitemap: true });
  for (const path of [
    '/models/gemini-omni-flash-1-1',
    '/models/gemini-omni-1-1-flash',
    '/models/gemini-omni-flash-1-0',
    '/models/minimax-h3-max-turbo',
    '/ai-video-engines/happywan-prime-vs-seedance-2-5',
  ]) {
    assert.equal(dynamicPaths.has(path), false, path);
  }
  assert.equal([...dynamicPaths].some((path) => path.toLowerCase().includes('runway')), false);
});
