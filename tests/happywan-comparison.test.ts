import assert from 'node:assert/strict';
import test from 'node:test';

import { resolveComparePublicationRobots } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-metadata';
import { getComparePageOverride } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-overrides';
import { resolveEngines } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-routing';
import { buildCompareSpecRows, selectCapabilityScoreboardRows } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-spec-rows';
import { buildSpecValues } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-spec-values';
import { getComparisonLaunchReview } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-score-copy';
import { computeOverall } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-score-utils';
import { loadEngineScores } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-data-loaders';
import { getHubComparisonSlugsForSitemap, getPopularComparisons, getSuggestedOpponentSlugs } from '../frontend/lib/compare-hub/data';

const mainPair = 'happywan-vs-seedance-2-5';
const locales = ['en', 'fr', 'es'] as const;

test('the localized HappyWan and Seedance matchup leads comparison discovery', () => {
  assert.equal(getPopularComparisons()[0]?.slug, mainPair);
  assert.equal(getSuggestedOpponentSlugs('happywan')[0], 'seedance-2-5');
  assert.equal(getSuggestedOpponentSlugs('seedance-2-5')[0], 'happywan');
  assert.ok(getHubComparisonSlugsForSitemap().includes(mainPair));

  for (const locale of locales) {
    const copy = getComparePageOverride(locale, mainPair);
    assert.ok(copy?.capabilityScoreboard?.title, locale);
    assert.match(copy.decisionSummary ?? '', /45\s*s/, locale);
    assert.match(copy.quickVerdict?.body ?? '', /Draft/, locale);
    assert.equal(resolveComparePublicationRobots(locale, mainPair), undefined, locale);
    const localModelBase = { en: '/models', fr: '/fr/modeles', es: '/es/modelos' }[locale];
    assert.deepEqual(copy.primaryLinks?.slice(0, 2).map(item => item.href), [localModelBase + '/happywan', localModelBase + '/seedance-2-5']);
  }
});

test('the HappyWan family keeps its core published pairs and generic variants accessible by URL', () => {
  const published = getHubComparisonSlugsForSitemap();
  for (const slug of ['happywan-vs-happywan-prime', 'happywan-vs-wan-3']) {
    assert.ok(published.includes(slug));
    for (const locale of locales) assert.equal(resolveComparePublicationRobots(locale, slug), undefined, slug);
  }
  for (const slug of [
    'happy-horse-1-1-vs-happywan',
    'happywan-prime-vs-seedance-2-5',
    'happywan-vs-seedance-2-5-flash',
    'happywan-prime-vs-seedance-2-5-flash',
  ]) {
    assert.ok(resolveEngines(slug), slug);
    assert.ok(!published.includes(slug), slug);
    for (const locale of locales) assert.deepEqual(resolveComparePublicationRobots(locale, slug), { index: false, follow: true }, slug);
  }
});

test('the capability scoreboard compares configured limits and follows the selected column order', () => {
  const pair = resolveEngines(mainPair);
  assert.ok(pair);
  const { left, right } = pair;
  const pricing = { headline: 'Data pending', subline: null, prices: [] };
  for (const locale of locales) {
    const buildRows = (first: typeof left, second: typeof right) => selectCapabilityScoreboardRows(buildCompareSpecRows({
      left: first,
      right: second,
      leftSpecs: buildSpecValues(first, undefined),
      rightSpecs: buildSpecValues(second, undefined),
      leftPricingDisplay: pricing,
      rightPricingDisplay: pricing,
      pairHasNativeAudio: true,
      activeLocale: locale,
      specLabels: {},
      withCapabilityScoreboard: true,
    })).map(({ key, left: a, right: b }) => [key, a, b]);
    const expected = [
      ['maxDuration', '45 s', '30 s'],
      ['referenceImages', '50', '30'],
      ['maxResolution', '1080p', '4K'],
      ['nativeDraft', 'Not supported', '480p → 1080p / 4K'],
    ];
    assert.deepEqual(buildRows(left, right), expected);
    assert.deepEqual(buildRows(right, left), expected.map(([key, a, b]) => [key, b, a]));
  }
});

test('one launch editorial grade follows HappyWan Standard only in its three reviewed comparisons', () => {
  const review = getComparisonLaunchReview('happywan', 'seedance-2-5');
  assert.ok(review);
  assert.equal(review.modelSlug, 'happywan');
  assert.equal(review.score, 9.3);
  assert.equal(review.date, '2026-12-07');
  for (const opponent of ['seedance-2-5', 'wan-3', 'happywan-prime']) {
    assert.equal(getComparisonLaunchReview('happywan', opponent), review);
    assert.equal(getComparisonLaunchReview(opponent, 'happywan'), review);
  }
  assert.equal(getComparisonLaunchReview('happywan', 'happy-horse-1-1'), undefined);
  assert.equal(getComparisonLaunchReview('happywan-prime', 'seedance-2-5'), undefined);
  assert.equal(getComparisonLaunchReview('seedance-2-5', 'wan-3'), undefined);
});

test('the capabilities launch preserves historical Seedance scores and omits unreviewed HappyWan scores', async () => {
  const scores = await loadEngineScores();
  assert.equal(scores.get('happywan'), undefined);
  assert.equal(scores.get('happywan-prime'), undefined);
  const seedance = scores.get('seedance-2-5');
  assert.equal(seedance?.last_updated, '2026-08-08');
  assert.equal(computeOverall(seedance), 9.1);
});
