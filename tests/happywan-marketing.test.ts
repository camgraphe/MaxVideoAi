import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { listRuntimeModels } from '../frontend/config/model-runtime';
import { JSDOM } from 'jsdom';

import { ModelCinematicExamples } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicExamples';
import { ModelCinematicCapabilities } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicCapabilities.client';
import { ModelCinematicCreateSection } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicCreateSection';
import { ModelCinematicHero } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicHero';
import { ModelCinematicPrompting } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicPrompting';
import { parseModelCinematicContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-content';
import { buildCinematicPresentation, type CinematicPresentation } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-data';
import { getCapabilityDemoMedia } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-capability-demo-media';
import { getCinematicVideoMedia } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-media';
import { buildModelDecisionData } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-decision-data';
import { buildHappyWanFamilyExampleItems } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-family-examples';
import { buildCinematicAlternatives } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-discovery';
import type { GalleryVideo } from '../frontend/server/videos-normalization';
import { HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX, HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX } from '../frontend/lib/happywan-gallery-review-paths';
import { REVIEWED_HAPPYWAN_EXAMPLE } from '../frontend/lib/marketing-media';
import { parseModelExamplesContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-content';
import type { ModelExamplesGalleryItem, ModelExamplesViewModel } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-view-model';
import { parseModelPromptingContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-prompting-content';
import { buildModelPromptingViewModel } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-prompting-view-model';
import { buildExamplesNextStepLinks } from '../frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-page-copy';
import { getComparePageOverride } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/_lib/compare-page-overrides';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { getExampleModelLanding } from '../frontend/lib/examples/modelLanding';
import { getExamplesHref, resolveExampleCanonicalSlug } from '../frontend/lib/examples-links';
import { getIndexableComparisonLocales } from '../frontend/lib/compare-hub/indexation';
import { isPublishedComparisonSlug } from '../frontend/lib/compare-hub/data';
import { getExampleFamilyCurrentModelSlugs, getExampleFamilyPageConfig, getExampleFamilyPrimaryModelSlug, getIndexedExampleFamilyIds } from '../frontend/lib/model-families';
import { getVideoEditorialPreset } from '../frontend/lib/video/editorial-presets';
import { MARKETING_NAV_DROPDOWNS, MARKETING_NAV_MODELS } from '../frontend/config/navigation';
import publicProofs from '../frontend/config/model-cinematic-public-proofs.json';
import heroDisplays from '../frontend/config/model-cinematic-hero-displays.json';

const requireFrontend = createRequire(path.resolve('frontend/package.json'));
const React = requireFrontend('react');
const { renderToStaticMarkup: renderMarkup } = requireFrontend('react-dom/server');
const { NextIntlClientProvider } = requireFrontend('next-intl');
const { ImageConfigContext } = requireFrontend('next/dist/shared/lib/image-config-context.shared-runtime');
const { imageConfigDefault } = requireFrontend('next/dist/shared/lib/image-config');
const imageConfig = { ...imageConfigDefault, ...requireFrontend('./next.config.js').images };
const renderToStaticMarkup = (node: unknown) =>
  renderMarkup(React.createElement(ImageConfigContext.Provider, { value: imageConfig }, node));
(globalThis as typeof globalThis & { React: typeof React }).React = React;

const locales = ['en', 'fr', 'es'] as const;
const models = ['happywan', 'happywan-prime'];
const pairs = ['happywan-vs-seedance-2-5', 'happywan-vs-happywan-prime', 'happywan-vs-wan-3'];
const galleryPaths = { en: '/examples/happywan', fr: '/fr/galerie/happywan', es: '/es/galeria/happywan' };
const read = (locale: string, slug: string) => JSON.parse(readFileSync(`content/models/${locale}/${slug}.json`, 'utf8'));

test('HappyWan pages opt into the cinematic template and use the exact localized variant and modes', () => {
  const promptIds = ['create-text', 'create-image', 'references', 'modify', 'extend'];
  for (const locale of locales) {
    const localizedTitles = new Set<string>();
    for (const slug of models) {
      const copy = read(locale, slug);
      const engine = getFalEngineById(slug);
      assert.ok(engine);
      const decision = buildModelDecisionData({ engine, locale, decisionContent: copy.decision });
      const content = parseModelCinematicContent(copy.cinematic, slug);
      const examples = parseModelExamplesContent(copy.examples, slug, locale);
      const prompts = parseModelPromptingContent(copy.prompting, slug, locale);
      const presentation = buildCinematicPresentation(content, examples, [], locale);
      assert.ok(decision && presentation);
      assert.equal(presentation.content.variant, 'video');
      assert.equal(presentation.content.titleLines.join(' '), engine.marketingName);
      assert.equal(decision.hero.primaryCta.href, `/app?engine=${slug}`);
      assert.equal(decision.hero.secondaryCta.href, galleryPaths[locale]);
      assert.deepEqual(presentation.capabilities?.items.flatMap(item => item.actions.map(action => action.mode)), engine.engine.modes);
      for (const action of presentation.capabilities?.items.flatMap(item => item.actions) ?? []) {
        const destination = new URL(action.href, 'https://maxvideoai.com');
        assert.equal(destination.searchParams.get('engine'), slug);
        assert.equal(destination.searchParams.get('lang'), locale);
      }
      assert.equal(prompts.section.showPromptLibrary, true);
      assert.deepEqual(prompts.tabs, []);
      assert.deepEqual(prompts.videoTabs?.map(tab => tab.id), promptIds);
      assert.deepEqual(prompts.tabNotes.map(note => note.tabId), promptIds);
      for (const tab of prompts.videoTabs ?? []) {
        assert.ok(tab.language === 'en' && tab.description);
        localizedTitles.add(tab.title);
      }
    }
    assert.equal(localizedTitles.size, models.length * promptIds.length);
  }
});

test('cinematic Prompt Lab cards use the exact reviewed results and defer playback', t => {
  const keys = ['VERCEL_ENV', 'MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY'];
  const previous = keys.map(key => [key, process.env[key]] as const);
  t.after(() => previous.forEach(([key, value]) => {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }));
  process.env.MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY = Buffer.alloc(32, 1).toString('base64');
  for (const locale of locales) {
    const sources = new Set<string>();
    for (const slug of models) {
      const copy = read(locale, slug);
      const content = parseModelPromptingContent(copy.prompting, slug, locale);
      const examples = parseModelExamplesContent(copy.examples, slug, locale);
      const cinematic = parseModelCinematicContent(copy.cinematic, slug);
      const build = () => {
        const presentation = buildCinematicPresentation(cinematic, examples, [], locale)!;
        const viewModel = buildModelPromptingViewModel({
          content, cinematic: presentation, locale, engineId: slug, modelSlug: slug, appGenerationEnabled: true,
          imageAnchorId: 'prompting', isVideoEngine: true, isImageEngine: false, supportsNativeAudio: true,
          demoPromptSource: 'editorial', defaultDemoPromptSource: 'editorial', demoMedia: null,
          defaultDemoPresentation: { audioBadgeLabel: '', altContext: '' }, referenceWorkflows: [],
        });
        return { presentation, viewModel };
      };
      process.env.VERCEL_ENV = 'production';
      const production = build();
      assert.equal(production.viewModel.tabs.items.length, 5);
      assert.ok(production.viewModel.tabs.items.every(tab => tab.video?.src.startsWith('https://media.maxvideoai.com/')));
      process.env.VERCEL_ENV = 'preview';
      const { viewModel, presentation } = build();
      assert.equal(viewModel.tabs.items.length, 5, slug);
      assert.equal(content.videoTabs?.[0].proof.id, slug === 'happywan' ? 'happywan-wrong-roar' : 'happywan-prime-exit-17');
      for (const [index, item] of viewModel.tabs.items.entries()) {
        const proof = content.videoTabs![index].proof;
        const asset = presentation.assets.find(asset => asset.id === proof.id);
        const demo = presentation.capabilities?.items.find(mode => mode.id === proof.id)?.demonstration;
        const video = asset?.video ?? demo?.result;
        assert.ok(video);
        assert.equal(item.video?.src, video.src);
        assert.equal(item.video?.poster, video.poster);
        assert.equal(item.copy, asset?.prompt ?? demo?.prompt);
        assert.ok(!sources.has(video.src));
        sources.add(video.src);
      }
      const html = renderToStaticMarkup(React.createElement(NextIntlClientProvider, { locale, messages: {}, timeZone: 'UTC' },
        React.createElement(ModelCinematicPrompting, { viewModel, presentation })));
      const dom = new JSDOM(html);
      const cards = dom.window.document.querySelectorAll('.cinema-prompt-recipe-grid > article');
      assert.equal(cards.length, 5);
      for (const card of cards) {
        assert.ok(card.querySelector('img[loading="lazy"]'));
        assert.ok(card.querySelector('video[preload="none"]:not([autoplay])'));
        assert.ok(card.querySelector('button[aria-haspopup="dialog"]'));
        assert.ok(card.querySelector('.cinema-prompt-text[lang="en"]'));
      }
      dom.window.close();
    }
  }
});

test('a cinematic video text hero and gallery link render without presenting another model as proof', () => {
  const slug = 'happywan';
  const copy = read('en', slug);
  const engine = getFalEngineById(slug)!;
  const decision = buildModelDecisionData({ engine, locale: 'en', decisionContent: copy.decision })!;
  const textHero = parseModelCinematicContent({ ...copy.cinematic, modelSlug: 'future-video', heroAssetId: null, capabilities: undefined }, 'future-video')!;
  const examples = parseModelExamplesContent({ ...copy.examples, modelSlug: 'future-video', cinematic: {
    ...copy.examples.cinematic,
    panels: [],
    createFilm: undefined,
    gallery: { ...copy.examples.cinematic.gallery, previewAssetId: undefined, previewLabel: undefined },
  } }, 'future-video', 'en');
  const presentation = buildCinematicPresentation(textHero, examples, [], 'en')!;
  const viewModel = { section: examples.section, decision: { examplesLinkHref: getExamplesHref(slug) } } as ModelExamplesViewModel;
  const html = renderToStaticMarkup(React.createElement(NextIntlClientProvider, { locale: 'en', messages: {}, timeZone: 'UTC' },
    React.createElement(React.Fragment, null,
      React.createElement(ModelCinematicHero, { presentation, decision }),
      React.createElement(ModelCinematicExamples, { presentation, viewModel, hasRenderedVideos: false }))));
  const document = new JSDOM(html).window.document;
  assert.equal(document.querySelector('h1')?.textContent, 'HappyWan');
  assert.equal(document.querySelector('video, img, link[rel="preload"]'), null);
  assert.equal(document.querySelector('a[data-analytics-cta-name="see_examples"]')?.getAttribute('href'), galleryPaths.en);
  assert.throws(() => buildCinematicPresentation({ ...textHero, heroAssetId: 'missing' }, examples, [], 'en'), /No reviewed media/);
  assert.throws(() => buildCinematicPresentation(textHero, examples, [], 'en', getCinematicVideoMedia('seedance-2-5-flash')), /No reviewed media/);
});

test('both HappyWan pages use the shared cinematic tabs and distinct CDN demos in production', t => {
  const previous = process.env.VERCEL_ENV;
  t.after(() => { if (previous === undefined) delete process.env.VERCEL_ENV; else process.env.VERCEL_ENV = previous; });
  process.env.VERCEL_ENV = 'production';
  for (const locale of locales) {
    for (const slug of models) {
      const copy = read(locale, slug);
      const content = parseModelCinematicContent(copy.cinematic, slug);
      const examples = parseModelExamplesContent(copy.examples, slug, locale);
      const presentation = buildCinematicPresentation(content, examples, [], locale)!;
      assert.ok(presentation.capabilities);
      const html = renderToStaticMarkup(React.createElement(NextIntlClientProvider, { locale, messages: {}, timeZone: 'UTC' },
        React.createElement(ModelCinematicCapabilities, { copy: presentation.capabilities, ui: presentation.ui })));
      const document = new JSDOM(html).window.document;
      assert.equal(document.querySelectorAll('[role="tablist"] [role="tab"]').length, 4);
      assert.equal(document.querySelector('[role="tab"][aria-selected="true"]')?.id, 'capability-tab-create');
      const sections = [...document.querySelectorAll('#capabilities [role="tabpanel"]')];
      assert.deepEqual(sections.map(section => section.id), ['capability-create', 'capability-references', 'capability-modify', 'capability-extend']);
      assert.ok(sections[0].querySelector('img[loading="lazy"]'));
      assert.equal(document.querySelector('.cinema-capability-guide'), null);
      assert.ok(sections.slice(1).every(section => section.hasAttribute('hidden') && !section.querySelector('video,audio')));
      assert.equal(document.querySelectorAll('video[preload="none"]').length, 1);
      assert.equal(document.querySelector('video[autoplay]'), null);
      assert.deepEqual([...document.querySelectorAll('a[data-analytics-cta-location="model_capabilities"]')].map(node => {
        const href = new URL(node.getAttribute('href')!, 'https://maxvideoai.com');
        assert.equal(href.searchParams.get('engine'), slug);
        assert.equal(href.searchParams.get('lang'), locale);
        return href.searchParams.get('mode');
      }), ['t2v', 'i2v', 'ref2v', 'v2v', 'extend']);
      const results = presentation.capabilities.items.map(item => item.demonstration?.result.src);
      assert.ok(results.every(src => src?.startsWith('https://media.maxvideoai.com/editorial/public/model-examples/happywan-modes/')));
      assert.equal(new Set(results).size, 4);
    }
  }
});

test('a reviewed capability uses its exact public source and result without a Preview key', t => {
  const environment = ['VERCEL_ENV', 'MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY'];
  const previous = new Map(environment.map(key => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.VERCEL_ENV = 'production';
  delete process.env.MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY;
  const proof = getCapabilityDemoMedia('happywan-prime', 'references');
  assert.ok(proof?.prompt.startsWith('TITLE: STRICTLY LIVE'));
  assert.equal(proof.sources.length, 1);
  assert.equal(proof.sources[0].kind, 'image');
  assert.ok([proof.sources[0].src, proof.result.src, proof.result.poster].every(src => src.startsWith('https://media.maxvideoai.com/')));
  assert.equal(proof.result.height, 720);
  assert.equal(proof.result.audio, true);
  const french = read('fr', 'happywan-prime');
  const content = parseModelCinematicContent(french.cinematic, 'happywan-prime');
  const examples = parseModelExamplesContent(french.examples, 'happywan-prime', 'fr');
  const presentation = buildCinematicPresentation(content, examples, [], 'fr');
  const demo = presentation?.capabilities?.items.find(item => item.id === 'references')?.demonstration;
  assert.equal(demo?.resultLabel, 'Strictly Live');
  assert.equal(demo?.sourceLabels.length, proof.sources.length);
});

test('a cinematic hero can link directly to its original film with sound before any video mounts', () => {
  const slug = 'happywan-prime';
  const locale = 'fr';
  const copy = read(locale, slug);
  const watchWithSoundLabel = 'Voir le film avec le son';
  const engine = getFalEngineById(slug)!;
  const decision = buildModelDecisionData({ engine, locale, decisionContent: copy.decision })!;
  const content = parseModelCinematicContent({ ...copy.cinematic, watchWithSoundLabel }, slug);
  const examples = parseModelExamplesContent(copy.examples, slug, locale);
  const presentation = buildCinematicPresentation(content, examples, [], locale)!;
  assert.ok(presentation.hero?.video);
  const render = (value: CinematicPresentation) => new JSDOM(renderToStaticMarkup(
    React.createElement(NextIntlClientProvider, { locale, messages: {}, timeZone: 'UTC' },
      React.createElement(ModelCinematicHero, { presentation: value, decision })),
  )).window.document;
  const document = render(presentation);
  const link = document.querySelector<HTMLAnchorElement>('.cinema-actions a[target="_blank"]');
  assert.equal(link?.textContent, watchWithSoundLabel);
  assert.equal(link?.href, presentation.hero.video.src);
  assert.equal(link?.rel, 'noopener noreferrer');
  assert.ok(document.querySelector('.cinema-actions a[href="/fr/modeles/happywan"]'));
  assert.equal(document.querySelector('video'), null);
  assert.ok(document.querySelector('.cinema-hero-playback'));

  const silent = { ...presentation, hero: { ...presentation.hero, video: { ...presentation.hero.video, audio: false } } };
  assert.equal(render(silent).querySelector('.cinema-actions a[target="_blank"]'), null);
});

test('a reviewed cinematic short keeps the original playback and video prompt handoff below the hero', () => {
  const slug = 'happywan-prime';
  const locale = 'fr';
  const copy = read(locale, slug);
  const content = parseModelCinematicContent({ ...copy.cinematic, heroAssetId: null }, slug);
  const proof = getCinematicVideoMedia(slug)?.publicProofs?.find(item => item.id === 'happywan-prime-create');
  assert.ok(proof);
  function render(assetId: string) {
    const examples = parseModelExamplesContent({ ...copy.examples, cinematic: {
      ...copy.examples.cinematic,
      panels: [{
        id: 'cinema-short', layout: 'grid', showWhenReady: true, eyebrow: 'Court métrage',
        title: 'Une scène courte', body: 'Une danse en amphithéâtre.', note: 'Son natif.', assetIds: [assetId],
      }],
    } }, slug, locale);
    const presentation = buildCinematicPresentation(content, examples, [], locale)!;
    const viewModel = { section: examples.section, decision: { examplesLinkHref: galleryPaths[locale] } } as ModelExamplesViewModel;
    const html = renderToStaticMarkup(React.createElement(NextIntlClientProvider, { locale, messages: {}, timeZone: 'UTC' },
      React.createElement(ModelCinematicExamples, { presentation, viewModel, hasRenderedVideos: false })));
    return new JSDOM(html).window.document;
  }
  assert.equal(render('unreviewed-short').querySelector('#proof-cinema-short'), null);
  const panel = render(proof.id).querySelector('#proof-cinema-short');
  const video = panel?.querySelector('.cinema-editorial-media--frame video[preload="none"]');
  assert.equal(video?.getAttribute('src'), proof.clip.src);
  assert.equal(panel?.querySelector('dialog p[lang="en"]')?.textContent, proof.prompt);
  assert.equal(panel?.querySelector('dialog .cinema-source-link')?.getAttribute('href'), proof.clip.src);
  const reuseHref = panel?.querySelector('dialog a[data-analytics-cta-name="reuse_example"]')?.getAttribute('href');
  assert.ok(reuseHref);
  assert.deepEqual(Object.fromEntries(new URL(reuseHref, 'https://maxvideoai.com').searchParams), {
    engine: slug, mode: 't2v', videoPrompt: proof.id, lang: locale,
  });
});

test('Soft Capture leads the shared Create section with its original, stills, sound and exact prompt', t => {
  const enable = 'MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW';
  const prompt = 'MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_PROMPT';
  const env = [enable, prompt, 'VERCEL_ENV'];
  const previous = new Map(env.map(key => [key, process.env[key]]));
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env[prompt] = 'Unverified prompt';
  const proof = publicProofs.find(item => item.id === 'soft-capture');
  assert.ok(proof);
  const soundLabels = { en: 'Watch the film with sound', fr: 'Voir le film avec le son', es: 'Ver la película con sonido' };
  function render(locale: (typeof locales)[number], slug = 'happywan') {
    const copy = read(locale, slug);
    const content = parseModelCinematicContent(copy.cinematic, slug);
    const examples = parseModelExamplesContent(copy.examples, slug, locale);
    const presentation = buildCinematicPresentation(content, examples, [], locale)!;
    const viewModel = { section: examples.section, decision: { examplesLinkHref: galleryPaths[locale] } } as ModelExamplesViewModel;
    const html = renderToStaticMarkup(React.createElement(NextIntlClientProvider, { locale, messages: {}, timeZone: 'UTC' },
      React.createElement(React.Fragment, null,
        React.createElement(ModelCinematicCreateSection, { presentation, workspaceHref: '/app?engine=' + slug }),
        React.createElement(ModelCinematicExamples, { presentation, viewModel, hasRenderedVideos: false,
          sectionId: presentation.createFilm ? 'rendered-examples' : 'examples' }),
        React.createElement('section', { id: 'prompting' }))));
    return new JSDOM(html).window.document;
  }
  process.env[enable] = '1';
  process.env.VERCEL_ENV = 'production';
  assert.equal(render('fr', 'happywan-prime').querySelector('#proof-soft-capture'), null);
  for (const locale of locales) {
    const document = render(locale);
    const film = document.querySelector('#proof-create .cinema-create-editorial figure#proof-soft-capture');
    assert.ok(document.querySelector('#examples + #rendered-examples + #prompting'));
    assert.equal(document.querySelector('#proof-create h2')?.textContent, 'Soft Capture');
    assert.ok(document.querySelector('#proof-create #capabilities [role="tablist"]'));
    assert.equal(film?.querySelector('.cinema-editorial-media--create video[preload="none"]')?.getAttribute('src'), proof.clip.src);
    assert.equal(film?.querySelector('video')?.hasAttribute('autoplay'), false);
    assert.equal(film?.querySelector('video')?.hasAttribute('muted'), false);
    const poster = film?.querySelector('img[loading="lazy"]')?.getAttribute('src');
    assert.ok(poster);
    assert.equal(new URL(poster, 'https://maxvideoai.com').searchParams.get('url'), proof.display.url);
    assert.equal(film?.querySelector('button[aria-label="' + soundLabels[locale] + ' — Soft Capture"]')?.textContent, soundLabels[locale]);
    assert.equal(document.querySelectorAll('#proof-create #shot-breakdown img[loading="lazy"]').length, 6);
    assert.equal(document.querySelector('#proof-create .cinema-create-actions dialog .cinema-prompt-text')?.textContent, proof.prompt);
    assert.ok(document.querySelector('#proof-create a[href*="videoPrompt=soft-capture"]'));
  }
});

test('the HappyWan train retains its original and recipe for Examples without a marketing placement', () => {
  const slug = 'happywan';
  const trainId = 'happywan-create';
  for (const locale of locales) {
    const copy = read(locale, slug);
    const content = parseModelCinematicContent(copy.cinematic, slug);
    const examples = parseModelExamplesContent(copy.examples, slug, locale);
    const presentation = buildCinematicPresentation(content, examples, [], locale);
    assert.ok(presentation);
    assert.notEqual(presentation.hero?.id, trainId);
    assert.ok(!presentation.assets.some(asset => asset.id === trainId));
  }
  const proof = publicProofs.find(item => item.id === trainId);
  assert.ok(proof);
  assert.equal(proof.placement, 'examples-only');
  assert.ok(proof.clip.src.endsWith(`/${proof.clip.sha256}.mp4`));
  const recipe = getVideoEditorialPreset(slug, trainId);
  assert.equal(recipe?.prompt, proof.prompt);
  assert.deepEqual(recipe?.snapshot.core, { durationSec: 18, resolution: '720p', aspectRatio: '21:9', audio: true });
  assert.ok(!heroDisplays.assets.some(asset => asset.id === trainId));
});

test('each featured HappyWan showcase reuses its verified original and exact text-to-video recipe', () => {
  const expected = [['happywan', 'happywan-atlantic-stairs'], ['happywan-prime', 'happywan-prime-exit-17']] as const;
  const withSound = { en: 'Watch the film with sound', fr: 'Voir le film avec le son', es: 'Ver la película con sonido' };
  for (const [slug, id] of expected) {
    const media = getCinematicVideoMedia(slug);
    assert.equal(media?.heroAutoplay, false);
    assert.ok(media?.publicProofs?.length);
    const proof = media.publicProofs.find(item => item.id === id);
    assert.ok(proof);
    assert.equal(media.create.src, proof.clip.src);
    assert.ok(heroDisplays.assets.some(asset => asset.id === id && asset.originalSha256 === proof.original.sha256));
    for (const locale of locales) {
      const copy = read(locale, slug);
      const content = parseModelCinematicContent(copy.cinematic, slug);
      const examples = parseModelExamplesContent(copy.examples, slug, locale);
      const hero = buildCinematicPresentation(content, examples, [], locale)?.hero;
      assert.ok(hero?.video && hero.videoCreation);
      assert.equal(content?.watchWithSoundLabel, withSound[locale]);
      assert.equal(hero.id, id);
      assert.equal(hero.engineId, slug);
      assert.equal(hero.watchHref, undefined);
      assert.equal(hero.originalVideoHref, hero.video.src);
      assert.equal(hero.video.src, proof.clip.src);
      assert.equal(hero.video.width, 1280);
      assert.equal(hero.video.height, 720);
      assert.equal(hero.video.audio, true);
      const href = new URL(hero.videoCreation.href, 'https://maxvideoai.com');
      assert.equal(href.searchParams.get('engine'), slug);
      assert.equal(href.searchParams.get('mode'), 't2v');
      assert.equal(href.searchParams.get('lang'), locale);
      assert.equal(href.searchParams.has('from'), false);
      assert.equal(href.searchParams.get('videoPrompt'), id);
      const recipe = getVideoEditorialPreset(slug, id);
      assert.equal(recipe?.prompt, hero.prompt);
      assert.deepEqual(recipe?.snapshot.core, { durationSec: 7, resolution: '720p', aspectRatio: '16:9', audio: true });
    }
  }
});

test('model pages keep their featured HappyWan film and omit its imported copy from the gallery rail', () => {
  for (const slug of models) {
    const locale = 'en';
    const copy = read(locale, slug);
    const content = parseModelCinematicContent(copy.cinematic, slug);
    const examples = parseModelExamplesContent(copy.examples, slug, locale);
    const presentation = buildCinematicPresentation(content, examples, [], locale)!;
    const proof = presentation.media?.publicProofs?.find(item => item.id === presentation.hero?.id);
    assert.ok(proof?.exampleVideoId);

    const imported: ModelExamplesGalleryItem = {
      id: proof.exampleVideoId,
      href: '/video/' + proof.exampleVideoId,
      videoUrl: 'https://media.maxvideoai.com/editorial/imported-example.mp4',
      posterUrl: proof.display.url,
      title: 'Featured film copy',
      alt: 'Featured film copy',
      audioBadgeLabel: null, durationLabel: '7s', aspectRatio: '16:9', category: 'video',
      recreateHref: null, recreateLabel: null, tags: [],
    };
    const render = (items: ModelExamplesGalleryItem[]) => {
      const viewModel = { section: examples.section, anchorId: 'examples', decision: {
        items, examplesLinkHref: galleryPaths[locale], viewAllLabel: 'See all examples',
      } } as ModelExamplesViewModel;
      const html = renderToStaticMarkup(React.createElement(NextIntlClientProvider, { locale, messages: {}, timeZone: 'UTC' },
        React.createElement(ModelCinematicExamples, { presentation, viewModel, hasRenderedVideos: true })));
      return new JSDOM(html).window.document;
    };
    const bridge = render([imported]);
    assert.equal(bridge.querySelector('.cinema-gallery-card'), null);
    assert.ok(bridge.querySelector('.cinema-gallery-bridge a[href="/examples/happywan"]'));
    const withAnother = render([imported, { ...imported, id: 'another-film', href: '/video/another-film', title: 'Another film' }]);
    assert.equal(withAnother.querySelectorAll('.cinema-gallery-card').length, 1);
    assert.equal(withAnother.querySelector('.cinema-gallery-card figcaption a')?.getAttribute('href'), '/video/another-film');
    assert.equal(presentation.hero?.originalVideoHref, proof.clip.src);
  }
});

test('the cinematic family rail uses the sibling playlist with attributed, playable posters', () => {
  const id = 'hwr_' + '4'.repeat(32);
  const review = {
    id, userId: null, engineId: 'happywan', engineLabel: 'HappyWan', durationSec: 27,
    prompt: '', promptExcerpt: 'The Wrong Roar', aspectRatio: 'auto', outputWidth: 1278, outputHeight: 720, hasAudio: true,
    videoUrl: HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX + id + '/original',
    thumbUrl: HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX + id + '/poster',
    previewReviewHref: HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX + id, canUpscale: false,
    visibility: 'private', indexable: false, createdAt: '2026-12-07T00:00:00.000Z',
  } satisfies GalleryVideo;
  const [publicCopy] = buildHappyWanFamilyExampleItems([{
    ...review, id: 'public-copy', previewReviewHref: undefined, visibility: 'public', indexable: true,
    videoUrl: 'https://media.maxvideoai.com/editorial/example.mp4',
    thumbUrl: 'https://media.maxvideoai.com/editorial/example.jpg',
  }], 'happywan-prime', 'fr');
  assert.equal(publicCopy?.href, '/video/public-copy');
  assert.match(publicCopy.metadata, /^HappyWan · 27 s/);
  const safeItems = buildHappyWanFamilyExampleItems([
    { ...review, id: REVIEWED_HAPPYWAN_EXAMPLE.videoId },
    { ...review, engineId: 'happywan-prime' },
    { ...review, previewReviewHref: HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX + 'hwr_' + '5'.repeat(32) },
    { ...review, previewReviewHref: undefined },
    review,
  ], 'happywan-prime', 'fr');
  assert.deepEqual(safeItems.map(item => item.id), [id]);
  const copy = read('fr', 'happywan-prime');
  const content = parseModelCinematicContent(copy.cinematic, 'happywan-prime');
  const examples = parseModelExamplesContent(copy.examples, 'happywan-prime', 'fr');
  const presentation = buildCinematicPresentation(content, examples, [], 'fr')!;
  const sameModelPlacement: ModelExamplesGalleryItem = {
    id: 'existing-prime-placement',
    href: '/video/existing-prime-placement',
    videoUrl: 'https://media.maxvideoai.com/editorial/prime-placement.mp4',
    posterUrl: 'https://media.maxvideoai.com/editorial/prime-placement.webp',
    title: 'Prime film already placed in a workflow',
    alt: 'Prime film already placed in a workflow',
    audioBadgeLabel: null, durationLabel: '26 s', aspectRatio: '16:9', category: 'video',
    recreateHref: null, recreateLabel: null, tags: [],
  };
  const viewModel = { section: examples.section, anchorId: 'examples', decision: {
    items: [sameModelPlacement], examplesLinkHref: galleryPaths.fr, viewAllLabel: 'Voir les exemples',
  } } as ModelExamplesViewModel;
  const html = renderToStaticMarkup(React.createElement(NextIntlClientProvider, { locale: 'fr', messages: {}, timeZone: 'UTC' },
    React.createElement(ModelCinematicExamples, { presentation, viewModel, hasRenderedVideos: true, familyExamples: safeItems, galleryOnly: true })));
  const doc = new JSDOM(html).window.document;
  assert.equal(doc.querySelector('#rendered-examples h2')?.textContent, 'Exemples de la famille HappyWan');
  assert.equal(doc.querySelector('.cinema-gallery-card figcaption a')?.getAttribute('href'), review.previewReviewHref);
  assert.equal(doc.querySelector('.cinema-gallery-card figcaption small')?.textContent, 'HappyWan · 27 s · 16:9');
  assert.equal(doc.querySelector('.cinema-gallery-card img')?.getAttribute('src'), review.thumbUrl);
  assert.equal(doc.querySelector('.cinema-gallery-card video')?.getAttribute('preload'), 'none');
  assert.equal(doc.querySelector('a[href="/video/existing-prime-placement"]'), null);
  assert.equal(doc.querySelector('.cinema-gallery-bridge'), null);
});

test('both HappyWan model sheets decorate every comparison card with a real thumbnail', () => {
  for (const slug of models) {
    const copy = read('fr', slug);
    const alternatives = buildCinematicAlternatives(slug, 'fr', copy.cinematic.alternatives.models);
    assert.equal(alternatives.length, copy.cinematic.alternatives.models.length);
    assert.ok(alternatives.every(model => model.poster));
    if (slug === 'happywan-prime') {
      const horse = alternatives.find(model => model.slug === 'happy-horse-1-1');
      assert.equal(horse?.poster, 'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/e1676ced-d175-4892-8ab8-0b915c8206c6.jpg');
    }
  }
});

test('Prime opens its Create examples with the four modes and shows the dance film in Specifications', () => {
  const slug = 'happywan-prime';
  const filmId = 'happywan-prime-create';
  for (const locale of locales) {
    const copy = read(locale, slug);
    const content = parseModelCinematicContent(copy.cinematic, slug);
    const examples = parseModelExamplesContent(copy.examples, slug, locale);
    const presentation = buildCinematicPresentation(content, examples, [], locale)!;
    assert.equal(presentation.createFilm, undefined);
    assert.equal(presentation.createBreakdown, undefined);
    assert.equal(presentation.examples.showModesInExamples, true);
    assert.deepEqual(presentation.examples.panels.find(panel => panel.placement === 'details')?.assetIds, [filmId]);
    assert.ok(!presentation.examples.panels.some(panel => panel.placement !== 'details' && panel.assetIds.includes(filmId)));
    assert.ok(!presentation.assets.some(asset => asset.id === 'happywan-prime-the-last-pair'));
    assert.equal(presentation.examples.gallery?.previewAssetId, undefined);

    const film = presentation.assets.find(asset => asset.id === filmId);
    assert.ok(film?.video && film.videoCreation);
    assert.equal(film.video.audio, true);
    assert.equal(film.video.width / film.video.height, 16 / 9);
    assert.equal(film.originalVideoHref, film.video.src);
    assert.equal(getVideoEditorialPreset(slug, filmId)?.prompt, film.prompt);

    const html = renderToStaticMarkup(React.createElement(NextIntlClientProvider, { locale, messages: {}, timeZone: 'UTC' },
      React.createElement(ModelCinematicCreateSection, { presentation, workspaceHref: '/app?engine=' + slug })));
    const document = new JSDOM(html).window.document;
    assert.equal(document.querySelectorAll('#examples [role="tablist"] button').length, 4);
    assert.ok(document.querySelector('#examples #capability-create[role="tabpanel"]:not([hidden])'));
    assert.equal(document.querySelector('#shot-breakdown, #proof-happywan-prime-the-last-pair'), null);
  }
});

test('one HappyWan gallery owns both variants and leads with the localized Seedance comparison', () => {
  const publication = getExampleFamilyPageConfig('happywan');
  assert.equal(publication?.stage, 'indexed');
  assert.ok(getIndexedExampleFamilyIds().includes('happywan'));
  assert.equal(publication?.showInNav, true);
  assert.equal(resolveExampleCanonicalSlug('happywan-prime'), 'happywan');
  assert.equal(getExampleFamilyPrimaryModelSlug('happywan'), 'happywan');
  assert.deepEqual(getExampleFamilyCurrentModelSlugs('happywan'), models);
  assert.equal(resolveExampleCanonicalSlug('wan-3'), 'wan');
  assert.equal(resolveExampleCanonicalSlug('happy-horse-1-1'), 'happy-horse');
  for (const pair of pairs) {
    assert.ok(isPublishedComparisonSlug(pair), pair);
    assert.deepEqual(getIndexableComparisonLocales(pair), locales);
  }
  for (const locale of locales) {
    assert.match(getExampleModelLanding(locale, 'happywan')?.heroTitle ?? '', /HappyWan.*HappyWan Prime/);
    const links = buildExamplesNextStepLinks({ appLocale: locale, locale, familySlug: 'happywan', pricingPath: '/pricing',
      isKlingLanding: false, isLtxLanding: false, isSeedanceLanding: false, isVeoLanding: false });
    assert.deepEqual(links.map(link => link.href.split('/').pop()), pairs);
    for (const pair of pairs) {
      assert.ok(getComparePageOverride(locale, pair)?.primaryLinks?.some(link => link.href === galleryPaths[locale]));
    }
  }
});

test('the Models menu links to the default Alibaba variant and preserves its primary inventory', () => {
  assert.equal(MARKETING_NAV_MODELS.length, 14);
  const happywan = MARKETING_NAV_MODELS[1];
  assert.equal(happywan?.key, 'happywan');
  assert.equal(happywan?.brandId, 'alibaba');
  assert.deepEqual(happywan?.href, { pathname: '/models/[slug]', params: { slug: 'happywan' } });
  const moreModels = MARKETING_NAV_DROPDOWNS.models?.sections?.find(section => section.key === 'moreModels')?.items;
  const publishedReleases = ['kling-v4-5-preview', 'seedance-2-6', 'seedance-2-6-flash'].filter(slug => {
    const policy = listRuntimeModels().find(model => model.slug === slug)?.publication.model;
    return policy?.published && policy.indexable;
  });
  assert.equal(moreModels?.length, 7 + publishedReleases.length);
  assert.deepEqual(moreModels?.slice(0, publishedReleases.length).map(item => item.key), publishedReleases);
  assert.ok(moreModels?.some(item => item.key === 'kling-3-turbo-pro'));
  assert.deepEqual(moreModels?.find(item => item.key === 'nano-banana-3')?.href, {
    pathname: '/models/[slug]',
    params: { slug: 'nano-banana-3' },
  });
  assert.ok(!moreModels?.some(item => item.key === 'happywan' || item.key === 'happywan-prime'));
});

test('locale sitemaps include the canonical HappyWan family and omit Prime aliases and pagination', async () => {
  const react = requireFrontend('react') as { cache?: (fn: unknown) => unknown };
  react.cache ??= fn => fn;
  const previousEnvironment = process.env.NODE_ENV;
  process.env.NODE_ENV = 'development';
  try {
    const { getLocaleSitemapEntries } = await import('../frontend/lib/sitemapData');
    const paths = { en: '/examples/happywan', fr: '/fr/galerie/happywan', es: '/es/galeria/happywan' };
    for (const locale of ['en', 'fr', 'es'] as const) {
      const entries = await getLocaleSitemapEntries(locale);
      const family = entries.filter(entry => entry.englishPath.startsWith('/examples/happywan'));
      assert.equal(family.length, 1);
      assert.equal(family[0].englishPath, '/examples/happywan');
      assert.equal(new URL(family[0].url).pathname, paths[locale]);
    }
  } finally {
    if (previousEnvironment === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousEnvironment;
  }
});
