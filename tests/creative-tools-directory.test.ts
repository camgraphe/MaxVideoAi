import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { getReleasedCreatorToolIds, CREATOR_TOOL_AVAILABILITY } from '../frontend/src/lib/toolbox/creator-availability';
import { TOOLBOX } from '../frontend/src/lib/toolbox/catalogue';
import { localizePathFromEnglish } from '../frontend/lib/i18n/paths';
import { toolDirectory, toolSections } from '../frontend/src/components/tools/tool-directory';
import { createRequire } from 'node:module';
import { restorationGuide } from '../frontend/src/components/tools/video-restoration/restoration-guide';
import { storyboardExample } from '../frontend/lib/storyboard-example';

import { mountToolFixture } from './helpers/tool-selection-fixture';

async function components() {
  const require = createRequire(import.meta.url);
  const css = require.extensions['.css'];
  require.extensions['.css'] = module => { module.exports = {}; };
  try {
    const { ToolGuideGrid } = await import('../frontend/src/components/tools/landing/ToolGuideGrid');
    const { generateMetadata } = await import('../frontend/app/(localized)/[locale]/(marketing)/tools/storyboard/page');
    const { generateMetadata: generateRestorationMetadata } = await import('../frontend/app/(localized)/[locale]/(marketing)/tools/video-restoration/page');
    return { ToolGuideGrid, generateMetadata, generateRestorationMetadata };
  } finally {
    if (css) require.extensions['.css'] = css; else delete require.extensions['.css'];
  }
}

const locales = ['en', 'fr', 'es'] as const;
test('the public and workspace catalogues share all enabled capabilities, distinct modes and real covers', async () => {
  const { ToolGuideGrid } = await components();
  for (const locale of locales) {
    const rows = toolDirectory(locale);
    assert.deepEqual(new Set(rows.map(item => item.id)), new Set([...TOOLBOX.map(t => t.id), ...getReleasedCreatorToolIds(), 'recast']));
    assert.equal(new Set(rows.map(item => item.href)).size, rows.length);
    assert.equal(rows.filter(item => item.id === 'upscale').length, 2);
    assert.equal(rows.filter(item => item.id === 'video-focus-fix').length, 1);
    for (const row of rows) {
      assert.ok(row.title && row.body && !/HappyWan|Wan 3|Nano Banana|GPT Image/.test(row.title + row.body));
      assert.ok(existsSync(join('frontend/public', row.art)), row.art);
    }
    const html = toolSections.map(section => renderToStaticMarkup(React.createElement(ToolGuideGrid, { section, locale }))).join('');
    const doc = JSDOM.fragment(html);
    assert.equal(doc.querySelectorAll('li[data-tool]').length, rows.length);
    assert.equal(doc.querySelector('[data-tool="recast"] a')?.getAttribute('href'), localizePathFromEnglish(locale, '/tools/recast'));
    assert.equal(doc.querySelector('[data-tool="storyboard"] a')?.getAttribute('href'), localizePathFromEnglish(locale, '/tools/storyboard'));
    assert.equal(doc.querySelector('[data-tool="storyboard"] img')?.getAttribute('loading'), 'lazy');
    assert.equal(doc.querySelectorAll('[data-analytics-tool-surface="public"]').length, rows.length);
    assert.equal(doc.querySelector('video,audio'), null);
  }
  assert.equal(toolDirectory('fr', 'image').find(t => t.id === 'video-focus-fix')?.href, '/app/tools/video-focus-fix?kind=image');
  assert.equal(toolDirectory('fr', 'video').find(t => t.id === 'video-focus-fix')?.href, '/app/tools/video-focus-fix');
  assert.deepEqual(toolDirectory('en', 'audio').map(t => t.key), ['recast', 'lip-sync', 'subtitles']);
  const gate = CREATOR_TOOL_AVAILABILITY['motion-transfer'];
  const released = gate.publicReleased;
  try {
    gate.publicReleased = false;
    assert.equal(toolDirectory('en').some(item => item.id === 'motion-transfer'), false);
  } finally { gate.publicReleased = released; }
});

test('the catalogue search supports accents, intent and filters and returns to a usable empty state', async () => {
  assert.ok(toolDirectory('fr-FR', 'all', 'eclairage').some(t => t.id === 'product-video-editor'));
  assert.ok(toolDirectory('fr', 'all', 'gestes').some(t => t.id === 'motion-transfer'));
  assert.ok(toolDirectory('es', 'all', 'guion').some(t => t.id === 'storyboard'));
  assert.deepEqual(toolDirectory('fr', 'all', 'lip-sync').map(t => t.id), ['lip-sync']);
  const f = await mountToolFixture(`import {ToolboxCatalogue} from './src/components/tools/ToolboxCatalogue';function App(){return <ToolboxCatalogue locale="fr" onSelect={(...args)=>window.picked=args}/>}`, {
    'next/image': `import React from 'react';export default ({fill,fetchPriority,...p}) => React.createElement('img',p)`,
    'next/link': `import React from 'react'; export default ({prefetch,...p}) => React.createElement('a',p)`,
    './tools-catalogue.module.css': 'export default {}',
  });
  try {
    const doc = f.w.document, input = doc.querySelector('input[type="search"]');
    const type = (value: string) => f.act(() => {
      Object.getOwnPropertyDescriptor(f.w.HTMLInputElement.prototype, 'value')!.set!.call(input, value);
      input.dispatchEvent(new f.w.Event('input', { bubbles: true }));
    });
    await type('flou');
    assert.ok(doc.querySelector('[data-tool="fix-blur"]'));
    await type('zzzz-test');
    assert.equal(doc.querySelectorAll('li').length, 0);
    const button = (text: string) => [...doc.querySelectorAll('button')].find((item: any) => item.textContent === text);
    await f.act(() => button('Voir tous les outils').click());
    assert.equal(input.value, '');
    assert.equal(doc.activeElement, input);
    await f.act(() => button('Image').click());
    assert.ok(!doc.querySelector('[data-tool="upscale-video"]'));
    await f.act(() => doc.querySelector('[data-tool="video-focus-fix"] button').click());
    assert.deepEqual([...f.w.picked], ['video-focus-fix', 'image']);
  } finally { await f.close(); }
});

test('the three public Storyboard Maker paths describe the same editable illustrated six-shot sequence', async () => {
  const { generateMetadata } = await components();
  for (const locale of locales) {
    const path = localizePathFromEnglish(locale, '/tools/storyboard');
    const metadata = await generateMetadata({ params: Promise.resolve({ locale }) });
    assert.equal(metadata.alternates?.canonical, 'https://maxvideoai.com' + path);
    for (const lang of locales) assert.equal(metadata.alternates?.languages?.[lang],
      'https://maxvideoai.com' + localizePathFromEnglish(lang, '/tools/storyboard'));
    assert.match(JSON.stringify(metadata.title), /storyboard/i);
    assert.ok(metadata.description?.includes('8'));
    for (const count of [4, 6, 8]) {
      const scene = storyboardExample(locale, count);
      assert.equal(scene.shots.length, count);
      assert.ok(scene.directions.every(direction => direction.length <= 150));
      for (const shot of scene.shots) assert.ok(existsSync(join('frontend/public', shot.src)));
    }
  }
});

test('choosing a shot swaps the cover for exactly the physical thumbnail cell, including the two-shot edit', async () => {
  const f = await mountToolFixture(`import {StoryboardSequence} from './src/components/tools/storyboard/landing/StoryboardSequence.client';
    import {storyboardGuide} from './src/components/tools/storyboard/landing/storyboard-guide';
    import {walkthrough} from './src/components/tools/storyboard/landing/storyboard-walkthrough';
    import {storyboardExample} from './lib/storyboard-example';
    function App() {
      const c = storyboardGuide('en');
      return <StoryboardSequence scene={storyboardExample('en')} locale="en" labels={{...c, ...c.player, ...walkthrough('en')}}/>;
    }`, {
    'next/image': `import React from 'react';export default ({fill,priority,...p}) => React.createElement('img',p)`,
    'next/link': `import React from 'react'; export default ({prefetch,...p}) => React.createElement('a',p)`,
    './storyboard-guide.module.css': 'export default {}',
    './storyboard-track.module.css': 'export default {}',
    './storyboard-viewer.module.css': 'export default {}',
  });
  try {
    const doc = f.w.document;
    assert.ok(doc.querySelector('img[src$="tide-01.webp"]'));
    assert.equal(doc.querySelector('[data-storyboard-preview]'), null);
    for (const edited of [false, true]) {
      if (edited) await f.act(() => doc.querySelector('[data-try-retouch]').click());
      for (let n = 1; n <= 6; n++) {
        const panel = doc.querySelectorAll('[data-storyboard-shots] button')[n - 1];
        await f.act(() => panel.click());
        const image = doc.querySelector(`[data-storyboard-preview="${n}"] img`);
        const thumb = panel.querySelector('img');
        assert.equal(image.getAttribute('src'), doc.querySelector('a[download]').getAttribute('href'));
        assert.equal(image.src.includes('-rescue.webp'), edited);
        for (const key of ['src', 'style', 'width', 'height']) assert.equal(image.getAttribute(key), thumb.getAttribute(key));
        assert.equal(image.getAttribute('loading'), 'eager');
        assert.equal(panel.getAttribute('aria-pressed'), 'true');
        assert.equal(doc.querySelector('img[src$="tide-01.webp"]'), null);
      }
    }
  } finally { await f.close(); }
});

test('four finishing workflows point to localized diagnoses and executable settings for the selected issue', async () => {
  const { ToolGuideGrid, generateRestorationMetadata } = await components();
  for (const locale of locales) {
    const path = localizePathFromEnglish(locale, '/tools/video-restoration');
    const metadata = await generateRestorationMetadata({ params: Promise.resolve({ locale }) });
    assert.equal(metadata.alternates?.canonical, 'https://maxvideoai.com' + path);
    for (const lang of locales) assert.equal(metadata.alternates?.languages?.[lang],
      'https://maxvideoai.com' + localizePathFromEnglish(lang, '/tools/video-restoration'));
    assert.match(metadata.description ?? '', /60/);
    const guide = restorationGuide(locale);
    const doc = JSDOM.fragment(renderToStaticMarkup(React.createElement(ToolGuideGrid, { section: 'finishing', locale })));
    assert.deepEqual(guide.actions.map(a => a.id), ['restore-video', 'denoise', 'fix-blur', 'smooth-motion']);
    for (const action of guide.actions) {
      assert.equal(doc.querySelector(`[data-tool="${action.id}"] a`)?.getAttribute('href'), path + '#' + action.id);
      assert.equal(action.href, `/app/tools/${action.id}?lang=${locale}`);
      assert.ok(existsSync(join('frontend/public', action.src)));
      assert.ok(action.options && action.alt && action.advice && action.diagnosis);
    }
    assert.ok(guide.actions.at(-1)?.options.includes('120'));
    assert.ok(guide.actions[0].options.includes('4K'));
  }
});

test('the restoration selector observes deep links, keyboard selection and the selected tool CTA', async () => {
  const f = await mountToolFixture(`import {RestorationChoice} from './src/components/tools/video-restoration/RestorationChoice.client';
    import {restorationGuide} from './src/components/tools/video-restoration/restoration-guide';
    window.history.replaceState(null, '', '#denoise');
    function App(){return <RestorationChoice {...restorationGuide('fr')} />;}`, {
    'next/image': `import React from 'react';export default ({fill,fetchPriority,...p}) => React.createElement('img',p)`,
    'next/link': `import React from 'react'; export default ({prefetch,...p}) => React.createElement('a',p)`,
    './restoration.module.css': 'export default {}',
  });
  try {
    const doc = f.w.document, active = () => doc.querySelector('button[aria-pressed=true]');
    const link = () => doc.querySelector('#repair-preview a')?.getAttribute('href');
    assert.equal(link(), '/app/tools/denoise?lang=fr');
    assert.equal(doc.querySelectorAll('button[aria-pressed=true]').length, 1);
    assert.equal(doc.querySelectorAll('img').length, 1);
    await f.act(() => active().dispatchEvent(new f.w.KeyboardEvent('keydown', { bubbles: true, key: 'ArrowDown' })));
    assert.equal(link(), '/app/tools/fix-blur?lang=fr');
    assert.equal(f.w.location.hash, '#fix-blur');
    assert.equal(doc.activeElement, active());
    await f.act(() => doc.querySelectorAll('button')[3].click());
    assert.equal(link(), '/app/tools/smooth-motion?lang=fr');
    await f.act(() => {
      f.w.history.replaceState(null, '', '#invalid');
      f.w.dispatchEvent(new f.w.Event('hashchange'));
    });
    assert.equal(link(), '/app/tools/restore-video?lang=fr');
  } finally { await f.close(); }
});
