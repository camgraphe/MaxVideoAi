import assert from 'node:assert/strict';
import test from 'node:test';
import { buildExamplesNextStepLinks, getExamplesMainVideoCopy } from '../frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-page-copy';
import { getCanonicalCompareSlug, resolveEngines } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-helpers';

for (const locale of ['en', 'fr', 'es'] as const) {
  test(`${locale} Veo and Hailuo journeys point to existing family comparisons`, () => {
    const pricingPath = locale === 'fr' ? '/fr/tarifs' : locale === 'es' ? '/es/precios' : '/pricing';
    for (const family of ['veo', 'hailuo']) {
      const links = buildExamplesNextStepLinks({
        appLocale: locale, locale, pricingPath, familySlug: family,
        isKlingLanding: false, isLtxLanding: false, isSeedanceLanding: false, isVeoLanding: family === 'veo',
      });
      assert.equal(new Set(links.map((link) => link.href)).size, links.length);
      assert.ok(links[0].href.endsWith(family === 'veo' ? '/seedance-2-5-flash-vs-veo-3-1-fast' : '/minimax-h3-vs-seedance-2-5-flash'));
      for (const link of links) {
        assert.ok(link.href.startsWith(locale === 'en' ? '/ai-video-engines/' : `/${locale}/`));
        const slug = link.href.split('/').pop()!;
        assert.deepEqual(link.comparison, slug.split('-vs-'), `${link.href} must show the models named by its route`);
        const canonical = getCanonicalCompareSlug(slug);
        assert.ok(canonical, `${link.href} must resolve through the comparison route`);
        assert.ok(resolveEngines(canonical.canonicalSlug), `${link.href} must resolve both published models`);
      }
      assert.ok(getExamplesMainVideoCopy(locale, family).recreationHint);
    }
    assert.equal(getExamplesMainVideoCopy(locale).recreationHint, undefined, 'the generic gallery keeps its existing copy');
    assert.equal(getExamplesMainVideoCopy(locale, 'kling').recreationHint, undefined, 'other families are outside this copy change');
  });
}

for (const locale of ['en', 'fr', 'es'] as const) {
  test(`${locale} Seedance and Veo recommendations use canonical order for links, labels and logos`, () => {
    for (const family of ['seedance', 'veo']) {
      const links = buildExamplesNextStepLinks({
        appLocale: locale, locale, pricingPath: '/pricing', familySlug: family,
        isKlingLanding: false, isLtxLanding: false,
        isSeedanceLanding: family === 'seedance', isVeoLanding: family === 'veo',
      });
      const expected = family === 'veo'
        ? [['seedance-2-5-vs-veo-3-1', 'Seedance 2.5', 'Veo 3.1'], ['minimax-h3-vs-veo-3-1', 'MiniMax H3', 'Veo 3.1']]
        : [['minimax-h3-vs-seedance-2-5', 'MiniMax H3', 'Seedance 2.5'], ['kling-3-pro-vs-seedance-2-5', 'Kling 3 Pro', 'Seedance 2.5']];
      for (const [slug, left, right] of expected) {
        const link = links.find(item => item.href.endsWith('/' + slug));
        assert.ok(link, slug);
        assert.equal(getCanonicalCompareSlug(slug)?.canonicalSlug, slug);
        assert.deepEqual(link.comparison, slug.split('-vs-'));
        assert.ok(link.label.includes(left) && link.label.indexOf(left) < link.label.indexOf(right), link.label);
      }
    }
  });
}
