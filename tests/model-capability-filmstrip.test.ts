import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import test from 'node:test';
import { JSDOM } from 'jsdom';

import { ModelCinematicCapabilityDemo } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicCapabilityDemo';
import { ModelCinematicCapabilityExtension } from '../frontend/app/(localized)/[locale]/(marketing)/models/[slug]/_components/ModelCinematicCapabilityProof.client';

const requireFrontend = createRequire(path.resolve('frontend/package.json'));
const React = requireFrontend('react');
const { renderToStaticMarkup } = requireFrontend('react-dom/server');
(globalThis as typeof globalThis & { React: typeof React }).React = React;

const preview = (hex: string, extension: string) => `/api/preview-media/happywan/modes/${hex.repeat(64)}.${extension}`;
const frame = (hex: string) => ({ url: preview(hex, 'webp'), width: 240, height: 135 });
const source = { kind: 'video' as const, width: 854, height: 480, durationSeconds: 2, audio: true,
  src: preview('0', 'mp4'), poster: preview('1', 'webp'), originalSha256: 'a'.repeat(64) };
const result = { ...source, durationSeconds: 3, src: preview('f', 'mp4'), poster: preview('e', 'webp') };
const controls = { previewLabel: 'Show continuation', resetLabel: 'Back to source' };

function filmstrip(doc: Document, side: 'source' | 'added') {
  return [...doc.querySelectorAll(`.cinema-capability-filmstrip-${side} img`)].map(element => element.getAttribute('src'));
}

test('Extend shows the three ordered frames of each clip through the protected preview route', () => {
  const doc = new JSDOM(renderToStaticMarkup(React.createElement(ModelCinematicCapabilityDemo, {
    demo: {
      sources: [{ ...source, filmstrip: [frame('2'), frame('3'), frame('4')] }],
      result: { ...result, filmstrip: [frame('5'), frame('6'), frame('7')] },
      sourceLabels: ['Source'], resultLabel: 'Continuation', caption: 'The scene continues.',
      continuation: controls, prompt: 'Continue the source shot.',
    },
    mode: 'extend', locale: 'en', ui: { play: 'Play video' },
  }))).window.document;

  assert.deepEqual(filmstrip(doc, 'source'), [preview('2', 'webp'), preview('3', 'webp'), preview('4', 'webp')]);
  assert.deepEqual(filmstrip(doc, 'added'), [preview('5', 'webp'), preview('6', 'webp'), preview('7', 'webp')]);
  assert.equal(doc.querySelector('.cinema-capability-extension-preview video')?.getAttribute('src'), result.src);
  assert.equal(doc.querySelector('.cinema-capability-extension-preview img')?.getAttribute('src'), result.poster);
});

test('Existing continuation illustrations keep three poster tiles when clip frames are absent', () => {
  const doc = new JSDOM(renderToStaticMarkup(React.createElement(ModelCinematicCapabilityExtension, {
    source: { ...frame('b'), unoptimized: true }, result: { ...frame('c'), unoptimized: true },
    labels: ['Source', 'Continuation'], ...controls,
  }))).window.document;

  assert.deepEqual(filmstrip(doc, 'source'), Array(3).fill(preview('b', 'webp')));
  assert.deepEqual(filmstrip(doc, 'added'), Array(3).fill(preview('c', 'webp')));
});
