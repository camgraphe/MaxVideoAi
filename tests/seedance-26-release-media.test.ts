import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { JSDOM } from 'jsdom';
import { getRuntimeModelById } from '../frontend/config/model-runtime';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import { approved, marketingUrl } from '../frontend/server/seedance-26/reviewed-films';
import type { ExampleGalleryVideo } from '../frontend/components/examples/examples-gallery-types';
import watch from '../frontend/config/seedance-26-public-watch-identities.json';
import catalog from '../frontend/config/public-video-sources.json';
import { resolvePublicVideoRendition } from '../frontend/lib/public-video-renditions';
import { ModelCinematicHero } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicHero';
import { buildModelDecisionData } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-decision-data';
import { parseModelCinematicContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-content';
import { parseModelExamplesContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-content';
import { buildCinematicPresentation } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-data';

const frontend = createRequire(new URL('../frontend/package.json', import.meta.url));
const React = frontend('react');
const { renderToStaticMarkup } = frontend('react-dom/server');
const { NextIntlClientProvider } = frontend('next-intl');
const { ImageConfigContext } = frontend('next/dist/shared/lib/image-config-context.shared-runtime');
const { imageConfigDefault } = frontend('next/dist/shared/lib/image-config');
const imageConfig = { ...imageConfigDefault, ...frontend('./next.config.js').images };
(globalThis as typeof globalThis & { React: typeof React }).React = React;

const slug = 'seedance-2-6';
const published = getRuntimeModelById(slug)?.publication.model.published;
const films = approved.filter(film => film.engineId === slug);
const gallery = films.map(film => ({
  id: film.jobId, href: '/video/' + film.jobId, engineIconId: slug, generationMode: film.mode,
  aspectRatio: film.aspectRatio, hasAudio: film.audio, durationSec: film.durationSec, promptFull: film.prompt,
  rawPosterUrl: marketingUrl(film.copyId, film.poster),
  videoUrl: marketingUrl(film.copyId, { sha256: film.sha256, ext: 'mp4' }),
} as ExampleGalleryVideo));

test('the eleven Seedance launch films use both display profiles without changing originals', () => {
  const sources = catalog.sources.filter(row => row.assetId.startsWith(slug + '-') && !row.assetId.startsWith(slug + '-flash-'));
  assert.equal(sources.length, 11);
  assert.equal(watch.length, sources.length);
  assert.ok(!sources.some(row => row.assetId.includes('les-temoins')));
  for (const { assetId, url } of sources) {
    const urls = new Set([url]);
    for (const profile of ['desktop', 'mobile'] as const) {
      const result = resolvePublicVideoRendition(url, profile);
      assert.equal(result.profile, profile);
      assert.equal(result.originalSrc, url);
      assert.equal(result.assetId, assetId);
      urls.add(result.src);
    }
    assert.equal(urls.size, 3);
  }
  assert.equal(films.length, 8);
  for (const card of gallery) {
    assert.ok(sources.some(source => source.url === card.videoUrl));
    assert.ok(watch.some(item => item.id === card.id));
  }
});

for (const locale of ['en', 'fr', 'es'] as const) {
  test('Seedance 2.6 · ' + locale + ' exposes eight distinct proofs and links the hero to its canonical watch page', { skip: !published }, () => {
    const raw = JSON.parse(readFileSync('content/models/' + locale + '/' + slug + '.json', 'utf8'));
    const content = parseModelCinematicContent(raw.cinematic, slug)!;
    const examples = parseModelExamplesContent(raw.examples, slug, locale);
    const presentation = buildCinematicPresentation(content, examples, [], locale, undefined, gallery)!;
    assert.equal(presentation.inlineFilmIds?.length, 8);
    assert.deepEqual(new Set(presentation.inlineFilmIds), new Set(gallery.map(card => card.id)));
    assert.equal(presentation.hero?.watchHref, '/video/seedance-2-6-every-floor');
    assert.equal(presentation.promptFilm?.watchHref, '/video/seedance-2-6-the-drowned-heir');
    assert.equal(presentation.promptFilm?.chapters?.length, 4);
    assert.equal(presentation.capabilities?.items.length, 6);
    for (const item of presentation.capabilities!.items) {
      const proof = item.demonstration!;
      const film = films.find(row => row.sha256 === proof.result.originalSha256)!;
      assert.equal(film.slot, item.id);
      assert.equal(proof.prompt, film.prompt);
      assert.ok(item.actions[0].href.endsWith('&from=' + film.jobId));
    }
    const decision = buildModelDecisionData({ engine: getFalEngineById(slug)!, locale, decisionContent: raw.decision })!;
    const markup = renderToStaticMarkup(React.createElement(ImageConfigContext.Provider, { value: imageConfig },
      React.createElement(NextIntlClientProvider, { locale, messages: {}, timeZone: 'UTC' },
        React.createElement(ModelCinematicHero, { presentation, decision }))));
    const document = new JSDOM(markup).window.document;
    assert.equal(document.querySelector('.cinema-actions a[target="_blank"]')?.getAttribute('href'), presentation.hero!.watchHref);
  });
}
