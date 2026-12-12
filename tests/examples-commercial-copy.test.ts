import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { buildWatchAnchorText } from '../frontend/components/examples/examples-gallery-helpers';
import { buildExamplesJsonLd } from '../frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-page-jsonld';
import { getExampleModelLanding } from '../frontend/lib/examples/modelLanding';
import { getHubExamplesFaq } from '../frontend/lib/examples/modelLandingFaq';
import {
  getExamplesGalleryUiCopy,
  getExamplesLongDescription,
  getExamplesMainVideoCopy,
} from '../frontend/app/(localized)/[locale]/(marketing)/examples/_lib/examples-page-copy';

const root = process.cwd();
const cardSource = readFileSync(join(root, 'frontend/components/examples/ExampleGalleryCard.tsx'), 'utf8');
const pageSource = readFileSync(
  join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/page.tsx'),
  'utf8'
);
const modelPageSource = readFileSync(
  join(root, 'frontend/app/(localized)/[locale]/(marketing)/examples/[model]/page.tsx'),
  'utf8'
);
const modelLandingSources = [
  'frontend/lib/examples/modelLanding.ts',
  'frontend/lib/examples/modelLandingData.en.ts',
  'frontend/lib/examples/modelLandingData.fr.ts',
  'frontend/lib/examples/modelLandingData.es.ts',
].map((path) => readFileSync(join(root, path), 'utf8')).join('\n');

const sample = {
  id: 'job_1',
  href: '/video/job_1',
  modelHref: '/models/kling-3-pro',
  recreateHref: '/app?from=job_1',
  engineLabel: 'Kling 3 Pro',
  engineIconId: 'kling',
  prompt: 'A train arriving at night',
  promptFull: 'A train arriving at night',
  durationSec: 8,
  aspectRatio: '16:9',
  hasAudio: true,
  rawPosterUrl: null,
  heroPosterUrl: null,
  previewVideoUrl: null,
  videoUrl: null,
  priceLabel: null,
} as Parameters<typeof buildWatchAnchorText>[1];

test('gallery affordance and accessible watch names describe settings and price', () => {
  assert.equal(getExamplesGalleryUiCopy('en').detailsCta, 'View prompt, settings & price');
  assert.equal(getExamplesGalleryUiCopy('fr').detailsCta, 'Voir prompt, réglages et prix');
  assert.equal(getExamplesGalleryUiCopy('es').detailsCta, 'Ver prompt, ajustes y precio');

  assert.match(buildWatchAnchorText('en', sample), /View prompt, settings and price for/);
  assert.match(buildWatchAnchorText('fr', sample), /Voir le prompt, les réglages et le prix de/);
  assert.match(buildWatchAnchorText('es', sample), /Ver el prompt, los ajustes y el precio de/);
  for (const locale of ['en', 'fr', 'es']) {
    assert.match(buildWatchAnchorText(locale, { ...sample, sourcePromptExcerpt: 'The original public scene direction', prompt: 'Localized model caption' }), /The original public scene direction/);
  }

  assert.match(cardSource, /aria-label=\{watchAnchorText\}/);
  assert.match(cardSource, /detailsCtaLabel/);
  assert.match(
    cardSource,
    /<video[^>]*aria-hidden="true"[^>]*>/,
    'the control-less inline preview should be decorative beside the named watch link'
  );
  assert.doesNotMatch(cardSource, /aria-label=\{altText\}/);
  assert.doesNotMatch(cardSource, /recreateHref|recreateLabel|showRecreateLink/);
});

test('localized Examples copy sends visitors to the detail page for current model prices', () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    const description = getExamplesLongDescription(locale);
    const mainVideo = getExamplesMainVideoCopy(locale);
    const faq = getHubExamplesFaq(locale);
    assert.match(description, /current model price|tarif actuel du modèle|precio actual del modelo/i);
    assert.match(mainVideo.openExample, /settings|réglages|ajustes/i);
    assert.match(faq.items[2]?.answer ?? '', /open|ouvrez|abre/i);
  }
});

test('Examples source does not promise a price for every clip when quotes may be unavailable', () => {
  const falseClaim =
    /(?:visible\s+)?per[-\s]+clip\s+(?:price|prices|pricing)|(?:price|prices|pricing)\s+(?:shown\s+)?per[-\s]+clip|prix\s+par\s+clip|precios?\s+por\s+clip/i;
  for (const unsupportedClaim of [
    'visible per-clip pricing',
    'per-clip pricing',
    'per-clip price',
    'pricing shown per clip',
    'precios por clip',
  ]) {
    assert.match(unsupportedClaim, falseClaim);
  }
  assert.doesNotMatch(pageSource, falseClaim);
  assert.doesNotMatch(modelPageSource, falseClaim);
  assert.doesNotMatch(modelLandingSources, falseClaim);

  for (const locale of ['en', 'fr', 'es'] as const) {
    const messages = JSON.parse(readFileSync(join(root, `frontend/messages/${locale}.json`), 'utf8')) as {
      examples: { hero: { body: string } };
      gallery: { meta: { description: string; description_engine: string } };
    };
    assert.doesNotMatch(messages.examples.hero.body, falseClaim);
    assert.doesNotMatch(messages.gallery.meta.description, falseClaim);
    assert.doesNotMatch(messages.gallery.meta.description_engine, falseClaim);
  }
});

test('localized family guidance describes current estimates instead of stored render costs', () => {
  assert.doesNotMatch(modelLandingSources, /recorded (?:render )?costs?|coûts? enregistrés?|cost(?:e|o)s? registrados?|conserve le coût de l.exemple|conserva el costo del ejemplo/i);
  assert.match(modelLandingSources, /current price estimate/i);
  assert.match(modelLandingSources, /tarif actuel estimé/i);
  assert.match(modelLandingSources, /precio actual estimado/i);
});

test('gallery FAQ and FAQPage explain current estimates even when no price is available', () => {
  const cases = [
    ['en', '/examples', /when available/i, /current estimate/i],
    ['fr', '/fr/galerie', /lorsqu’il est disponible/i, /au tarif actuel/i],
    ['es', '/es/galeria', /si aparece un precio/i, /estimación actual/i],
  ] as const;
  for (const [locale, galleryBasePath, conditional, estimate] of cases) {
    const faqBlock = getHubExamplesFaq(locale);
    const answer = faqBlock.items[2].answer;
    assert.match(answer, conditional);
    assert.match(answer, estimate);
    assert.doesNotMatch(answer, /recorded render cost|coût enregistré|costo registrado/i);
    const { faqJsonLd } = buildExamplesJsonLd({
      canonicalUrl: 'https://maxvideoai.com' + galleryBasePath,
      faqBlock,
      galleryBasePath,
      galleryVideos: [],
      locale,
      localePrefix: locale === 'en' ? '' : '/' + locale,
    });
    assert.deepEqual(faqJsonLd?.mainEntity.map(item => item.acceptedAnswer.text), faqBlock.items.map(item => item.answer));
  }
  for (const family of ['kling', 'hailuo', 'happy-horse'] as const) {
    const notes = getExampleModelLanding('en', family)!.sections[2].body;
    assert.match(notes, /current price estimate/i);
    assert.doesNotMatch(notes, /records the example cost|records what that example cost/i);
  }
});
