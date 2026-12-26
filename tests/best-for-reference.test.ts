import { referenceImageDescription } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/_lib/reference-image-descriptions';
import assert from 'node:assert/strict';
import test from 'node:test';
import { guide, referenceLimits } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/_lib/reference-guide';
import { getLocalizedUrl } from '../frontend/lib/metadataUrls';
import { BEST_FOR_PAGES, DETAIL_COPY } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/_lib/best-for-detail-config';
import { resolveTopPicks, buildRankedPick } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/_lib/best-for-detail-ranking';
import { buildBestForDetailSchemas, buildBestForItemListJsonLd, buildBreadcrumbJsonLd, buildBestForWebPageJsonLd, serializeJsonLd } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/best-for/[usecase]/_lib/best-for-detail-schema';
import { contributesToCollectionDate, publicPageDate } from '../frontend/lib/seo/public-dates';
import { HAPPYWAN_FAL_ENGINE_REGISTRY } from '../frontend/src/config/fal-engines/happywan';
import { MAGI_2_ENGINE_REGISTRY } from '../frontend/src/config/fal-engines/magi-2';
import { KLING_V4_ENGINE } from '../frontend/src/config/fal-engines/kling-v4';
import { SEEDANCE_2_5_FAL_ENGINE_REGISTRY } from '../frontend/src/config/fal-engines/seedance-2-5';
import { SEEDANCE_2_6_FAL_ENGINE_REGISTRY } from '../frontend/src/config/fal-engines/seedance-2-6';
import { WAN_3_INPUT_SCHEMA } from '../frontend/src/config/fal-engines/wan-3-shared';
import type { EngineInputSchema } from '../frontend/types/engines';

test('guide upload limits agree with ref2v input fields independently of generated sound', () => {
  const sources: Record<string, EngineInputSchema | undefined> = {
    'wan-3': WAN_3_INPUT_SCHEMA, 'kling-v4': KLING_V4_ENGINE.inputSchema,
  };
  for (const { id, engine } of [
    ...HAPPYWAN_FAL_ENGINE_REGISTRY, ...MAGI_2_ENGINE_REGISTRY,
    ...SEEDANCE_2_5_FAL_ENGINE_REGISTRY, ...SEEDANCE_2_6_FAL_ENGINE_REGISTRY,
  ]) sources[id] = engine.inputSchema;
  for (const [slug, limits] of Object.entries(referenceLimits)) {
    const source = sources[slug];
    assert.ok(source, slug);
    const uploads = (source.optional ?? []).filter(field => field.modes?.includes('ref2v'));
    for (const type of ['image','video','audio'] as const) {
      const field = uploads.find(item => item.type === type);
      assert.equal(limits[type], field?.maxCount ?? 0, slug + '/' + type);
    }
    const constraints = source.constraints;
    // 2.5 admits 200 ms of container tolerance above its editorial 30 second budget.
    assert.equal(limits.seconds, Math.floor(constraints?.maxCombinedVideoDurationSec ?? 0), slug);
    if (constraints?.maxCombinedAudioDurationSec) {
      assert.equal(limits.seconds, Math.floor(constraints.maxCombinedAudioDurationSec), slug);
    }
  }
  assert.equal(KLING_V4_ENGINE.audio,true);
  assert.equal(referenceLimits['kling-v4'].audio,0);
});

test('pair comparisons still update their hub, while guide reviews stay in their own collection', () => {
  const hub = '/ai-video-engines';
  const directory = hub + '/best-for';
  assert.equal(contributesToCollectionDate(hub, directory), false);
  assert.equal(contributesToCollectionDate(hub, directory + '/reference-to-video'), false);
  assert.equal(contributesToCollectionDate(hub, hub + '/happywan-vs-kling-v4'), true);
  assert.equal(contributesToCollectionDate(directory, directory + '/reference-to-video'), true);
  assert.equal(contributesToCollectionDate('/blog', '/blog/best-for-creators'), true);
  assert.equal(contributesToCollectionDate('/examples', '/examples/happywan'), true);
  assert.equal(contributesToCollectionDate('/docs', '/docs/pricing'), true);
  assert.equal(contributesToCollectionDate('/docs', '/docs-old/pricing'), false);
});

test('the revised guide and directory share a review date without changing sibling guides', () => {
  const root = '/ai-video-engines/best-for';
  const page = root + '/reference-to-video';
  for (const lang of ['en','fr','es'] as const) {
    assert.equal(publicPageDate(page,lang), '2026-12-26');
    assert.equal(publicPageDate(root,lang), '2026-12-26');
    assert.equal(publicPageDate(root + '/ads',lang), '2026-12-12');
  }
  assert.equal(buildBestForWebPageJsonLd('Reference to video','', 'https://maxvideoai.com' + page).dateModified, publicPageDate(page,'en'));
});

test('localized structured data connects the actual shortlist, breadcrumbs and public film pages only on the reference guide', () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    for (const entry of BEST_FOR_PAGES) {
      const canonical = getLocalizedUrl(locale, '/ai-video-engines/best-for/' + entry.slug);
      const picks = resolveTopPicks(entry).map((modelSlug, i) => buildRankedPick({
        usecaseSlug: entry.slug, modelSlug, rank: i + 1, copy: DETAIL_COPY[locale], locale,
      }));
      const title = entry.title, intro = 'Example </script> prompt';
      const examples = [{
        ...picks[0], examplesSlug: picks[0].slug,
        example: {
          id: 'public', watchPath: '/video/reference-film', poster: '/example.jpg',
          videoUrl: 'https://media.example/film.mp4', duration: 10, title: 'Film', watchFor: 'Prompt',
        },
      }];
      const graph = buildBestForDetailSchemas(locale, entry, title, intro, canonical, picks, examples);
      if (entry.slug !== 'reference-to-video') {
        assert.deepEqual(graph, [
          buildBreadcrumbJsonLd(locale, entry, title, canonical),
          buildBestForItemListJsonLd(locale, picks, canonical),
          buildBestForWebPageJsonLd(title, intro, canonical),
        ], locale + '/' + entry.slug);
        continue;
      }

      const encoded = serializeJsonLd(graph);
      assert.doesNotMatch(encoded, /<\/script>|VideoObject|https:\/\/media\.example/);
      const [crumb, list, page] = JSON.parse(encoded);
      assert.equal(page.inLanguage, locale);
      assert.equal(page.url, canonical);
      assert.equal(page.description, intro);
      assert.deepEqual(page.mainEntity, { '@id': list['@id'] });
      assert.deepEqual(page.breadcrumb, { '@id': crumb['@id'] });
      assert.deepEqual(page.relatedLink, [new URL('/video/reference-film', canonical).href]);
      assert.equal(crumb.itemListElement[0].name, DETAIL_COPY[locale].eyebrow);
      assert.equal(crumb.itemListElement[1].name, guide.crumb[locale]);
      assert.equal(list['@id'], canonical + '#compare-shortlist');
      assert.equal(list.name, guide.selection[locale]);
      assert.equal(list.numberOfItems, picks.length);
      assert.deepEqual(list.itemListElement, picks.map(pick => ({
        '@type': 'ListItem', name: pick.engine!.marketingName, position: pick.rank, description: pick.reason,
        url: getLocalizedUrl(locale, '/models/' + pick.slug),
      })));
      const partial = buildBestForDetailSchemas(locale, entry, title, intro, canonical, picks.slice(0, 2), []);
      const [, reduced, noFilms] = JSON.parse(serializeJsonLd(partial));
      assert.equal(reduced.numberOfItems, 2);
      assert.ok(!('relatedLink' in noFilms));
    }
  }
});

test('an image keeps its translated description by digest, never by position in a film', () => {
  const file = 'https://media.maxvideoai.com/marketing-media/copy/1aa841176945e0be2dc529e5a9de53611413420983aaa0ca152cea9f0ae4d7c3.png';
  assert.match(referenceImageDescription(file, 'en')!, /receipt printer/);
  assert.match(referenceImageDescription(file, 'fr')!, /imprimante/);
  assert.match(referenceImageDescription(file, 'es')!, /impresora/);
  assert.equal(referenceImageDescription(file.replace(/[a-f0-9]{64}/, 'a'.repeat(64)), 'en'), undefined);
  assert.equal(referenceImageDescription('https://example.com/other.jpg', 'fr'), undefined);
});
