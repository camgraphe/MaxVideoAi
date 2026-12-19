import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { JSDOM } from 'jsdom';

import { ModelCinematicPrompting } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicPrompting';
import { parseModelCinematicContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-content';
import { buildCinematicPresentation } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-data';
import { getCinematicVideoMedia } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-media';
import { parseModelExamplesContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-examples-content';
import { parseModelPromptingContent } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-prompting-content';
import { buildModelPromptingViewModel } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-prompting-view-model';

const requireFrontend = createRequire(path.resolve('frontend/package.json'));
const React = requireFrontend('react');
const { renderToStaticMarkup } = requireFrontend('react-dom/server');
const { NextIntlClientProvider } = requireFrontend('next-intl');
(globalThis as typeof globalThis & { React: typeof React }).React = React;

const model = 'seedance-2-5';
const locale = 'fr';
const clip = { id: 'cinema-clip', label: 'Image vers vidéo', title: 'Une nuit à la gare',
  description: 'Une image de départ fixe le cadrage avant le mouvement.', copy: 'Hold the opening frame, then track the departing train.',
  language: 'en', matchPublicExample: true };
const revision = { id: 'cinema-revision', label: 'Modifier', title: 'La lumière du quai',
  description: 'Modifiez la lumière dans un clip source en gardant la caméra immobile.', copy: 'Dim the overhead lights and keep the original camera still.',
  language: 'en', matchPublicExample: false };
const notes = [{ tabId: clip.id, body: 'Gardez la ligne du quai dans le cadre.' }];

function render(showPromptLibrary?: boolean, tabs = [clip, revision]) {
  const copy = JSON.parse(readFileSync(`content/models/${locale}/${model}.json`, 'utf8'));
  const prompting = parseModelPromptingContent({ ...copy.prompting,
    section: { ...copy.prompting.section, ...(showPromptLibrary === undefined ? {} : { showPromptLibrary }) },
    tabs, tabNotes: tabs.length ? notes : [],
  }, model, locale);
  const viewModel = buildModelPromptingViewModel({ content: prompting, locale, engineId: model, modelSlug: model,
    appGenerationEnabled: true, imageAnchorId: 'prompting', isVideoEngine: true, isImageEngine: false,
    supportsNativeAudio: true, demoPromptSource: 'content', defaultDemoPromptSource: 'content',
    demoMedia: null, defaultDemoPresentation: { audioBadgeLabel: 'Son', altContext: 'Une scène de cinéma' },
    referenceWorkflows: [], galleryVideos: [{ id: 'sample', promptFull: clip.copy, videoUrl: 'https://media.example.test/clip.mp4',
      href: '/video/sample', recreateHref: '/app?from=sample' }],
  });
  const cinematic = parseModelCinematicContent(copy.cinematic, model);
  const examples = parseModelExamplesContent(copy.examples, model, locale);
  const presentation = buildCinematicPresentation(cinematic, examples, [], locale, getCinematicVideoMedia(model))!;
  const markup = renderToStaticMarkup(React.createElement(NextIntlClientProvider, { locale, messages: {}, timeZone: 'UTC' },
    React.createElement(ModelCinematicPrompting, { viewModel, presentation })));
  return new JSDOM(markup).window.document;
}

test('an opted-in cinematic model displays the mode and description of each prompt before opening it', () => {
  const doc = render(true);
  const libraries = doc.querySelectorAll('#prompting .cinema-prompt-recipes');
  assert.equal(libraries.length, 1);
  assert.equal(libraries[0].closest('details'), null);
  const entries = [...libraries[0].querySelectorAll('article')];
  assert.equal(entries.length, 2);
  for (const [index, fixture] of [clip, revision].entries()) {
    const entry = entries[index];
    assert.equal(entry.querySelector('.cinema-prompt-recipe-mode')?.textContent, fixture.label);
    assert.equal(entry.querySelector('button[aria-haspopup="dialog"]')?.textContent, fixture.title);
    assert.equal(entry.querySelector('.cinema-prompt-recipe-description')?.textContent, fixture.description);
    assert.equal(entry.querySelector('dialog .cinema-prompt-text')?.textContent, fixture.copy);
    assert.equal(entry.querySelector('dialog .cinema-prompt-text')?.getAttribute('lang'), 'en');
    assert.ok(entry.querySelector('dialog [data-analytics-cta-name=copy_prompt]'));
  }
  assert.equal(entries[0].querySelector('.cinema-video-prompt-note')?.textContent, `${clip.description} ${notes[0].body}`);
  assert.ok(entries[0].querySelector('dialog a[href="/app?from=sample&lang=fr"]'));
  assert.ok(entries[0].querySelector('a[href="/video/sample"]'));
  assert.equal(entries[1].querySelector('dialog a[href^="/app"]'), null);
});

test('an optional technique label changes only the trigger and retains the original dialog and prompt', () => {
  const technique = { ...clip, triggerLabel: 'Diriger un travelling' };
  const doc = render(true, [technique, revision]);
  const entries = doc.querySelectorAll('.cinema-prompt-recipes article');
  const trigger = 'button[aria-haspopup="dialog"]';
  assert.equal(entries[0].querySelector(trigger)?.textContent, technique.triggerLabel);
  assert.equal(entries[0].querySelector(trigger)?.getAttribute('aria-label'), technique.triggerLabel);
  assert.ok(entries[1].querySelector(trigger)?.getAttribute('aria-label')?.includes(revision.title));
  assert.equal(entries[0].querySelector('dialog h2')?.textContent, clip.title);
  assert.equal(entries[0].querySelector('dialog .cinema-prompt-text')?.textContent, clip.copy);
  assert.equal(entries[1].querySelector(trigger)?.textContent, revision.title);
  const blank = { ...technique, triggerLabel: '  ' };
  assert.throws(() => render(true, [blank, revision]), /non-empty string/);
});

test('a cinematic model without the opt-in still groups prompt modals inside the notes disclosure', () => {
  const doc = render();
  const library = doc.querySelector('#prompting .cinema-prompt-recipes');
  assert.ok(library?.closest('details:not([open])'));
  assert.equal(library.querySelector('.cinema-prompt-recipe-description'), null);
  assert.equal(library.querySelector('dialog .cinema-video-prompt-note')?.textContent, `${clip.description} ${notes[0].body}`);
});

test('an opted-in cinematic model with no prompts omits the library', () => {
  assert.equal(render(true, []).querySelector('#prompting .cinema-prompt-recipes'), null);
});
