import assert from 'node:assert/strict';
import test from 'node:test';
import { getHubComparisonSlugsForSitemap, getPopularComparisons } from '../frontend/lib/compare-hub/data';
import { getIndexableComparisonLocales, isComparisonIndexable } from '../frontend/lib/compare-hub/indexation';
import { buildLlmsModelDiscoveryProjection } from '../frontend/lib/seo/llms-text';
import { compareDecision, compareGenerationNotice } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-decision';
import { comparisonReferences, comparisonEvidenceSchema } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-references';
import { buildRelatedComparisonLinks } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-related-links';
import { resolveEngines } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-routing';
import { buildSpecValues } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-spec-values';
import { getComparePageOverride } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-overrides';
import { featuredModelComparisons } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-discovery';

const launches = [
  'happywan-vs-kling-v4-5-preview', 'kling-v4-5-preview-vs-wan-3',
  'kling-v4-vs-kling-v4-5-preview', 'kling-v4-5-preview-vs-seedance-2-6',
  'happywan-vs-seedance-2-6', 'kling-v4-vs-seedance-2-6', 'magi-2-vs-seedance-2-6',
  'seedance-2-5-vs-seedance-2-6', 'seedance-2-6-vs-wan-3', 'kling-v4-vs-wan-3',
];

test('every indexed comparison links to canonical published neighbors in its own language', () => {
  const published = new Set(getHubComparisonSlugsForSitemap());
  for (const slug of published) {
    for (const locale of getIndexableComparisonLocales(slug)) {
      const pairs = buildRelatedComparisonLinks(slug, locale).map(link => link.href.params.slug);
      assert.ok(pairs.length, locale + ' ' + slug);
      assert.equal(new Set(pairs).size, pairs.length);
      for (const pair of pairs) {
        assert.notEqual(pair, slug);
        assert.ok(published.has(pair) && isComparisonIndexable(locale, pair), locale + ' ' + pair);
      }
    }
  }
});

test('featured launch pairs have localized answers, hub, sitemap, model and llms discovery', () => {
  const slugs = getHubComparisonSlugsForSitemap();
  const featured = getPopularComparisons();
  const discovery = buildLlmsModelDiscoveryProjection();
  assert.ok(slugs.every(slug => !slug.includes('seedance-2-6-flash')));
  for (const slug of launches) {
    assert.ok(slugs.includes(slug) && featured.some(pair => pair.slug === slug), slug);
    assert.ok(discovery.primaryComparisons.some(item => item.slug === slug), slug);
    assert.deepEqual(getIndexableComparisonLocales(slug), ['en', 'fr', 'es']);
    for (const locale of getIndexableComparisonLocales(slug)) {
      const page = getComparePageOverride(locale, slug);
      assert.ok(page?.decisionSummary && page.meta?.description && page.meta.title);
      assert.ok((page.faq?.items.length ?? 0) >= 2);
    }
  }
  for (const locale of ['en', 'fr', 'es'] as const) {
    const authored = ['/ai-video-engines/kling-v4-vs-kling-v4-5-preview', '/ai-video-engines/kling-v4-5-preview-vs-seedance-2-6'];
    const extra = featuredModelComparisons('kling-v4-5-preview', locale, authored);
    assert.deepEqual(extra.map(link => link.href.split('/').pop()), [
      'happywan-vs-kling-v4-5-preview', 'kling-v4-5-preview-vs-wan-3',
    ]);
  }
  const links = featuredModelComparisons('happywan', 'fr', ['/fr/comparatif/happywan-vs-seedance-2-5?order=happywan']);
  assert.ok(links.some(link => link.href === '/comparatif/happywan-vs-seedance-2-6'));
  assert.ok(links.length <= 2 && links.every(link => !link.href.includes('?') && !link.href.endsWith('seedance-2-5')));
  assert.deepEqual(featuredModelComparisons('seedance-2-6-flash', 'fr', []), []);
});

test('only visible public evidence is cited, with specific localized model identities', () => {
  const { left, right } = resolveEngines('happywan-vs-seedance-2-6')!;
  const bad = ['internal note', 'https://fal.ai/models/private', 'http://docs.byteplus.com/a',
    'https://ai.byteplus.com/docs/test?token=x', 'https://user@docs.byteplus.com/a',
    'https://docs.byteplus.com.evil.example/a', 'https://docs.byteplus.com/en/docs/ModelArk/seedance-2-5'];
  const sources = [left, right].map(entry => ({ name: entry.marketingName, urls: [...bad] }));
  assert.equal(comparisonEvidenceSchema('fr', comparisonReferences('fr', left, right, sources)).citation, undefined);
  const url = 'https://ai.byteplus.com/ark/region%3Aap-southeast-1/docs/seedance-2-5-and-2-6';
  sources[1].urls.push(url, url);
  const refs = comparisonReferences('fr', left, right, sources);
  assert.equal(refs[0].documentation, undefined);
  assert.equal(refs[1].documentation, url);
  const schema = comparisonEvidenceSchema('fr', refs);
  assert.deepEqual(schema.citation, [{ '@type': 'WebPage', url }]);
  assert.deepEqual(schema.about.map(item => item.url), ['https://maxvideoai.com/fr/modeles/happywan', 'https://maxvideoai.com/fr/modeles/seedance-2-6']);
});

test('generated answers compare like modes and never recommend a disabled engine', () => {
  const { left, right } = resolveEngines('happywan-vs-seedance-2-6')!;
  const a = buildSpecValues(left, undefined);
  const b = buildSpecValues(right, undefined);
  assert.match(compareDecision('fr', left, right, a, b) ?? '', /HappyWan.*45 s.*Seedance 2.6.*30 s/);
  const disabled = { ...left, surfaces: { ...left.surfaces, app: { enabled: false } } };
  assert.match(compareDecision('fr', disabled, right, a, b) ?? '', /choisissez Seedance 2.6/);
  const otherMode = { ...a, generationDurations: [{ mode: 'extend', seconds: [100] }] };
  assert.equal(compareDecision('en', left, left, a, otherMode), undefined);
});

test('archived comparisons distinguish historical results from current generation in every authored FAQ', () => {
  const historical = {
    en: /archived|closed .* to new generations/i,
    fr: /archivé|ne permet plus de générer/i,
    es: /archivado|ya no permite generar/i,
  };
  for (const slug of getHubComparisonSlugsForSitemap()) {
    const { left, right } = resolveEngines(slug)!;
    if (![left, right].some(model => model.surfaces?.app?.enabled === false)) continue;
    for (const locale of ['en', 'fr', 'es'] as const) {
      const notice = compareGenerationNotice(locale, left, right);
      const context = locale + ' ' + slug;
      assert.ok(notice?.includes(left.marketingName) && notice.includes(right.marketingName), context);
      const faq = getComparePageOverride(locale, slug)?.faq;
      if (faq) {
        const answers = faq.items.slice(0, 6).flatMap(item => item.answer).join(' ');
        assert.match(answers, historical[locale], context);
      }
    }
  }
});

test('published editorial copy keeps internal production notes out of visible answers and metadata', () => {
  const internal = /\bpending\b|\bpendientes?\b|en attente|scorecard.only|copy de decision|decision copy|not shown yet|will be added later|MaxVideoAI (?:has closed|ne permet plus|ya no permite)/i;
  for (const slug of getHubComparisonSlugsForSitemap()) {
    for (const locale of ['en', 'fr', 'es'] as const) {
      const content = getComparePageOverride(locale, slug);
      if (content) assert.doesNotMatch(JSON.stringify(content), internal, locale + ' ' + slug);
    }
  }
});
