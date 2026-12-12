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
