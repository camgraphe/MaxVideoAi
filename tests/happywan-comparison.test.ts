import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';

import { CompareScoreGrid } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_components/CompareScoreGrid';
import { buildComparisonMetrics } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-scorecard';
import { resolveComparePublicationRobots } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-metadata';
import { getComparePageOverride } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-overrides';
import { resolveEngines } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-routing';
import { buildCompareSpecRows, selectCapabilityScoreboardRows } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-spec-rows';
import { buildSpecValues, isPending } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-spec-values';
import { getComparisonLaunchReview } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-score-copy';
import { computeOverall } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-score-utils';
import { CATALOG, EXCLUDED_ENGINE_SLUGS } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-config';
import { loadEngineKeySpecs, loadEngineScores } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-data-loaders';
import { getHubComparisonSlugsForSitemap, getPopularComparisons, getSuggestedOpponentSlugs } from '../frontend/lib/compare-hub/data';

(globalThis as typeof globalThis & { React: typeof React }).React = React;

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
  for (const slug of [
    'happywan-vs-happywan-prime',
    'happywan-vs-wan-3',
    'happywan-vs-kling-v4',
    'happy-horse-1-1-vs-happywan',
  ]) {
    assert.ok(published.includes(slug));
    for (const locale of locales) assert.equal(resolveComparePublicationRobots(locale, slug), undefined, slug);
  }
  for (const slug of [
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

test('comparable video models supply verified display specs and HappyWan preserves its actual output contract', async () => {
  const displaySpecs = await loadEngineKeySpecs();
  const entries = CATALOG.filter(entry => entry.surfaces?.modelPage?.indexable &&
    entry.surfaces.compare?.includeInHub && !EXCLUDED_ENGINE_SLUGS.has(entry.modelSlug));
  assert.ok(entries.some(entry => entry.modelSlug === 'happywan'));

  for (const entry of entries) {
    const authored = displaySpecs.get(entry.modelSlug) ?? displaySpecs.get(entry.engineId);
    const specs = buildSpecValues(entry, authored?.keySpecs);
    for (const [key, value] of Object.entries(specs)) {
      if (typeof value !== 'string') continue;
      assert.equal(isPending(value), false, `${entry.modelSlug} · ${key}`);
    }
    if (entry.engine?.modes?.includes('extend')) assert.ok(specs.extensionDuration, entry.modelSlug);

    if (entry.modelSlug === 'happywan' || entry.modelSlug === 'happywan-prime') {
      assert.equal(specs.fpsOptions, '24 fps');
      assert.equal(specs.outputFormats, 'MP4 (H.264)');
      assert.equal(specs.lipSync, 'Prompt-directed native dialogue');
      assert.equal(specs.nativeAudioGeneration, 'Optional');
      assert.equal(specs.extensionDuration, '2–45 s');
    }
    if (entry.modelSlug === 'wan-3' || entry.modelSlug === 'wan-3-prime') {
      assert.equal(specs.extensionDuration, '2–30 s');
      assert.equal(specs.extensionCombinedLimit, 30);
    }
  }
});

test('the shared HappyWan launch grade follows both variants across comparisons', () => {
  const review = getComparisonLaunchReview('happywan', 'seedance-2-5');
  assert.ok(review);
  assert.equal(review.modelSlug, 'happywan');
  assert.equal(review.score, 9.3);
  assert.equal(review.date, '2026-12-07');
  for (const opponent of ['seedance-2-5', 'wan-3', 'happywan-prime', 'happy-horse-1-1', 'seedance-2-5-flash']) {
    assert.equal(getComparisonLaunchReview('happywan', opponent, 'happywan'), review);
    assert.equal(getComparisonLaunchReview(opponent, 'happywan', 'happywan'), review);
  }
  const prime = getComparisonLaunchReview('happywan-prime', 'happywan', 'happywan-prime');
  assert.equal(prime?.modelSlug, 'happywan-prime');
  assert.equal(prime.score, review.score);
  assert.equal(getComparisonLaunchReview('happywan', 'happywan-prime', 'happywan-prime'), prime);
  assert.equal(getComparisonLaunchReview('happywan-prime', 'seedance-2-5'), prime);
  assert.equal(getComparisonLaunchReview('seedance-2-5-flash', 'happywan-prime'), prime);
  assert.equal(getComparisonLaunchReview('happywan-prime', 'wan-3', 'happywan-prime'), prime);
  assert.equal(getComparisonLaunchReview('happywan-prime', 'wan-3', 'wan-3'), undefined);
  assert.equal(getComparisonLaunchReview('seedance-2-5', 'wan-3'), undefined);
});

test('the capabilities launch preserves historical Seedance scores and omits unreviewed HappyWan scores', async () => {
  const scores = await loadEngineScores();
  assert.equal(scores.get('happywan'), undefined);
  assert.equal(scores.get('happywan-prime'), undefined);
  const seedance = scores.get('seedance-2-5');
  assert.equal(seedance?.last_updated, '2026-08-08');
  assert.equal(computeOverall(seedance), 9.1);
  assert.equal(computeOverall(scores.get('wan-3')), 8.1);
  assert.equal(computeOverall(scores.get('happy-horse-1-1')), 8.3);
});

test('each reviewed comparison uses the standard score cells and retains localized evidence', async () => {
  const scores = await loadEngineScores();
  const pairs = [
    mainPair, 'happywan-vs-wan-3', 'happywan-vs-happywan-prime', 'happy-horse-1-1-vs-happywan',
    'happywan-vs-seedance-2-5-flash', 'happywan-prime-vs-seedance-2-5', 'happywan-prime-vs-seedance-2-5-flash',
  ];
  const speeds = { happywan: /221[.,]5/, 'happywan-prime': /82[.,]7/ };
  for (const slug of pairs) {
    const pair = resolveEngines(slug);
    assert.ok(pair, slug);
    const { left: { modelSlug: first }, right: { modelSlug: second } } = pair;
    for (const [left, right] of [[first, second], [second, first]]) {
      for (const locale of locales) {
        const metrics = buildComparisonMetrics({
          compareCopy: {}, activeLocale: locale, pairHasNativeAudio: true,
          leftScore: scores.get(left) ?? null, rightScore: scores.get(right) ?? null,
          leftLaunchReview: getComparisonLaunchReview(left, right, left),
          rightLaunchReview: getComparisonLaunchReview(left, right, right),
          speedScores: { leftScore: null, rightScore: null },
        });
        assert.equal(metrics.length, 10);
        const html = renderToStaticMarkup(React.createElement(CompareScoreGrid, {
          metrics, locale, leftName: left, rightName: right, missingLabel: '—',
        }));
        const document = new JSDOM(html).window.document;
        for (const [side, model, column] of [['left', left, 1], ['right', right, 2]] as const) {
          const cells = [...document.querySelectorAll('tbody tr')].map(row => row.children[column]);
          assert.ok(cells.every(cell => cell.querySelector('.compare-score-cell')?.children.length === 3));
          if (model === 'happywan' || model === 'happywan-prime') {
            assert.ok(cells.every(cell => !cell.textContent?.includes('≈')), model);
            const evidence = side === 'left' ? 'leftEvidence' : 'rightEvidence';
            const value = side === 'left' ? 'leftValue' : 'rightValue';
            const textIndex = metrics.findIndex(metric => metric.id === 'text_ui_legibility');
            const speedIndex = metrics.findIndex(metric => metric.id === 'speed_stability');
            assert.equal(metrics[textIndex][value], model === 'happywan' ? 8 : 7);
            assert.match(metrics[textIndex][evidence] ?? '', model === 'happywan' ? /HOLD, CLEARED, ITEM 06/ : /GAS .* EATS/);
            assert.equal(metrics[speedIndex][value], null);
            assert.match(metrics[speedIndex][evidence] ?? '', speeds[model]);
            assert.equal(cells[speedIndex].querySelector('.compare-score-number')?.textContent, model === 'happywan' ? '218–240 s' : '83–167 s');
            assert.match(cells[speedIndex].textContent ?? '', /480p/);
            assert.doesNotMatch(cells[speedIndex].textContent ?? '', /\/10/);
            assert.equal(cells[speedIndex].querySelector('.compare-score-track'), null);
            assert.ok(cells.every((cell, index) => index === speedIndex || cell.querySelector('.compare-score-number small')?.textContent === '/10'), model);
          } else {
            const existing = scores.get(model);
            assert.ok(existing, model);
            assert.ok(cells.every(cell => cell.textContent?.includes('/10')), model);
            assert.ok(cells.every(cell => Boolean(cell.textContent?.includes('≈')) === (existing.reviewStatus === 'editorial-estimated')), model);
          }
        }
        document.defaultView?.close();
      }
    }
  }
});

test('qualified delivery medians stay separate from the launch trials and ratings in both orders', () => {
  const standard = getComparisonLaunchReview('happywan', 'wan-3', 'happywan')!;
  const prime = getComparisonLaunchReview('happywan', 'happywan-prime', 'happywan-prime')!;
  const latency = { engineId: 'happywan', modelSlug: 'happywan', medianDurationMs: 412300, p90DurationMs: 825000, asOf: '2026-12-20T14:00:00Z' };
  const shared = { leftScore: null, rightScore: null, compareCopy: {}, activeLocale: 'fr' as const,
    pairHasNativeAudio: true, speedScores: { leftScore: null, rightScore: null } };
  const getSpeed = (inputs: Parameters<typeof buildComparisonMetrics>[0]) =>
    buildComparisonMetrics(inputs).find(metric => metric.id === 'speed_stability')!;
  const a = getSpeed({ ...shared, leftLaunchReview: standard, leftLatency: latency });
  const b = getSpeed({ ...shared, rightLaunchReview: standard, rightLatency: latency });
  assert.equal(a.leftValue, null);
  assert.equal(b.rightValue, null);
  assert.deepEqual(a.leftTiming, { value: '412 s', label: 'Médiane 30 j' });
  assert.deepEqual(b.rightTiming, a.leftTiming);
  const variants = getSpeed({ ...shared, leftLaunchReview: prime, rightLaunchReview: standard, rightLatency: latency });
  assert.deepEqual(variants.leftTiming, { value: '83–167 s', label: '3 essais · 480p' });
  assert.deepEqual(variants.rightTiming, { value: '218–240 s', label: '3 essais · 480p' });
});
