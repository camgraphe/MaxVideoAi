import assert from 'node:assert/strict';
import test from 'node:test';

import { KLING_V45_ID as id, KLING_V45_ASPECT_RATIOS, KLING_V45_RESOLUTIONS } from '../frontend/src/config/fal-engines/kling-v4-5-preview';
import { locales } from '../frontend/i18n/locales';
import { buildLlmsModelDiscoveryProjection } from '../frontend/lib/seo/llms-text';
import { getPublishedComparisonSlugs } from '../frontend/lib/compare-hub/data';
import { loadBenchmarkLabStaticData } from '../frontend/server/benchmark-lab-data';
import methodology from '../data/benchmarks/benchmark-methodology.v1.json' with { type: 'json' };
import evidence from '../data/benchmarks/kling-v4-5-preview-evidence.v1.json' with { type: 'json' };
import scoreIndex from '../data/benchmarks/engine-scores.v1.json' with { type: 'json' };
import films from '../frontend/config/kling-v4-5-preview-reviewed-films.json' with { type: 'json' };
import { computeBenchmarkOverall, resolvePublishedOverall } from '../frontend/lib/benchmark-overall';
import { computeOverall as compareOverall } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-score-utils';
import { computeOverall as catalogOverall, loadEngineScores as loadCatalog } from '../frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-utils';
import { loadAppEngineScoreMap, loadAppEngineScoreReviewMap } from '../frontend/src/server/engine-scores';
import { resolvePublicModelScenario } from '../frontend/server/pricing/quote-public-model-scenario';
import { buildBenchmarkPageData } from '../frontend/app/(localized)/[locale]/(marketing)/benchmarks/_lib/benchmark-page-data';
import { loadHubEngineScoreData } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_lib/ai-video-engines-scores';
import { CATALOG_BY_SLUG, ENGINE_OPTIONS, PRICING_ENGINES, SCOREBOARD_ONLY_COMPARISONS, SHOWDOWNS } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-config';
import { loadEngineKeySpecs, loadEngineScores } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-data-loaders';
import { buildSpecValues, localizeSpecDetailValue } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-spec-values';
import { buildCompareSpecRows, selectCapabilityScoreboardRows } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-spec-rows';
import { buildComparisonExport } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-export';
import { getComparePageOverride } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-overrides';
import { getCanonicalCompareSlug, resolveEngines, reverseCompareSlug } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-routing';
import { comparisonReferences, comparisonEvidenceSchema } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-references';
import { buildRelatedComparisonLinks } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-related-links';
import { resolvePricingDisplay } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-pricing';
import { computeComparePricingPoints, getCompareReferenceDuration } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-pricing-scenarios';
import { formatCompareReferencePrice } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-pricing-copy';
import samePrompt from '../frontend/config/compare-same-prompt.json' with { type: 'json' };
import trials from '../frontend/config/compare-generation-trials.json' with { type: 'json' };

const pairs = [
  'kling-v4-vs-kling-v4-5-preview', 'kling-v4-5-preview-vs-seedance-2-6',
  'happywan-vs-kling-v4-5-preview', 'kling-v4-5-preview-vs-wan-3',
];
const referenceCounts: Record<string, string> = { 'kling-v4': '10', 'seedance-2-6': '30', happywan: '50', 'wan-3': '10' };
const official = 'https://kling.ai/feature/kling-4-5-preview';

test('the 480p editorial review has its own eleven assessments and includes the held-back take', () => {
  const rows = scoreIndex.scores.filter(row => row.modelSlug === id);
  assert.equal(rows.length, 1);
  const [row] = rows;
  const review = evidence.editorialReview;
  assert.equal(row.evidenceFile, id + '-evidence.v1.json');
  assert.equal(row.last_updated, evidence.reviewedAt);
  assert.equal(evidence.modelSlug, id);
  assert.equal(evidence.modelVersion, 'kling/v4.5-preview');
  assert.equal(review.controlledBenchmark, false);
  assert.equal(review.independentReviewCompleted, false);
  assert.equal(review.promptPackCompleted, false);
  assert.deepEqual(review.overallFields, methodology.overallFormula.fields);
  assert.equal(review.overall, 9.2);
  assert.equal(review.technicalMean, 8.7);
  assert.equal(resolvePublishedOverall(row), review.overall);
  assert.equal(computeBenchmarkOverall(row), review.technicalMean);
  assert.equal(review.ownedQualityScoredSamples, 13);
  assert.equal(evidence.sources.length, review.ownedQualityScoredSamples);
  assert.equal(review.publicSamples, 12);
  for (const [slot, film] of Object.entries(films)) {
    const source = evidence.sources.find(item => item.id === slot);
    assert.ok(source);
    assert.equal(source.sha256, film.sha256);
    assert.equal(source.resolution, '480p');
    assert.equal(source.durationSec, film.durationSec);
    assert.equal(source.mode, film.mode);
  }
  const sources = new Set(evidence.sources.map(source => source.id));
  assert.equal(sources.size, 13);
  assert.ok(sources.has('held-back-portrait'));
  assert.equal(Object.keys(films).length, review.publicSamples);
  assert.deepEqual(Object.keys(evidence.criterionAssessments).sort(), methodology.criteria.map(c => c.id).sort());
  for (const [key, assessment] of Object.entries(evidence.criterionAssessments)) {
    const criterion = key as keyof typeof evidence.criterionAssessments;
    assert.equal(row[criterion], assessment.score);
    assert.equal(row.reviewConfidence?.[criterion], assessment.confidence);
    assert.ok(assessment.score > 0 && assessment.score <= 10 && assessment.rationale.length >= 20);
    assert.ok(assessment.sourceIds.length && assessment.sourceIds.every(slot => sources.has(slot)));
  }
  assert.equal(evidence.criterionAssessments.textRendering.confidence, 'low');
  assert.doesNotMatch(JSON.stringify(evidence), /job_|camgraph|ownerId|[?&]X-Amz-|localhost|@[a-z]+\./i);
});

test('the catalogue, Create, benchmark, hub and comparison share the editorial grade without copying trial times', async () => {
  const [data, app, hub, scores] = await Promise.all([
    loadBenchmarkLabStaticData(), loadAppEngineScoreMap(), loadHubEngineScoreData(), loadEngineScores(),
  ]);
  const page = buildBenchmarkPageData(data, { status: 'unavailable', windowDays: 30, asOf: null, rows: [] });
  const [catalog, reviews] = await Promise.all([loadCatalog(), loadAppEngineScoreReviewMap()]);
  const benchmark = page.scores.find(row => row.modelSlug === id);
  assert.ok(benchmark?.review?.assigned);
  assert.equal(Object.values(benchmark.metrics).filter(Number.isFinite).length, 11);
  for (const grade of [benchmark.overall, app[id], catalogOverall(catalog.get(id)), hub.scores.get(id), compareOverall(scores.get(id))]) {
    assert.equal(grade, 9.2);
  }
  for (const status of [reviews[id], hub.reviews[id], scores.get(id)?.review?.status]) {
    assert.equal(status, 'editorial-estimated');
  }
  for (const locale of locales) {
    assert.equal(benchmark.review.disclosure[locale], evidence.publicCopy[locale]);
    assert.ok(evidence.publicCopy[locale].length < 130);
  }
  assert.equal(hub.launchScores[id], undefined);
  assert.equal(Object.hasOwn(trials, id), false);
  assert.ok(!page.launchScores.some(row => row.modelSlug === id));
  assert.ok(scores.has('kling-v4'));
  const rows = page.specs.filter(row => row.modelSlug === id);
  assert.equal(rows.length, 1);
  assert.deepEqual(rows[0].inputModes, ['textToVideo', 'imageToVideo']);
  assert.equal(rows[0].sourceUrl, official);
  assert.equal(rows[0].nativeDraft, '480p → 1080p');
  const entry = CATALOG_BY_SLUG.get(id)!;
  const specs = buildSpecValues(entry, data.specs.find(item => item.modelSlug === id)?.keySpecs);
  assert.equal(specs.maxDuration, '45 s');
  assert.equal(specs.maxResolution, KLING_V45_RESOLUTIONS.join(' / '));
  assert.equal(specs.aspectRatios, KLING_V45_ASPECT_RATIOS.filter(value => value !== 'auto').join(' / '));
  assert.deepEqual(specs.generationDurations, ['t2v', 'i2v'].map(mode => ({
    mode, seconds: Array.from({ length: 43 }, (_, index) => index + 3),
  })));
  assert.match(specs.firstLastFrame, /optional end image/);
  assert.match(specs.nativeAudioGeneration, /every clip/);
  assert.equal(specs.referenceVideo, 'Not supported');
  assert.equal(specs.videoToVideo, 'Not supported');
  assert.equal(specs.extensionDuration, 'Not supported');
  for (const locale of ['fr', 'es'] as const) {
    for (const value of [specs.nativeAudioGeneration, specs.referenceImageStyle, specs.fpsOptions, specs.cameraMotionControls]) {
      assert.notEqual(localizeSpecDetailValue(value, locale, { pending: '', supported: '', notSupported: '' }), value);
    }
  }
});

test('all four Kling 4.5 Preview comparisons cite their sources and keep paired video disabled', async () => {
  const specs = await loadEngineKeySpecs();
  assert.ok(specs.get(id)?.sources?.includes('https://kling.ai/document-api/api/video/4-5-preview/draft-to-video'));
  assert.ok(ENGINE_OPTIONS.some(option => option.value === id && option.label === 'Kling 4.5 Preview'));
  assert.equal(buildLlmsModelDiscoveryProjection().currentModels.find(row => row.id === id)?.href, 'https://maxvideoai.com/models/' + id);
  assert.deepEqual(getPublishedComparisonSlugs().filter(slug => slug.split('-vs-').includes(id)).sort(), [...pairs].sort());
  for (const slug of pairs) {
    const { left, right } = resolveEngines(slug)!;
    assert.equal(getCanonicalCompareSlug(reverseCompareSlug(slug)!)?.canonicalSlug, slug);
    assert.ok(SCOREBOARD_ONLY_COMPARISONS.includes(slug));
    assert.equal(SHOWDOWNS[slug], undefined);
    assert.equal(Object.hasOwn(samePrompt, slug), false);
    for (const locale of locales) {
      const copy = getComparePageOverride(locale, slug)!;
      assert.equal(copy.showReferencePrice, true);
      assert.match(copy.decisionSummary!, /45/);
      assert.match(copy.decisionSummary!, slug.startsWith('happywan-') ? /HappyWan/ : /30/);
      assert.match(copy.decisionSummary!, /480p/);
      assert.match(copy.decisionSummary!, /1080p/);
      assert.match(copy.decisionSummary!, /deadline|heure limite|hora límite/);
      assert.match(copy.capabilityScoreboard!.scoreNote!, /about an hour|environ une heure|cerca de una hora/);
      assert.doesNotMatch(JSON.stringify(copy), /\b(?:7|14) (days|jours|días)/);
      assert.doesNotMatch(JSON.stringify(copy), /\$\d|USD|same prompt|même prompt|mismo prompt/i);
      const urls = [left, right].map(entry => ({ name: entry.marketingName, urls: specs.get(entry.modelSlug)?.sources ?? [] }));
      const references = comparisonReferences(locale, left, right, urls);
      assert.equal(references.find(source => source.name === 'Kling 4.5 Preview')?.documentation, official);
      const citations = comparisonEvidenceSchema(locale, references).citation;
      assert.equal(citations?.length, 2);
      assert.ok(citations?.some(source => source.url === official));
      const related = buildRelatedComparisonLinks(slug, locale).map(link => link.href.params.slug);
      const neighbors = pairs.filter(other => other !== slug && related.includes(other));
      assert.equal(neighbors.length, 2, 'two distinct Kling 4.5 paths from ' + slug);
      const siblingPair = pairs.slice(0, 2).includes(slug) ? pairs.slice(0, 2) : pairs.slice(2);
      assert.ok(neighbors.some(other => siblingPair.includes(other)));
    }
  }
});

test('the Draft table and exports distinguish whole takes, framing images and separate references', async () => {
  const specs = await loadEngineKeySpecs();
  const price = { headline: '—', subline: null, prices: [] };
  for (const slug of pairs) {
    for (const order of [slug, reverseCompareSlug(slug)!]) {
      const { left, right } = resolveEngines(order)!;
      const preview = left.modelSlug === id ? 'left' : 'right';
      const other = preview === 'left' ? 'right' : 'left';
      for (const locale of locales) {
        const rows = selectCapabilityScoreboardRows(buildCompareSpecRows({
          left, right, activeLocale: locale, specLabels: {},
          leftSpecs: buildSpecValues(left, specs.get(left.modelSlug)?.keySpecs),
          rightSpecs: buildSpecValues(right, specs.get(right.modelSlug)?.keySpecs),
          leftPricingDisplay: price, rightPricingDisplay: price,
          pairHasNativeAudio: true, withCapabilityScoreboard: true,
        }));
        const draft = rows.find(row => row.key === 'nativeDraft')!;
        const references = rows.find(row => row.key === 'referenceImages')!;
        assert.doesNotMatch(JSON.stringify(rows), /data pending|données en attente|datos pendientes/i);
        assert.equal(draft[preview], '480p → 1080p');
        assert.equal(draft[other], 'Not supported');
        assert.equal(references[preview], 'Not supported');
        assert.equal(references[other], referenceCounts[(other === 'left' ? left : right).modelSlug]);
        const note = getComparePageOverride(locale, slug)!.capabilityScoreboard!.scoreNote!;
        const markdown = buildComparisonExport({
          locale, path: '/ai-video-engines/' + slug, leftName: left.marketingName, rightName: right.marketingName,
          metrics: [], specRows: rows, leftUpdated: null, rightUpdated: null,
          leftPricing: price, rightPricing: price, priceSnapshotAt: '2026-12-22', editorialReviewNote: note,
          labels: { pending: '', supported: '', notSupported: '—', na: '—' }, sources: [],
        });
        assert.equal(markdown.split(note).length, 2);
      }
    }
  }
});

test('the intro compares exact 1080p quotes in either order and quotes each Draft separately', async () => {
  for (const opponent of Object.keys(referenceCounts)) {
    const duration = getCompareReferenceDuration(PRICING_ENGINES.get(id), PRICING_ENGINES.get(opponent));
    assert.equal(duration, 5);
    for (const locale of locales) {
      const [preview, other] = await Promise.all([id, opponent].map(async slug => {
        const entry = CATALOG_BY_SLUG.get(slug)!;
        const pricing = await resolvePricingDisplay(entry, locale, PRICING_ENGINES.get(slug), engine =>
          computeComparePricingPoints(engine, duration, async input => {
            assert.ok(resolvePublicModelScenario(input), JSON.stringify(input));
            assert.equal(input.durationSec, 5);
            assert.equal(input.audio, true);
            assert.equal(input.aspectRatio, '16:9');
            const fixtureCents = input.resolution !== '1080p' ? 13 : input.modelId === id ? 77 : 91;
            return { status: 'exact', amountCents: fixtureCents, currency: 'USD' };
          }));
        return { name: entry.marketingName, pricing };
      }));
      assert.deepEqual(preview.pricing.priceRows?.map(row => row.resolution), ['480p', '1080p']);
      assert.match(formatCompareReferencePrice(preview, other, locale) ?? '', /1080p.*77.*91.*480p.*13/);
      assert.match(formatCompareReferencePrice(other, preview, locale) ?? '', /1080p.*91.*77.*480p.*13/);
      const directOnly = { ...preview.pricing, priceRows: preview.pricing.priceRows?.slice(1) };
      assert.doesNotMatch(formatCompareReferencePrice({ ...preview, pricing: directOnly }, other, locale) ?? '', /Draft|480p/);
      const draftOnly = { ...preview.pricing, priceRows: preview.pricing.priceRows?.slice(0, 1) };
      assert.equal(formatCompareReferencePrice({ ...preview, pricing: draftOnly }, other, locale), null);
    }
  }
});
