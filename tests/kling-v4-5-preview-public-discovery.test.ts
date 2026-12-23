import assert from 'node:assert/strict';
import test from 'node:test';
import { getLocalizedModelData } from '../frontend/lib/examples/modelLandingData';
import { klingPreviewPromptLinks } from '../frontend/lib/examples/kling-v45-gallery-prompts';
import { galleryPromptLinks } from '../frontend/lib/examples/prompt-films';
import { galleryWatchPath } from '../frontend/lib/examples/gallery-watch-path';
import { getPublicWatchIdentity, resolvePublicWatchAlias } from '../frontend/lib/public-watch-identities';
import reviewedFilms from '../frontend/config/kling-v4-5-preview-reviewed-films.json' with { type: 'json' };
import { buildModelFamilyDefinitions } from '../frontend/config/model-families';
import { listRuntimeModels } from '../frontend/config/model-runtime';
import { buildMarketingCompareMenu, buildMarketingVideoReleases } from '../frontend/config/navigation';
import { marketingFooterNavigation, marketingHeaderNavigation } from '../frontend/config/public-marketing-navigation';
import { cinemaHeader, cinemaFooter } from '../frontend/config/cinema-navigation';
import { SITEMAP_MANUAL_TIMESTAMPS } from '../frontend/config/sitemap-timestamps';
import { buildExamplesVersionLinks } from '../frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-version-links';

const preview = 'kling-v4-5-preview';
const name = 'Kling 4.5 Preview';
const versusKling = 'kling-v4-vs-' + preview;
const versusSeedance = preview + '-vs-seedance-2-6';

test('withdrawing the Preview restores earlier comparisons and hides its model promotion', () => {
  const models = listRuntimeModels().map(model => structuredClone(model));
  const release = models.find(model => model.id === preview)!;
  assert.equal(buildMarketingVideoReleases(models)[0].key, preview);
  release.publication.model.indexable = false;
  assert.ok(!buildMarketingVideoReleases(models).some(item => item.key === preview));
  release.publication.compare.published = false;
  const menu = buildMarketingCompareMenu(models).map(item => item.slug);
  assert.equal(menu.length, 12);
  assert.ok(!menu.some(slug => slug.includes(preview)));
  assert.ok(menu.includes('wan-3-vs-wan-3-prime'));
  assert.ok(menu.includes('seedance-2-5-vs-wan-3'));
});

for (const locale of ['en', 'fr', 'es'] as const) {
  test(locale + ' links to the Preview once per menu and groups both decisions correctly', () => {
    const header = cinemaHeader(locale).dropdowns;
    const footer = cinemaFooter(locale);
    for (const list of [marketingHeaderNavigation.dropdowns.models!.items, marketingFooterNavigation.models,
      header.models!.items, header.models!.panel!.columns[0].items, footer.models]) {
      assert.equal(list.filter(item => item.key === preview).length, 1);
      assert.equal(list[0].key, preview);
      assert.equal(list[0].brandId, 'kling');
      assert.equal(list[0].label, name);
      assert.equal(list[0].badge, 'new');
      assert.deepEqual(list[0].href, { pathname: '/models/[slug]', params: { slug: preview } });
    }
    for (const list of [marketingHeaderNavigation.dropdowns.compare!.items, header.compare!.items]) {
      assert.deepEqual(list.slice(0, 2).map(item => item.key), [versusSeedance, versusKling]);
    }
    for (const list of [marketingFooterNavigation.comparisons, footer.comparisons]) {
      assert.equal(list.filter(item => item.key === versusSeedance).length, 1);
    }
  });

  test(locale + ' keeps the Kling family address, historical settings and a separate Draft price', () => {
    const models = listRuntimeModels().map(model => structuredClone(model));
    const families = buildModelFamilyDefinitions(models);
    const family = families.find(item => item.id === 'kling')!;
    assert.equal(family.examplesPage?.publishedModelSlugs?.[0], preview);
    const before = models.filter(model => model.id !== preview);
    const previous = buildModelFamilyDefinitions(before);
    const baseline = getLocalizedModelData(locale, previous, before).kling!;
    const copy = getLocalizedModelData(locale, families, models).kling!;
    assert.equal(copy.heroTitle, baseline.heroTitle);
    assert.equal(copy.metaTitle, baseline.metaTitle);
    assert.match(copy.summary!, /^Kling 4\.5 Preview.*45.*480p.*1080p/);
    assert.match(copy.summary!, /Kling 4\.0.*4K SDR/);
    assert.match(copy.pricingNotes, /480p.*1080p/);
    assert.match(copy.pricingNotes, /deadline|heure limite|hora límite/);
    assert.match(copy.promptPatterns, /bike courier|coursière à vélo|repartidora en bicicleta/);
    assert.equal(copy.faq.length, baseline.faq.length + 1);
    assert.match(copy.faq[0].question, /45/);
    assert.deepEqual(copy.faq.slice(1), baseline.faq);
    assert.deepEqual(getLocalizedModelData(locale, previous, models).kling, baseline);
    const policy = models.find(model => model.id === preview)!.publication.examples;
    policy.includeInFamilyCopy = false;
    assert.deepEqual(getLocalizedModelData(locale, families, models).kling, baseline);
    policy.includeInFamilyCopy = true;
    policy.published = false;
    assert.deepEqual(getLocalizedModelData(locale, families, models).kling, baseline);
  });
}

test('the Preview never borrows a watch link from Kling 4.0 or a fabricated gallery URL', () => {
  const links = buildExamplesVersionLinks([{ slug: preview, engineId: preview, label: name }],
    [{ engineId: 'kling-v4', videoId: 'older-film', engineLabel: 'Kling 4.0' }], [preview]);
  assert.deepEqual(links, []);
  const routes = SITEMAP_MANUAL_TIMESTAMPS.routes!;
  for (const path of ['/models/' + preview, '/examples/kling', '/ai-video-engines/' + versusSeedance,
    '/ai-video-engines/' + versusKling, '/benchmarks', '/pay-as-you-go-ai-video-generator']) {
    assert.ok(routes[path] >= '2026-12-22', path);
  }
  assert.equal(routes['/examples/' + preview], undefined);
});

test('Kling prompt studies use only the reviewed output, its canonical watch page and its own public excerpt', () => {
  const records = {
    birthday: { id: 'a', resolution: '480p', mode: 't2v', inputs: [] },
    'photo-finish': { id: 'b', resolution: '1080p', mode: 'i2v', inputs: [{}] },
    tango: { id: 'c', resolution: '1080p', mode: 'i2v', inputs: [{}, {}] },
  };
  const identity = (id: string) => ({ id, slug: 'fixture-' + id, title: id === 'a' ? 'Five Alarms' : 'Test film ' + id });
  const cards = Object.values(records).map(({ id }) => ({
    id, engineIconId: preview, href: '/video/' + identity(id).slug, sourcePromptExcerpt: 'Public excerpt',
  }));
  for (const locale of ['en', 'fr', 'es'] as const) {
    const links = klingPreviewPromptLinks(locale, [...cards, cards[0]], records, identity);
    assert.deepEqual(links.map(link => link.href), cards.map(card => card.href));
    assert.match(links[0].label, /Five Alarms.*480p/);
    assert.doesNotMatch(links[0].label, /1080p|finali|finish|devis/i);
    assert.match(links[1].label, /image|imagen/);
    assert.match(links[2].label, /first and last|début et de fin|inicial y final/);
    assert.deepEqual(klingPreviewPromptLinks(locale, cards, {}, identity), []);
    assert.deepEqual(klingPreviewPromptLinks(locale, cards, records, () => undefined), []);
    for (const change of [{ id: 'other' }, { href: '/video/old-alias' }, { engineIconId: 'kling-v4' }, { sourcePromptExcerpt: ' ' }]) {
      assert.deepEqual(klingPreviewPromptLinks(locale, [{ ...cards[0], ...change }], records, identity), []);
    }
    assert.deepEqual(klingPreviewPromptLinks(locale, cards, { tango: records['photo-finish'] }, identity), []);
    assert.deepEqual(klingPreviewPromptLinks(locale, cards, { unselected: records['photo-finish'] }, identity), []);
  }
});

test('real Kling gallery selections resolve to their own public watch identities in every locale', t => {
  const proofs: Record<string, { id: string; resolution: string; prompt: string }> = reviewedFilms;
  const selected = ['birthday', 'photo-finish', 'tango'].flatMap(slot => {
    const film = proofs[slot];
    if (!film) return [];
    const watch = getPublicWatchIdentity(film.id);
    assert.ok(watch, slot + ' needs a matching public watch identity');
    assert.equal(resolvePublicWatchAlias(watch.slug), film.id);
    assert.equal(galleryWatchPath(film.id), '/video/' + watch.slug);
    assert.ok(film.prompt.trim());
    if (slot === 'birthday') assert.equal(film.resolution, '480p');
    return [{ film, watch }];
  });
  t.diagnostic('Verified gallery selections in this revision: ' + selected.length);
  const cards = selected.map(({ film }) => ({
    id: film.id, engineIconId: preview, href: galleryWatchPath(film.id), sourcePromptExcerpt: film.prompt,
  }));
  for (const locale of ['en', 'fr', 'es'] as const) {
    const links = galleryPromptLinks('kling', locale, cards);
    assert.deepEqual(links.map(link => link.href), cards.map(card => card.href));
    for (const [index, { film, watch }] of selected.entries()) {
      assert.ok(links[index].label.includes(watch.title));
      assert.ok(links[index].label.includes(film.resolution));
    }
    assert.deepEqual(galleryPromptLinks('kling', locale, cards.map(card => ({ ...card, sourcePromptExcerpt: '' }))), []);
  }
});
