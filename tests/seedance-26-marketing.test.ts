import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { galleryPromptLinks } from '../frontend/lib/examples/prompt-films';
import { marketingHeaderNavigation, marketingFooterNavigation } from '../frontend/config/public-marketing-navigation';
import { cinemaHeader, cinemaFooter } from '../frontend/config/cinema-navigation';
import { MARKETING_NAV_DROPDOWNS, type MarketingNavItem } from '../frontend/config/navigation';
import { getRuntimeModelById } from '../frontend/config/model-runtime';
import { buildModelsCatalogDecisionData } from '../frontend/app/(localized)/[locale]/(marketing)/models/_lib/models-catalog-decision-data';
import type { ModelGalleryCard } from '../frontend/components/marketing/ModelsGallery';

import type { GalleryVideo } from '../frontend/server/videos';
import { buildExamplesGalleryData } from '../frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-page-data';
import films from '../frontend/config/seedance-26-public-watch-identities.json';
import { galleryCaptionTitle, getPublicWatchIdentity, resolvePublicWatchAlias } from '../frontend/lib/public-watch-identities';
import { normalizeVideoSeoCanonicalSlug } from '../frontend/lib/video-seo-canonical';

test('the eleven release films each keep one stable Seedance 2.6 watch identity without claiming the earlier series', () => {
  assert.equal(films.length, 11);
  assert.equal(resolvePublicWatchAlias('seedance-2-6-wedding-relay'), undefined);
  const englishTitles = new Map([
    ['elevator-stadium', 'One More Floor'],
    ['sail-first-last-frame', 'The First Summer'],
    ['shadow-dance', 'Those Who Stay'],
    ['courier-tracking-shot', 'Out of Time'],
    ['peloton-video-edit', 'The Invisible Peloton'],
    ['courier-video-extension', 'The Evening Medal'],
    ['sail-reverse-shot', 'The Man Behind the Lens'],
    ['every-floor', 'Every Floor'],
    ['the-drowned-heir', 'The Drowned Heir'],
    ['hold-that-smile', 'Hold That Smile'],
    ['on-three', 'On Three'],
  ]);
  assert.equal(englishTitles.size, films.length);
  for (const [suffix, title] of englishTitles) {
    assert.equal(films.find(film => film.slug === 'seedance-2-6-' + suffix)?.title, title);
  }
  assert.equal(new Set(films.map(film => film.id)).size, films.length);
  assert.equal(new Set(films.map(film => film.slug)).size, films.length);
  for (const film of films) {
    assert.match(film.id, /^job_[a-f0-9-]{36}$/);
    assert.ok(film.title.trim());
    assert.match(film.slug, /^seedance-2-6-(?!flash)/);
    assert.equal(normalizeVideoSeoCanonicalSlug(film.slug), film.slug);
    assert.deepEqual(getPublicWatchIdentity(film.id), film);
    assert.equal(resolvePublicWatchAlias(film.slug), film.id);
  }
});

test('gallery excerpts keep the actual prompt and open the canonical, titled film in every language', () => {
  const prompt = 'Follow a cyclist through the night in a single camera move. ' + 'Keep rolling. '.repeat(60);
  for (const locale of ['en', 'fr', 'es'] as const) {
    for (const film of films) {
      const source = { id: film.id, engineId: 'seedance-2-6', engineLabel: 'Seedance 2.6',
        durationSec: 14, prompt, promptExcerpt: prompt, hasAudio: true } as GalleryVideo;
      const card = buildExamplesGalleryData({ allVideos: [source], locale, selectedEngine: 'seedance' }).clientVideos[0];
      assert.equal(card.title, undefined);
      assert.equal(card.href, '/video/' + film.slug);
      assert.ok(card.sourcePromptExcerpt?.startsWith('Follow a cyclist'));
      assert.ok(card.sourcePromptExcerpt!.length < prompt.length);
      assert.equal(galleryCaptionTitle(film.id, null), film.title);
    }
  }
});

const additions = ['seedance-2-6', 'seedance-2-6-flash'];
const previous = ['seedance-2-5', 'seedance-2-5-flash'];
const visible = additions.filter(slug => {
  const entry = getRuntimeModelById(slug)!;
  return entry.publication.model.published && entry.publication.model.indexable;
});

function checkLinks(items: MarketingNavItem[]) {
  for (const slug of [...additions, ...previous]) {
    const matches = items.filter(item => item.key === slug);
    const expected = visible.includes(slug) || previous.includes(slug);
    assert.equal(matches.length, expected ? 1 : 0, slug);
    if (!expected) continue;
    assert.equal(matches[0].brandId, 'bytedance');
    assert.deepEqual(matches[0].href, { pathname: '/models/[slug]', params: { slug } });
    if (visible.includes(slug)) {
      assert.equal(matches[0].badge, 'new');
      assert.equal(matches[0].label, slug.endsWith('-flash') ? 'Seedance 2.6 Flash' : 'Seedance 2.6');
    }
  }
}

for (const locale of ['en', 'fr', 'es'] as const) {
  test(locale + ' features only prompt studies that have a matching example on this page', () => {
    const cards = films.map(film => ({ href: '/video/' + film.slug, sourcePromptExcerpt: 'An original public prompt.' }));
    const selected = galleryPromptLinks('seedance', locale, cards);
    assert.deepEqual(selected.map(item => item.href), ['/video/seedance-2-6-the-drowned-heir', '/video/seedance-2-6-every-floor', '/video/seedance-2-6-hold-that-smile']);
    assert.ok(selected.every(item => /seedance 2\.6/i.test(item.label) && /prompt/i.test(item.label)));
    assert.deepEqual(galleryPromptLinks('seedance', locale, cards.map(card => ({ ...card, sourcePromptExcerpt: '' }))), []);
    assert.deepEqual(galleryPromptLinks('happywan', locale, cards), []);
  });

  test(locale + ' keeps both 2.5 paths and exposes each release only at its own stage', () => {
    const visibleReleases = ['kling-v4-5-preview', ...visible].filter(slug => {
      const policy = getRuntimeModelById(slug)?.publication.model;
      return policy?.published && policy.indexable;
    });
    const fallback = MARKETING_NAV_DROPDOWNS.models!;
    checkLinks([...fallback.items, ...fallback.sections!.flatMap(section => section.items)]);
    const classic = marketingHeaderNavigation.dropdowns.models!;
    checkLinks([...classic.items, ...classic.sections!.flatMap(section => section.items)]);
    assert.equal(classic.items.length, fallback.items.length);
    assert.deepEqual(classic.items.slice(0, visibleReleases.length).map(item => item.key), visibleReleases);
    assert.equal(marketingFooterNavigation.models.length, 10);
    checkLinks(marketingFooterNavigation.models);
    assert.deepEqual(marketingFooterNavigation.models.slice(0, visibleReleases.length).map(item => item.key), visibleReleases);
    const menu = cinemaHeader(locale).dropdowns.models!;
    checkLinks(menu.items);
    checkLinks(menu.panel!.columns.flatMap(column => column.items));
    checkLinks(cinemaFooter(locale).models);
    assert.deepEqual(menu.panel!.columns[0].items.slice(0, visibleReleases.length).map(item => item.key), visibleReleases);
    assert.deepEqual(menu.items.slice(0, visibleReleases.length).map(item => item.key), visibleReleases);
  });

  test(locale + ' describes multi-shot video and vertical openings in the catalogue without borrowing scores or comparisons', () => {
    const cards = [...visible, ...previous, 'magi-2', 'happywan', 'wan-3', 'kling-v4'].map(id => ({
      id, label: id, href: { pathname: '/models/[slug]', params: { slug: id } }, overallScore: null,
    })) as unknown as ModelGalleryCard[];
    const before = process.env.MAXVIDEOAI_PUBLIC_PAGES;
    try {
      for (const stage of ['classic', 'v3']) {
        process.env.MAXVIDEOAI_PUBLIC_PAGES = stage;
        const data = buildModelsCatalogDecisionData({ activeLocale: locale, cards });
        for (const id of visible) {
          const pick = data.topPicks.find(item => item.id === id);
          assert.ok(pick);
          assert.equal(pick.score, null);
          assert.match(pick.detail, id.endsWith('flash') ? /1080p/ : /4K/);
          assert.ok(data.recommendedCards.some(card => card.id === id));
          assert.ok(!JSON.stringify(data.popularComparisons).includes(id));
        }
        assert.ok(data.topPicks.some(item => item.id === 'seedance-2-5'));
        assert.ok(data.topPicks.length <= 5);

        // A classic single-release page cannot use the refresh-only Wan 3 copy.
        const firstDayCards = ['seedance-2-6', 'magi-2', 'seedance-2-5', 'happywan', 'wan-3', 'ltx-2-5-pro']
          .map(id => ({ ...cards[0], id, label: id, href: { pathname: '/models/[slug]' as const, params: { slug: id } } }));
        const firstDay = buildModelsCatalogDecisionData({ activeLocale: locale, cards: firstDayCards });
        assert.equal(firstDay.topPicks.at(-1)?.id, stage === 'v3' ? 'wan-3' : 'ltx-2-5-pro');
        assert.ok(firstDay.topPicks.every(item => item.reason && item.detail));
      }
    } finally {
      if (before === undefined) delete process.env.MAXVIDEOAI_PUBLIC_PAGES;
      else process.env.MAXVIDEOAI_PUBLIC_PAGES = before;
    }
  });

  test(locale + ' presents the family gallery and explains how to work with each input', () => {
    for (const slug of additions) {
      const page = JSON.parse(readFileSync('content/models/' + locale + '/' + slug + '.json', 'utf8'));
      assert.match(page.examples.cinematic.gallery.linkLabel, /Seedance/);
      assert.match(page.cinematic.intro, slug.endsWith('flash') ? /0[.,]8/ : /4K/);
      assert.ok(page.cinematic.watchWithSoundLabel);
      if (!slug.endsWith('flash')) {
        const workflows = page.cinematic.capabilities.items;
        const directions = {
          create: /camera|caméra|cámara/i,
          image: /starting image|image de départ|imagen inicial/i,
          frames: /transition|raccord|transición/i,
          references: /portrait|retrato/i,
          modify: /compare|compara/i,
          extend: /continuation|suite|continuación/i,
        };
        assert.deepEqual(workflows.map(({ id }: { id: string }) => id), Object.keys(directions));
        for (const [mode, instruction] of Object.entries(directions)) {
          const item = workflows.find(({ id }: { id: string }) => id === mode);
          assert.match([item.body, item.note].join(' '), instruction);
          assert.ok(item.demonstration.caption && item.note !== item.demonstration.caption);
          assert.ok(item.visual.illustration.frames.every(({ alt }: { alt: string }) => alt.trim()));
        }
        // Keep real prompts, film names in dialogs and accessible image descriptions intact.
        const publicProse = JSON.stringify([page.seo, page.decision, page.cinematic, page.prompting.recipe,
          page.prompting.section, page.faqs, page.examples, page.custom], (key, value) => key === 'alt' ? undefined : value);
        assert.doesNotMatch(publicProse, /mariée|coursière|navigatrice|derrière l’objectif|danseuse|bride\b|courier|sailor|dancer|novia\b|repartidora|navegante|bailarina/i);
        assert.ok(page.prompting.recipe.excerpt.includes('['));
      }
    }
  });
}
