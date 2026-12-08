import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import * as React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { ExamplesHeroVideo } from '../frontend/components/examples/ExamplesHeroVideo.client';
import previews from '../frontend/config/gallery-hover-catalog.generated.json';
import { isCatalogGalleryHoverUrl, projectPublishedGalleryHoverCatalog, publicGalleryHoverObjectKey, resolveGalleryHoverPreview } from '../frontend/server/gallery-hover-preview-source';

(globalThis as typeof globalThis & { React: typeof React }).React = React;

const root = process.cwd();
const galleryCardPath = join(root, 'frontend/components/examples/ExampleGalleryCard.tsx');
const galleryClientPath = join(root, 'frontend/components/examples/ExamplesGalleryGrid.client.tsx');
const galleryGridPath = join(root, 'frontend/components/examples/ExamplesGalleryGrid.tsx');
const galleryStylesPath = join(root, 'frontend/components/examples/examples-masonry.module.css');
const examplesHeadPath = join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/head.tsx');
const examplesPageViewPath = join(
  root,
  'frontend/app/(localized)/[locale]/(marketing)/examples/_components/examples-page-view.tsx'
);
const examplesRouteSectionsPath = join(
  root,
  'frontend/app/(localized)/[locale]/(marketing)/examples/_components/examples-route-sections.tsx'
);

const readSource = (path: string) => readFileSync(path, 'utf8');

test('examples hero gives its single responsive poster high priority before hydration', () => {
  const dom = new JSDOM(renderToStaticMarkup(React.createElement(ExamplesHeroVideo, {
    src: 'https://media.maxvideoai.com/example.mp4',
    type: 'video/mp4',
    poster: '/poster.jpg',
    ariaLabel: 'Example',
  })));
  try {
    const images = dom.window.document.querySelectorAll('img');
    assert.equal(images.length, 1, 'initial markup must not introduce a second poster');
    assert.equal(images[0].getAttribute('fetchpriority'), 'high');
    assert.notEqual(images[0].getAttribute('loading'), 'lazy');
    assert.ok(images[0].getAttribute('srcset'), 'the browser still chooses a responsive image');
    assert.equal(dom.window.document.querySelector('video'), null, 'the initial poster must not require a video request');
  } finally {
    dom.window.close();
  }
});

test('examples gallery owns the single prioritized opening poster', () => {
  const cardSource = readSource(galleryCardPath);
  const clientSource = readSource(galleryClientPath);
  const gridSource = readSource(galleryGridPath);
  const pageViewSource = readSource(examplesPageViewPath);
  const routeSectionsSource = readSource(examplesRouteSectionsPath);

  assert.doesNotMatch(pageViewSource, /<ExamplesMainVideoFeature/);
  assert.match(pageViewSource, /prioritizeFirstPoster=\{true\}/);
  assert.match(routeSectionsSource, /prioritizeFirstPoster=\{prioritizeFirstPoster\}/);
  assert.match(gridSource, /<ExamplesGalleryGridClient \{\.\.\.props\}/);
  assert.match(clientSource, /prioritizePoster=\{prioritizeFirstPoster && video\.id === firstVisibleId\}/);
  assert.match(cardSource, /priority=\{prioritizePoster\}/);
  assert.match(cardSource, /fetchPriority=\{prioritizePoster \? 'high' : frame \? 'auto' : undefined\}/);
  assert.doesNotMatch(cardSource, /priority=\{isFirst\}/);
});

test('examples gallery keeps one responsive DOM tree through mobile hydration', () => {
  const clientSource = readSource(galleryClientPath);
  const stylesSource = readSource(galleryStylesPath);

  assert.doesNotMatch(clientSource, /const \[isMobile,\s*setIsMobile\]/);
  assert.doesNotMatch(clientSource, /isMobile\s*\?/);
  assert.match(clientSource, /buildGalleryOpening/);
  assert.match(stylesSource, /flex-wrap:\s*wrap/);
  assert.match(stylesSource, /break-inside:\s*avoid/);
});

test('streamed gallery prices reserve wrapping space using each card width', () => {
  const cardSource = readSource(galleryCardPath);
  const stylesSource = readSource(galleryStylesPath);

  assert.match(cardSource, /priceSlot !== undefined \? <span className=\{styles\.priceSlot\}>\{priceSlot\}<\/span>/,
    'pending, available and unavailable slots must retain the same reserved row');
  assert.match(stylesSource, /\.card\{[^}]*container-type:\s*inline-size[^}]*container-name:\s*example-card/,
    'price wrapping must follow actual card width, including narrow opening portraits');
  assert.match(stylesSource, /\.priceSlot\{min-height:\s*2\.8em\}/,
    'wide cards reserve two lines without needlessly covering four lines of poster');
  assert.match(stylesSource, /@container example-card \(max-width:\s*200px\)\{\s*\.priceSlot\{min-height:\s*4\.2em\}\s*\}/);
  assert.match(stylesSource, /@container example-card \(max-width:\s*150px\)\{\s*\.priceSlot\{min-height:\s*5\.6em\}\s*\}/);
  assert.doesNotMatch(stylesSource, /\.priceSlot\{[^}]*(?:line-clamp|overflow:\s*hidden|(?:^|;)height:)/,
    'future longer labels may expand; current price and scenario text must never be clipped');
});

test('examples head leaves image selection to the route hero', () => {
  const headSource = readSource(examplesHeadPath);

  assert.match(headSource, /rel="preconnect" href="https:\/\/media\.maxvideoai\.com"/);
  assert.doesNotMatch(headSource, /listExamplesPage|buildOptimizedPosterUrl|rel="preload"|fetchPriority/);
});

test('the published catalog clips are immutable and bound to the exact public original', () => {
  const sources = Object.entries(previews);
  assert.ok(sources.length > 0);
  for (const [original, clip] of sources) {
    assert.equal(isCatalogGalleryHoverUrl(original, clip), true);
    assert.equal(resolveGalleryHoverPreview(original, null), clip);
    assert.equal(resolveGalleryHoverPreview(original + '?different=source', null), undefined);
  }
});

test('bulk gallery previews use immutable paths scoped to their exact public source or marketing copy', () => {
  const digest = 'b'.repeat(64);
  const original = 'https://media.maxvideoai.com/renders/a/b.mp4';
  const originalDigest = createHash('sha256').update(original).digest('hex');
  assert.equal(publicGalleryHoverObjectKey(original, digest), `marketing/gallery-hover/hover-v1/${originalDigest}/${digest}.mp4`);
  const copy = 'abcdef00-1234-4556-8789-0123456789ab';
  const copied = `https://media.maxvideoai.com/marketing-media/${copy}/${'a'.repeat(64)}.mp4`;
  assert.equal(publicGalleryHoverObjectKey(copied, digest), `marketing-media/${copy}/hover-v1/${digest}.mp4`);
  assert.equal(publicGalleryHoverObjectKey(original + '?signed=1', digest), undefined);
  assert.equal(publicGalleryHoverObjectKey(original.replace('media.maxvideoai.com', 'other.example'), digest), undefined);
  assert.equal(publicGalleryHoverObjectKey(original.replace('/renders/', '/renders/previews/'), digest), undefined);
  assert.equal(publicGalleryHoverObjectKey(original, 'unverified-hash'), undefined);
});

test('a later batch preserves existing public clips and drops retired or mismatched references', () => {
  const existing = 'https://media.maxvideoai.com/renders/a/existing.mp4';
  const retired = 'https://media.maxvideoai.com/renders/a/retired.mp4';
  const incoming = 'https://media.maxvideoai.com/renders/a/incoming.mp4';
  const bad = 'https://media.maxvideoai.com/renders/a/wrong.mp4';
  const url = (source: string) => 'https://media.maxvideoai.com/' + publicGalleryHoverObjectKey(source, 'f'.repeat(64));
  assert.deepEqual(projectPublishedGalleryHoverCatalog(
    new Set([existing, incoming, bad]),
    { [existing]: url(existing), [retired]: url(retired) },
    [[incoming, url(incoming)], [bad, url(incoming)]],
  ), { [existing]: url(existing), [incoming]: url(incoming) });
});
