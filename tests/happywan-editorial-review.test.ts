import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { ModelCinematicCreateSection } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicCreateSection';
import { ModelCinematicExamples } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicExamples';
import { ModelCinematicPrompting } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicPrompting';
import { buildCinematicPresentation, type CinematicPresentation } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-data';
import { parseModelCinematicContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-content';
import { parseCinematicEditorialReviewManifest } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-editorial-review';
import { getCinematicVideoMedia } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-media';
import { parseModelExamplesContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-content';
import type { ModelExamplesViewModel } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-view-model';
import type { ModelPromptingViewModel } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-prompting-view-model';

const requireFrontend = createRequire(resolve('frontend/package.json'));
const React = requireFrontend('react');
const { renderToStaticMarkup } = requireFrontend('react-dom/server');
const { NextIntlClientProvider } = requireFrontend('next-intl');
const { ImageConfigContext } = requireFrontend('next/dist/shared/lib/image-config-context.shared-runtime');
const { imageConfigDefault } = requireFrontend('next/dist/shared/lib/image-config');
const imageConfig = { ...imageConfigDefault, ...requireFrontend('./next.config.js').images };
(globalThis as typeof globalThis & { React: typeof React }).React = React;

const modelSlug = 'happywan-prime';
const media = getCinematicVideoMedia(modelSlug)!;
const filmId = 'happywan-prime-create';
const sourceSha256 = media.publicProofs?.find(proof => proof.id === filmId)?.clip.sha256 ?? '';
const route = '/api/preview-media/happywan/modes/';
const size = { width: 512, height: 288 };
const frame = (digit: string) => {
  const sha256 = digit.repeat(64);
  return { url: route + sha256 + '.webp', sha256, ...size };
};
const frames = ['a', 'b', 'c', 'd'].map((digit, index) => ({ id: 'shot-' + index, ...frame(digit), frameIndex: 12 + index * 36 }));
const exactPrompt = "Keep the speaker's gaze aligned with the second skater.";
const editorialReview = {
  create: { filmId, sourceSha256, frames },
  assets: [
    { id: 'review-gallery', sourceSha256, display: frame('e') },
    { id: 'review-guide', sourceSha256, display: frame('f'), prompt: exactPrompt, video: {
      src: route + '1'.repeat(64) + '.mp4', poster: frame('f').url, ...size, durationSeconds: 7.041667, audio: false,
    } },
    { id: 'review-details', sourceSha256, display: frame('2') },
  ],
};

function withPreview<T>(environment: string, key: string, run: () => T): T {
  const before = [process.env.VERCEL_ENV, process.env.MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY];
  process.env.VERCEL_ENV = environment;
  process.env.MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY = key;
  try { return run(); }
  finally {
    if (before[0] === undefined) delete process.env.VERCEL_ENV;
    else process.env.VERCEL_ENV = before[0];
    if (before[1] === undefined) delete process.env.MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY;
    else process.env.MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY = before[1];
  }
}

function build(review = editorialReview) {
  const copy = JSON.parse(readFileSync(`content/models/en/${modelSlug}.json`, 'utf8'));
  const cinematic = copy.examples.cinematic;
  cinematic.createFilm = { assetId: filmId, eyebrow: 'Create', body: 'A dance film.',
    soundLabel: 'Watch the film with sound' };
  cinematic.createBreakdown = { title: 'The cuts', caption: 'Frames from this film.',
    shots: frames.map(item => ({ id: item.id, title: item.id, detail: 'A change in the scene.' })) };
  cinematic.gallery = { ...cinematic.gallery, previewAssetId: 'review-gallery', previewLabel: 'The family gallery' };
  cinematic.assetTitles = cinematic.assetTitles.filter((asset: { id: string }) => !asset.id.startsWith('review-'))
    .concat(review.assets.map(asset => ({ id: asset.id, title: asset.id })));
  cinematic.panels = [
    { id: 'guide', placement: 'prompting', layout: 'feature', eyebrow: 'Guide', title: 'Prompt guide', body: 'Staging and reactions', note: 'One exact film', assetIds: ['review-guide'] },
    { id: 'settings', placement: 'details', layout: 'feature', eyebrow: 'Details', title: 'Settings', body: 'A distinctive frame', note: 'Camera placement', assetIds: ['review-details'] },
  ];
  const examples = parseModelExamplesContent(copy.examples, modelSlug, 'en');
  const content = parseModelCinematicContent(copy.cinematic, modelSlug);
  return buildCinematicPresentation(content, examples, [], 'en', { ...media, editorialReview: review })!;
}

const previewKey = Buffer.alloc(32, 7).toString('base64');

function render(presentation: CinematicPresentation) {
  const gallery = { section: { title: 'Examples' }, decision: { examplesLinkHref: '/examples/happywan' } } as ModelExamplesViewModel;
  const guide = {
    section: { title: 'Prompt guide', intro: 'Plan the scene.' }, ui: { global: 'Notes' },
    referenceWorkflows: [], globalPrinciples: [], tabs: { items: [], notesById: {} },
  } as unknown as ModelPromptingViewModel;
  const markup = renderToStaticMarkup(React.createElement(ImageConfigContext.Provider, { value: imageConfig },
    React.createElement(NextIntlClientProvider, { locale: 'en', messages: {}, timeZone: 'UTC' },
      React.createElement(React.Fragment, null,
        React.createElement(ModelCinematicCreateSection, { presentation, workspaceHref: '/app?engine=' + modelSlug }),
        React.createElement(ModelCinematicExamples, { presentation, viewModel: gallery, hasRenderedVideos: false }),
        React.createElement(ModelCinematicPrompting, { presentation, viewModel: guide })))));
  return new JSDOM(markup).window.document;
}

test('Preview shows the real frame strip after Create, and each placement owns its protected visual', () => {
  withPreview('preview', previewKey, () => {
    const presentation = build();
    const document = render(presentation);
    const breakdown = document.querySelector('#proof-create #shot-breakdown')!;
    assert.ok(breakdown);
    assert.equal(breakdown.previousElementSibling?.className, 'cinema-create-editorial');
    assert.equal(breakdown.nextElementSibling?.id, 'capabilities');
    assert.deepEqual([...breakdown.querySelectorAll('img')].map(img => img.getAttribute('src')), frames.map(item => item.url));
    assert.ok([...breakdown.querySelectorAll('img')].every(img => img.loading === 'lazy' || img.getAttribute('loading') === 'lazy'));
    assert.equal(document.querySelector('.cinema-gallery-bridge img')?.getAttribute('src'), frame('e').url);
    const guide = document.querySelector('#prompting .cinema-prompt-proof')!;
    assert.equal(guide.querySelector('img')?.getAttribute('src'), frame('f').url);
    assert.equal(guide.querySelectorAll('[aria-haspopup="dialog"]').length, 1);
    assert.equal(guide.querySelector('dialog .cinema-prompt-text')?.textContent, exactPrompt);
    assert.equal(guide.querySelector('a[href*="videoPrompt"], .cinema-prompt-reuse'), null);
    assert.equal(presentation.examples.panels.find(panel => panel.placement === 'details')?.assetIds[0], 'review-details');
    assert.equal(presentation.assets.find(asset => asset.id === 'review-details')?.display.url, frame('2').url);
  });
});

test('production and a Preview without its key retain the public film and omit the editorial placements', () => {
  for (const [environment, key] of [['production', previewKey], ['preview', '']]) {
    withPreview(environment, key, () => {
      const presentation = build();
      assert.equal(presentation.createFilm?.id, filmId);
      assert.equal(presentation.examples.gallery?.previewAssetId, undefined);
      assert.deepEqual(presentation.examples.panels, []);
      assert.ok(!JSON.stringify(presentation).includes(exactPrompt));
      const document = render(presentation);
      assert.equal(document.querySelector('#shot-breakdown, .cinema-gallery-bridge img, #prompting .cinema-prompt-proof'), null);
    });
  }
});

test('reviewed Create stills must match their film, source hash and localized sequence', () => {
  withPreview('preview', previewKey, () => {
    for (const create of [
      { ...editorialReview.create, filmId: 'another-film' },
      { ...editorialReview.create, sourceSha256: 'a'.repeat(64) },
      { ...editorialReview.create, frames: frames.slice(1) },
      { ...editorialReview.create, frames: [...frames].reverse() },
    ]) {
      assert.throws(() => build({ ...editorialReview, create }), /reviewed Create|Cinematic shot breakdown/);
    }
  });
});

test('only content-addressed editorial files with exact registered sizes are admitted', () => {
  const previewSizes = Object.fromEntries([...frames, ...editorialReview.assets.map(asset => asset.display)]
    .map(image => [image.url.slice(route.length), 9_000]));
  const videoName = '1'.repeat(64) + '.mp4';
  previewSizes[videoName] = 4_000_000;
  const manifest = { models: { [modelSlug]: editorialReview }, previewSizes };
  assert.equal(parseCinematicEditorialReviewManifest(manifest).previewSizes[videoName], 4_000_000);
  assert.throws(() => parseCinematicEditorialReviewManifest({
    ...manifest, previewSizes: { ...previewSizes, [videoName]: 4_000_001 },
  }));
  const missing = { ...previewSizes };
  delete missing[frames[0].url.slice(route.length)];
  assert.throws(() => parseCinematicEditorialReviewManifest({ ...manifest, previewSizes: missing }), /exact staged size/);
  const badHash = structuredClone(manifest);
  badHash.models[modelSlug].create.frames[0].sha256 = '9'.repeat(64);
  assert.throws(() => parseCinematicEditorialReviewManifest(badHash), /hash must match/);
});

test('a complete public editorial review renders the same sections without a Preview key', () => {
  const root = 'https://media.maxvideoai.com/editorial/public/model-examples/happywan-modes/';
  const toPublic = (url: string) => url.replace(route, root);
  const review = {
    create: { ...editorialReview.create, frames: frames.map(item => ({ ...item, url: toPublic(item.url) })) },
    assets: editorialReview.assets.map(asset => ({
      ...asset,
      display: { ...asset.display, url: toPublic(asset.display.url) },
      video: asset.video && { ...asset.video, src: toPublic(asset.video.src), poster: toPublic(asset.video.poster) },
    })),
  };
  const manifest = { models: { [modelSlug]: review }, previewSizes: {} };
  const parsed = parseCinematicEditorialReviewManifest(manifest).models[modelSlug]!;
  withPreview('production', '', () => {
    const presentation = build(parsed);
    assert.deepEqual(presentation.createBreakdown?.frames.map(item => item.url), review.create.frames.map(item => item.url));
    assert.equal(presentation.examples.gallery?.previewAssetId, 'review-gallery');
    assert.equal(presentation.examples.panels.find(panel => panel.placement === 'details')?.assetIds[0], 'review-details');
    const document = render(presentation);
    assert.equal(document.querySelector('#prompting .cinema-prompt-proof video[preload="none"]')?.getAttribute('src'), review.assets[1].video?.src);
    assert.equal(document.querySelector('#prompting .cinema-prompt-proof dialog .cinema-prompt-text')?.textContent, exactPrompt);
    assert.equal(document.querySelector('[src^="/api/preview-media/"]'), null);
    assert.equal(document.querySelector('#proof-create .cinema-media-control--labelled')?.textContent, 'Watch the film with sound');
  });

  for (const invalid of [
    review.assets[1].video!.src + '?token=unexpected',
    review.assets[1].video!.src + '\n',
    review.assets[1].video!.src.replace('media.maxvideoai.com', 'other.example.com'),
    review.assets[1].video!.src.replace('/happywan-modes/', '/unrelated/'),
  ]) {
    const candidate = structuredClone(manifest);
    candidate.models[modelSlug].assets[1].video!.src = invalid;
    assert.throws(() => parseCinematicEditorialReviewManifest(candidate));
  }

  const mixed = structuredClone(manifest);
  mixed.models[modelSlug].assets[1].video!.poster = editorialReview.assets[1].video!.poster;
  assert.throws(() => parseCinematicEditorialReviewManifest(mixed), /mixes protected and public media/);
});
