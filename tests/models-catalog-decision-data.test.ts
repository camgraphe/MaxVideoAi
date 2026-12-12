import assert from 'node:assert/strict';
import test from 'node:test';

import type { ModelGalleryCard } from '../frontend/components/marketing/ModelsGallery.tsx';
import { buildModelsCatalogDecisionData } from '../frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-decision-data.ts';

const HERO_PICK_IDS = [
  'magi-2',
  'ltx-2-5-pro',
  'wan-3-prime',
  'grok-imagine-video-1-5',
  'flux-3-max',
  'happywan',
  'kling-v4',
  'seedance-2-5',
  'seedance-2-0',
  'kling-3-pro',
  'veo-3-1',
  'happy-horse-1-1',
] as const;

const cards = HERO_PICK_IDS.map((id, index) => ({
  id,
  label: id,
  href: { pathname: '/models/[slug]', params: { slug: id } },
  overallScore: 9 - index / 10,
})) as unknown as ModelGalleryCard[];

test('the models catalog features MAGI-2 and HappyWan while retaining a bounded set of hero picks', () => {
  const decision = buildModelsCatalogDecisionData({ activeLocale: 'en', cards });

  assert.deepEqual(decision.topPicks.map(({ id }) => id), [
    'magi-2',
    'ltx-2-5-pro',
    'wan-3-prime',
    'flux-3-max',
    'happywan',
  ]);
  assert.deepEqual(decision.recommendedCards.slice(0, 3).map(({ id }) => id), ['magi-2', 'happywan', 'kling-v4']);
  assert.deepEqual(
    decision.recommendedCards
      .map(({ id }) => id)
      .filter((id) => ['seedance-2-0', 'kling-3-pro', 'veo-3-1', 'happy-horse-1-1'].includes(id)),
    ['seedance-2-0', 'kling-3-pro', 'veo-3-1'],
  );
});

test('the refreshed catalog keeps older destinations and only recommends eligible models in each language', () => {
  const previous = process.env.MAXVIDEOAI_PUBLIC_PAGES;
  const full = [...cards, { ...cards[0], id: 'wan-3', label: 'Wan 3' }];
  try {
    delete process.env.MAXVIDEOAI_PUBLIC_PAGES;
    const baseline = buildModelsCatalogDecisionData({ activeLocale: 'en', cards: full });
    process.env.MAXVIDEOAI_PUBLIC_PAGES = 'v3';
    const current = ['magi-2', 'seedance-2-5', 'happywan', 'wan-3', 'kling-v4'];
    for (const activeLocale of ['en', 'fr', 'es'] as const) {
      const result = buildModelsCatalogDecisionData({ activeLocale, cards: full });
      assert.deepEqual(result.topPicks.map(card => card.id), current);
      assert.deepEqual(result.recommendedCards.slice(0, 5).map(card => card.id), current);
      assert.ok(baseline.recommendedCards.every(card => result.recommendedCards.includes(card)));
      assert.ok(baseline.popularComparisons.every(item => result.popularComparisons.some(other => other.label === item.label)));
      assert.ok(result.popularComparisons.some(item => item.label === 'MAGI-2 vs Seedance 2.5'));
      assert.equal(result.useCases.find(item => item.id === 'image-to-video')?.best, 'Wan 3');
      assert.equal(result.useCases.find(item => item.id === 'best-value')?.href, '/pricing');
      assert.ok(result.faqItems.length >= 5);
      const subset = buildModelsCatalogDecisionData({ activeLocale, cards });
      assert.ok(!subset.topPicks.some(card => card.id === 'wan-3'));
      assert.ok(!subset.popularComparisons.some(item => item.label === 'Seedance 2.5 vs Wan 3'));
    }
  } finally {
    if (previous === undefined) delete process.env.MAXVIDEOAI_PUBLIC_PAGES;
    else process.env.MAXVIDEOAI_PUBLIC_PAGES = previous;
  }
});
