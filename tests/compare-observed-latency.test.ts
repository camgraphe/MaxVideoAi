import assert from 'node:assert/strict';
import test from 'node:test';
import catalog from '../frontend/config/compare-generation-trials.json';
import { compareDeliveryTime, trialTiming } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-delivery-times.ts';
import { buildCompareSpecRows } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-spec-rows.ts';
import { CATALOG_BY_SLUG } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-config.ts';
import { buildSpecValues } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-spec-values.ts';

const base = {
  left: { ...CATALOG_BY_SLUG.get('seedance-2-0')!, engine: { avgDurationMs: 411000 } },
  right: { ...CATALOG_BY_SLUG.get('kling-3-4k')!, engine: { avgDurationMs: 618000 } },
  leftSpecs: buildSpecValues(CATALOG_BY_SLUG.get('seedance-2-0')!),
  rightSpecs: buildSpecValues(CATALOG_BY_SLUG.get('kling-3-4k')!),
  leftPricingDisplay: { headline: '$0.38/s', subline: null, prices: [0.38] },
  rightPricingDisplay: { headline: '$0.30/s', subline: null, prices: [0.30] },
  pairHasNativeAudio: true,
  specLabels: { observedMedian: 'Observed median (30 days)' },
  activeLocale: 'en' as const,
};

test('comparison uses qualified benchmark medians with dated P90 context and never substitutes an unqualified average', () => {
  const rows = buildCompareSpecRows({
    ...base,
    leftLatency: {
      engineId: 'seedance-2-0', modelSlug: 'seedance-2-0',
      medianDurationMs: 338000, p90DurationMs: 462000, asOf: '2026-09-04T12:00:00Z',
    },
    rightLatency: null,
  });
  const latency = rows.find((row) => row.label === 'Observed median (30 days)');
  assert.ok(latency);
  assert.equal(latency.left, '5 min 38 s');
  assert.equal(latency.right, '—');
  assert.equal(latency.rightSubline, null);
  assert.match(latency.subline ?? '', /P90 · 7 min 42 s/);
  assert.match(latency.subline ?? '', /Sep 4, 2026/);
  assert.equal(JSON.stringify(rows).includes('618s'), false);
});

test('comparison omits observed speed when neither model has a qualified benchmark sample', () => {
  const rows = buildCompareSpecRows({ ...base, left: CATALOG_BY_SLUG.get('gemini-omni-flash')!, leftLatency: null, rightLatency: null });
  assert.equal(rows.some((row) => /render time|median/i.test(row.label)), false);
  assert.equal(JSON.stringify(rows).includes('411s'), false);
});

test('smaller production sample shows its size without P90 and takes priority over documented trials', () => {
  const small = { engineId: 'seedance-2-6', modelSlug: 'seedance-2-6', medianDurationMs: 48000,
    p90DurationMs: null, sampleSize: 10, asOf: '2026-12-20T14:00:00Z' };
  const entry = CATALOG_BY_SLUG.get(small.modelSlug)!;
  for (const activeLocale of ['fr', 'es', 'en'] as const) {
    const rows = buildCompareSpecRows({ ...base, activeLocale, right: entry, rightLatency: small });
    const row = rows.find(item => item.kind === 'latency')!;
    assert.equal(row.right, '48 s');
    assert.match(row.rightSubline!, /10 (livraisons|entregas|deliveries)/);
    assert.doesNotMatch(row.rightSubline!, /P90|720p/);
    assert.equal(row.rightSublines, undefined);
    assert.match(row.sublines?.[1] ?? '', /720p/);
    const fallback = compareDeliveryTime(entry.modelSlug, null, activeLocale)!;
    assert.equal(fallback.value, '175–206 s');
    assert.match(fallback.context, /MaxVideoAI.*n = 5/);
    assert.match(fallback.lines[0], /5 s · 720p.*2026/);
    assert.doesNotMatch(fallback.context, /P90/);
  }
});

test('three valid documented runs are required, with distinct launch, supplier and application labels', () => {
  const batch = { mode: 't2v', resolution: '720p', duration: 5, fromDate: '2026-12-01', toDate: '2026-12-02', seconds: [4, 9] };
  assert.equal(trialTiming([batch], 'en'), null);
  for (const invalid of [{ mode: '' }, { resolution: '' }, { duration: 0 }, { toDate: '' }, { seconds: [0] }, { source: 'supplier' }]) {
    assert.equal(trialTiming([batch, { ...batch, seconds: [3], ...invalid }], 'en'), null);
  }
  assert.equal(trialTiming([{ ...batch, seconds: [4, 9, 5] }], 'en')?.value, '4–9 s');
  assert.match(compareDeliveryTime('kling-v4-flash', null, 'fr')!.context, /fournisseur/);
  assert.match(compareDeliveryTime('happywan-prime', null, 'fr')!.context, /Génération/);
  assert.match(compareDeliveryTime('seedance-2-5-flash', null, 'fr')!.context, /Livraison/);
  assert.equal(compareDeliveryTime('gemini-omni-flash', null, 'fr'), null);
});

test('dated historical trials retain their clock and settings across the comparison catalog', () => {
  for (const [slug, batches] of Object.entries(catalog)) {
    assert.ok(CATALOG_BY_SLUG.has(slug), slug);
    const timing = trialTiming(batches, 'en');
    assert.ok(timing, slug);
    assert.equal(timing.lines.length, batches.length);
    assert.equal(timing.context.includes('Recorded completion'), 'source' in batches[0] && batches[0].source === 'completion_log');
    assert.doesNotMatch(timing.context, /median|P90/i);
  }
  const mixed = buildCompareSpecRows({ ...base, left: CATALOG_BY_SLUG.get('seedance-2-0')!, activeLocale: 'fr' });
  assert.match(mixed.find(row => row.kind === 'latency')?.subline ?? '', /Fin enregistrée/);
});
