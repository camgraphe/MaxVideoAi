import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import test from 'node:test';
import { JSDOM } from 'jsdom';

import type { ExampleGalleryVideo } from '../frontend/components/examples/examples-gallery-types';
import { klingV45CustomerTariffs } from '../frontend/config/kling-v4-5-preview-customer-tariffs';
import type { PublicModelQuoteInput } from '../frontend/lib/pricing-public-model-contract';
import { buildSeoMetadata } from '../frontend/lib/seo/metadata';
import { getFalEngineBySlug } from '../frontend/src/config/falEngines';
import { marketingVideoReference } from '../frontend/src/lib/pricing-marketing';
import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing';
import { quotePublicModelScenario } from '../frontend/server/pricing/quote-public-model-scenario';
import { formatCurrencyForLocale } from '../frontend/app/(localized)/[locale]/(marketing)/pricing/_lib/pricingPageContent';
import { ModelCinematicHero } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicHero';
import { ModelCinematicAlternatives } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicAlternatives';
import { ModelCinematicPricing } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicPricing';
import { buildCurrentModelDecisionData } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/current-model-decision-pricing';
import { resolveCurrentModelPublicOffer } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/current-model-public-offer';
import { parseModelCinematicContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-content';
import { buildCinematicPresentation } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-data';
import { buildCinematicAlternatives } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-discovery';
import { parseModelDecisionContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-decision-content';
import { parseModelExamplesContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-content';
import { klingCapabilityFilm, klingFilmRegistry, klingPageFilms } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-kling-v45-films';
import { buildDetailSlugMap } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-links';
import { buildPricePerSecondLabel } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-pricing';
import { parseModelPromptingContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-prompting-content';
import { buildModelPromptingViewModel } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-prompting-view-model';

const frontend = createRequire(new URL('../frontend/package.json', import.meta.url));
const React = frontend('react');
const { renderToStaticMarkup } = frontend('react-dom/server');
const { NextIntlClientProvider } = frontend('next-intl');
(globalThis as typeof globalThis & { React: typeof React }).React = React;
const slug = 'kling-v4-5-preview';
const entry = getFalEngineBySlug(slug)!;
const path = { en: '/models/', fr: '/fr/modeles/', es: '/es/modelos/' };
const locales = ['en', 'fr', 'es'] as const;
const read = (locale: typeof locales[number]) => JSON.parse(readFileSync('content/models/' + locale + '/' + slug + '.json', 'utf8'));
const cta = '/app?engine=' + slug + '&resolution=';
const policy = {
  pricingPolicy: { loadOverrides: async () => ({ status: 'loaded' as const, rules: [] }) },
  loadCustomerTariffState: async () => ({
    status: 'loaded' as const, revision: 45, active: true, databaseCells: [], versionedCells: klingV45CustomerTariffs,
  }),
};
const quote = (input: PublicModelQuoteInput) => quotePublicModelScenario(input, scenario =>
  computeCanonicalBillingSnapshot(scenario.context, policy));

for (const locale of locales) {
  test(locale + ' puts 480p Draft first and links to both creation settings and published comparisons', async () => {
    const local = read(locale);
    assert.doesNotMatch(JSON.stringify(local), /(?:7|14) (?:days|jours|días)/);
    assert.match(JSON.stringify(local), /about an hour|environ une heure|cerca de una hora/);
    const { data } = await buildCurrentModelDecisionData(entry, locale, local.decision, quote);
    assert.ok(data);
    assert.equal(data.hero.primaryCta.href, cta + '480p');
    assert.match(data.meta.description, /480p.*1080p/);
    const canonical = (lang: typeof locales[number]) => 'https://maxvideoai.com' + path[lang] + slug;
    const metadata = buildSeoMetadata({ locale, ...data.meta, slugMap: buildDetailSlugMap(slug),
      englishPath: path.en + slug, availableLocales: [...locales] });
    assert.equal(metadata.alternates?.canonical, canonical(locale));
    assert.deepEqual(metadata.alternates?.languages, {
      en: canonical('en'), fr: canonical('fr'), es: canonical('es'), 'x-default': canonical('en'),
    });
    const copy = parseModelCinematicContent(local.cinematic, slug)!;
    const examples = parseModelExamplesContent(local.examples, slug, locale);
    const prompts = parseModelPromptingContent(local.prompting, slug, locale);
    assert.equal(prompts.reviewedFilm?.recipe.factors.length, 4);
    assert.equal(prompts.reviewedFilm?.prompt, read('en').prompting.reviewedFilm.prompt);
    assert.match(prompts.reviewedFilm!.recipe.factors[1].body, /continuity error|erreur de raccord|error de continuidad/);
    assert.equal(prompts.tabs.find(tab => tab.id === 'route-nine')?.copy, read('en').prompting.tabs.find((tab: { id: string }) => tab.id === 'route-nine').copy);
    const presentation = buildCinematicPresentation(copy, examples, [], locale)!;
    assert.equal(presentation.hero, undefined, 'No public model membership means no borrowed hero');
    assert.equal(presentation.promptFilm, undefined);
    assert.equal(presentation.capabilities?.handoff, undefined);
    assert.deepEqual(presentation.capabilities?.items.map(item => item.id), ['create', 'image', 'frames']);
    assert.deepEqual(copy.titleLines, ['Kling 4.5 Preview']);
    const alternatives = buildCinematicAlternatives(slug, locale, copy.alternatives!.models);
    assert.deepEqual(alternatives.map(item => item.compareHref?.split('/').pop()),
      ['kling-v4-vs-kling-v4-5-preview', 'kling-v4-5-preview-vs-seedance-2-6']);
    const { pricing } = data;
    assert.deepEqual(pricing.scenarios.slice(0, 2).map(s => s.details?.audio), [true, true]);
    assert.deepEqual(pricing.scenarios.map(s => s.value), [99, 369, 468, 666, 1107]
      .map(amount => formatCurrencyForLocale(locale, 'USD', amount / 100)));
    const markup = renderToStaticMarkup(React.createElement(NextIntlClientProvider, { locale, messages: {} },
      React.createElement(ModelCinematicHero, { presentation, decision: data }),
      React.createElement(ModelCinematicAlternatives, { content: copy.alternatives, slug, family: [], quickLinks: [], locale }),
      React.createElement(ModelCinematicPricing, { pricing, scenarios: pricing.scenarios, create: data.hero.primaryCta, locale, offer: null }),
    ));
    const dom = new JSDOM(markup);
    const doc = dom.window.document;
    assert.equal(doc.querySelector('h1')?.textContent, 'Kling 4.5 Preview');
    assert.deepEqual([...doc.querySelectorAll('.cinema-choice-model')].map(a => a.getAttribute('href')),
      ['kling-v4', 'seedance-2-6'].map(id => path[locale] + id));
    assert.equal(doc.querySelector('[data-analytics-cta-location=model_hero]')?.getAttribute('href'), cta + '480p');
    assert.ok(doc.querySelector('#decision-pricing a[href="' + cta + '1080p"]'));
    assert.equal(doc.querySelectorAll('#decision-pricing dd').length, 5);
    const savings = formatCurrencyForLocale(locale, 'USD', 4.41);
    assert.ok(doc.querySelector('#decision-pricing')?.textContent?.includes(savings));
    assert.match(pricing.scenarios[3].note, /one take|une seule prise|una sola toma/);
    assert.ok(!markup.includes('{savings}'));
    dom.window.close();
  });
}

test('the comparison makes no savings claim at or above the price of three full takes', async () => {
  for (const draft of [200, 201]) {
    const decision = read('en').decision;
    const { data } = await buildCurrentModelDecisionData(entry, 'en', decision, async input => ({
      status: 'exact', currency: 'USD', amountCents: input.resolution === '480p' ? draft : 300,
      revision: 'r3', scenarioLabel: 'test',
    }));
    assert.equal(data!.pricing.scenarios[3].note, decision.pricingCopy.takeComparison.selected.note);
  }
});

test('the 10 s 480p offer and per-second reference are independent of example sums', async () => {
  const offer = await resolveCurrentModelPublicOffer(entry, entry.engine, quote);
  assert.equal(offer?.amountCents, 99);
  assert.equal(offer?.scenario.durationSeconds, 10);
  assert.equal(offer?.scenario.resolution, '480p');
  assert.deepEqual(marketingVideoReference(entry.engine, 3), { mode: 't2v', durationSec: 10 });
  assert.deepEqual(marketingVideoReference(getFalEngineBySlug('kling-v4')!.engine), { durationSec: 5 });
  const price = await buildPricePerSecondLabel(entry.engine, 'en', async context => computeCanonicalBillingSnapshot(context, policy));
  assert.equal(price, '$0.099/s');
});

test('only two same-currency quotes can yield the illustrated budgets, with no extra quote or charge', async () => {
  for (const variant of ['different', 'missing', 'exact']) {
    const calls: PublicModelQuoteInput[] = [];
    const { data } = await buildCurrentModelDecisionData(entry, 'en', read('en').decision, async input => {
      calls.push(input);
      const full = input.resolution === '1080p';
      if (variant === 'missing' && full) return { status: 'unavailable' };
      return { status: 'exact', currency: variant === 'different' && full ? 'EUR' : 'USD', amountCents: full ? 317 : 101,
        revision: 'r2', scenarioLabel: 'test' };
    });
    assert.equal(calls.length, 2);
    assert.ok(calls.every(input => input.mode === 't2v' && input.durationSec === 10 && input.audio && input.aspectRatio === '16:9'));
    assert.deepEqual(data!.pricing.scenarios.slice(2).map(s => s.value), variant === 'exact' ? ['$4.18', '$6.20', '$9.51'] : []);
    if (variant === 'exact') assert.ok(data!.pricing.scenarios[3].note.includes('$3.31'));
  }
  const invalid = read('en').decision;
  invalid.hero.primaryCta.href = cta + '720p';
  assert.throws(() => parseModelDecisionContent(invalid, slug, 'en'), /Invalid en href/);
});

test('reviewed film placements require matching public originals and ordered frame inputs', () => {
  const copyId = 'c0279b2b-5481-418c-bf4b-4261b38c486a';
  const base = 'https://media.maxvideoai.com/marketing-media/' + copyId + '/';
  const film = { copyId, id: 'test-opening', sha256: 'a'.repeat(64), width: 848, height: 480,
    duration: 10.1, durationSec: 10, resolution: '480p', aspectRatio: '16:9', mode: 't2v' as const, prompt: 'A fixture prompt',
    posterSha256: 'b'.repeat(64), posterExt: 'jpg', posterWidth: 848, posterHeight: 480, inputs: [] };
  const display = { desktop: '/assets/model-examples/kling-v4-5-preview/test.avif 1600w',
    mobile: '/assets/model-examples/kling-v4-5-preview/test-mobile.avif 1280w' };
  const cards: ExampleGalleryVideo[] = [{ id: film.id, href: '', engineLabel: 'Kling 4.5 Preview', engineIconId: slug,
    priceLabel: null, prompt: film.prompt, promptFull: film.prompt, aspectRatio: film.aspectRatio, durationSec: film.durationSec,
    generationMode: film.mode, hasAudio: true, rawPosterUrl: base + film.posterSha256 + '.jpg', videoUrl: base + film.sha256 + '.mp4' }];
  const rows = klingFilmRegistry.parse({ passenger: { ...film, heroDisplay: display } });
  assert.equal(klingPageFilms('en', cards, 'Test', rows).hero?.video?.src, cards[0].videoUrl);
  assert.equal(klingPageFilms('en', cards, 'Test', rows).hero?.subjectPosition, 'left');
  for (const change of [{ engineIconId: 'kling-v4' }, { promptFull: 'different' }, { videoUrl: 'other' },
    { rawPosterUrl: null }, { hasAudio: false }, { durationSec: 3 }]) {
    assert.equal(klingPageFilms('en', [{ ...cards[0], ...change }], 'Test', rows).hero, undefined);
  }
  assert.throws(() => klingFilmRegistry.parse({ passenger: film, birthday: film }));
  assert.throws(() => klingFilmRegistry.parse({ tango: film }));
  const inputs = ['c','d'].map(c => ({ sha256: c.repeat(64), width: 848, height: 480, ext: 'webp' }));
  const pair = klingFilmRegistry.parse({ tango: { ...film, mode: 'i2v', inputs } });
  const demo = klingCapabilityFilm('frames', [{ ...cards[0], generationMode: 'i2v' }], pair);
  assert.deepEqual(demo?.sources.map(item => item.src), inputs.map(item => base + item.sha256 + '.webp'));
  assert.equal(klingCapabilityFilm('create', cards, pair), null);
  const image = klingFilmRegistry.parse({ 'photo-finish': { ...film, mode: 'i2v', inputs: inputs.slice(0, 1) } });
  assert.equal(klingCapabilityFilm('image', [{ ...cards[0], generationMode: 'i2v' }], image)?.sources.length, 1);
});

test('the opening and four chapter images retain their real dimensions and exact localized chapter labels', async () => {
  const sharp = frontend('sharp');
  const root = '/assets/model-examples/' + slug + '/';
  for (const [file, width, height] of [['poster-848.avif', 848, 480], ['poster-mobile.avif', 742, 420]]) {
    const item = await sharp('frontend/public' + root + file).metadata();
    assert.deepEqual([item.width, item.height], [width, height]);
  }
  const chapters = [1.5, 3.5, 5.5, 8.5].map((seconds, index) => ({
    seconds, imageUrl: root + 'chapter-' + (index + 1) + '.webp',
  }));
  for (const { imageUrl } of chapters) {
    const item = await sharp('frontend/public' + imageUrl).metadata();
    assert.deepEqual([item.width, item.height], [360, 202]);
  }
  for (const locale of locales) {
    const raw = read(locale);
    const content = parseModelPromptingContent(raw.prompting, slug, locale);
    const examples = parseModelExamplesContent(raw.examples, slug, locale);
    const presentation = buildCinematicPresentation(parseModelCinematicContent(raw.cinematic, slug), examples, [], locale)!;
    const poster = { url: '/test/atelier.webp', width: 848, height: 480, sha256: 'a'.repeat(64) };
    const view = (prompt: string) => buildModelPromptingViewModel({
      content, locale, cinematic: { ...presentation, promptFilm: {
        id: 'red-corner', engineId: slug, prompt, original: poster, display: poster,
        video: { src: '/test/atelier.mp4', poster: poster.url, width: 848, height: 480, durationSeconds: 12.04, audio: true },
        chapters: chapters.map(chapter => ({ ...chapter, timeLabel: chapter.seconds + ' s' })),
      } }, engineId: slug, modelSlug: slug, appGenerationEnabled: true, imageAnchorId: 'prompting',
      isVideoEngine: true, isImageEngine: false, supportsNativeAudio: true, demoMedia: null,
      demoPromptSource: 'editorial', defaultDemoPromptSource: 'editorial',
      defaultDemoPresentation: { audioBadgeLabel: '', altContext: '' }, referenceWorkflows: [],
    });
    const reviewed = content.reviewedFilm!;
    assert.deepEqual(view(reviewed.prompt).promptFilm?.chapters?.map(c => c.caption), reviewed.recipe.factors.map(f => f.title));
    assert.deepEqual(view('Other film').recipe, content.recipe);
    assert.equal(view('Other film').promptFilm, undefined);
  }
});

test('current public film selections use the right prompt, mode, source order and localized Draft handoff', () => {
  const registered = klingFilmRegistry.parse(JSON.parse(readFileSync('frontend/config/' + slug + '-reviewed-films.json', 'utf8')));
  const cards = Object.values(registered).map((film): ExampleGalleryVideo => {
    const root = 'https://media.maxvideoai.com/marketing-media/' + film.copyId + '/';
    return {
      id: film.id, href: '/video/' + film.id, engineIconId: slug, engineLabel: 'Kling 4.5 Preview',
      prompt: film.prompt, promptFull: film.prompt, aspectRatio: film.aspectRatio, generationMode: film.mode,
      priceLabel: null, hasAudio: true, durationSec: film.durationSec, videoUrl: root + film.sha256 + '.mp4',
      rawPosterUrl: root + film.posterSha256 + '.' + film.posterExt,
    };
  });
  for (const locale of locales) {
    const raw = read(locale);
    const copy = parseModelCinematicContent(raw.cinematic, slug);
    const examples = parseModelExamplesContent(raw.examples, slug, locale);
    const prompts = parseModelPromptingContent(raw.prompting, slug, locale);
    const current = buildCinematicPresentation(copy, examples, [], locale, undefined, cards)!;
    assert.equal(current.hero?.video?.src, cards.find(card => card.id === registered.passenger?.id)?.videoUrl);
    assert.deepEqual(current.heroDisplay, registered.passenger?.heroDisplay);
    assert.equal(current.promptFilm?.prompt, registered['red-corner']?.prompt);
    if (current.promptFilm) {
      assert.equal(current.promptFilm.prompt, prompts.reviewedFilm?.prompt);
      assert.deepEqual(current.promptFilm.chapters?.map(chapter => chapter.seconds), [1.5, 3.5, 5.5, 8.5]);
    }
    if (registered['route-nine']) {
      assert.equal(prompts.tabs.find(tab => tab.id === 'route-nine')?.copy, registered['route-nine'].prompt);
      assert.ok(!current.inlineFilmIds?.includes(registered['route-nine'].id), 'retain the long-form example in the gallery');
    }
    for (const [mode, key] of [['create', 'birthday'], ['image', 'photo-finish'], ['frames', 'tango']] as const) {
      const source = registered[key];
      const item = current.capabilities!.items.find(row => row.id === mode)!;
      assert.equal(item.demonstration?.result.originalSha256, source?.sha256);
      const url = new URL(item.actions[0].href, 'https://maxvideoai.com');
      assert.equal(url.searchParams.get('lang'), locale);
      assert.equal(url.searchParams.get('resolution'), '480p');
      assert.equal(url.searchParams.get('from'), source?.id ?? null);
      if (source) {
        assert.equal(item.demonstration?.prompt, source.prompt);
        assert.deepEqual(item.demonstration?.sources.map(frame => frame.originalSha256), source.inputs.map(frame => frame.sha256));
      }
    }
  }
});
