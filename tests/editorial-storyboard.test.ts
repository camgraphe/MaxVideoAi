import assert from 'node:assert/strict';
import test from 'node:test';
import { existsSync } from 'node:fs';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { JSDOM } from 'jsdom';
import { ImageConfigContext } from 'next/dist/shared/lib/image-config-context.shared-runtime';
import { imageConfigDefault } from 'next/dist/shared/lib/image-config';
import { PublicEditorialArticleView } from '../frontend/components/editorial/PublicEditorialArticleView.tsx';
import { publicEditorialArticleSchema } from '../frontend/lib/editorial/public-article.ts';
import { storyboardLayout } from '../frontend/components/editorial/storyboard/StoryboardExamples.tsx';
import sources from '../frontend/components/editorial/storyboard/sources.json';
import { promptText, timingRows, videoTemplate } from '../frontend/components/editorial/storyboard/prompt-model.ts';
import { planShots, projectText } from '../frontend/components/editorial/storyboard/planner-model.ts';
import { makeEditorialDraft } from './fixtures/editorial-draft.ts';

function example(locale: 'en' | 'fr' | 'es') {
  const draft = makeEditorialDraft();
  const assets = Object.entries(sources.boards).map(([id, sha256]) => ({
    id, kind: 'generated-illustration', width: 1366, height: 1152, sha256,
    url: 'https://media.maxvideoai.com/editorial/published/' + sha256 + '.webp',
  }));
  const boards = assets.map(({ id }, index) => ({
    type: 'media', id: ['board-one', 'board-a', 'board-b'][index], presentation: 'single',
    assetId: id, alt: 'Panel grid ' + index, caption: 'Grid ' + index, heading: 'Example ' + index,
  }));
  const variant = draft.locales[locale];
  const block = (id: string, index = 0) => ({ ...variant.blocks[index], id });
  const panels = [
    block('first-watch'), ...boards, block('project'), block('starter', 4), block('continuation'),
    block('second-brief', 4), block('clock'), block('board-times', 2),
    { ...block('bridge', 4), template: '20 s 9:16\n\nKeep [the same actor] in frame.\n\nMatch [action].' },
    block('models'), block('render', 3), block('recovery'),
    { ...block('trim'), paragraphs: ['Inspect the cut.', 'Remove a shot.', 'Watch it again.'].map(text => ({text, sourceIds: []})) },
    block('maker'), block('try', 5),
  ];
  return publicEditorialArticleSchema.parse({
    schemaVersion: 1, canonicalSlug: 'storyboard-to-video-ai',
    publication: { articleId: 'b1f7b87f-4850-4181-a499-97f9cadc78b3', version: 1, digest: 'c'.repeat(64), publishedAt: draft.research.scannedAt },
    article: { ...variant, blocks: panels },
    assets, sources: draft.sources,
  });
}

for (const locale of ['en', 'fr', 'es'] as const) {
  test('Storyboard player · ' + locale + ' · original films, grids, inputs and prompts available in HTML', t => {
    // tsx uses classic JSX here. Next compiles the shared player with the automatic runtime.
    const previous = Object.getOwnPropertyDescriptor(globalThis, 'React');
    Object.defineProperty(globalThis, 'React', { configurable: true, writable: true, value: React });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, 'React', previous);
      else Reflect.deleteProperty(globalThis, 'React');
    });
    const article = example(locale);
    const html = renderToStaticMarkup(React.createElement(ImageConfigContext.Provider, {
      value: { ...imageConfigDefault, remotePatterns: [{ protocol: 'https', hostname: 'media.maxvideoai.com' }] },
    }, React.createElement(PublicEditorialArticleView, { article })));
    const dom = new JSDOM(html);
    try {
      const d = dom.window.document;
      const videos = Array.from(d.querySelectorAll('video')).filter(v => !v.closest('noscript'));
      assert.deepEqual(videos.map(v => v.src), [sources.one, sources.two]);
      assert.ok(videos.every(v => v.controls && v.hasAttribute('playsinline') && !v.autoplay && v.preload === 'none'));
      assert.equal(d.querySelectorAll('.sb-article').length, 1);
      assert.equal(d.querySelectorAll('.sb-grid img').length, 3);
      assert.equal(d.querySelectorAll('.sb-ingredients img').length, 3);
      assert.equal(d.querySelectorAll('.sb-angle-frame img').length, 3);
      assert.equal(d.querySelectorAll('#board-one .sb-cells button').length, 6);
      assert.equal(d.querySelectorAll('#board-a .sb-cells button').length, 12);
      assert.equal(d.querySelectorAll('.sb-angles button').length, 3);
      assert.deepEqual([...d.querySelectorAll('.sb-angles button')].map(b => b.getAttribute('data-lens')), ['2', '4', '6']);
      assert.equal(d.querySelectorAll('h1').length, 1);
      for (const id of ['first-watch', 'board-one', 'board-a', 'board-b', 'workshop', 'setup', 'bridge', 'short', 'models', 'maker', 'render', 'recovery', 'trim']) {
        assert.equal(d.querySelectorAll('#' + id).length, 1, id);
      }
      assert.equal(d.querySelectorAll('details[open]').length, 0);
      assert.equal(d.querySelectorAll('pre[data-prompt]').length, 3);
      assert.ok(d.querySelector('[data-prompt=bridge]')?.textContent?.includes('[action]'));
      assert.deepEqual(Array.from(d.querySelectorAll('.sb-files a.sb-btn')).map(a => a.getAttribute('href')), [sources.kit6, sources.kit12]);
      assert.deepEqual(Array.from(d.querySelectorAll('.sb-article noscript a')).map(a => a.getAttribute('href')), [sources.oneEdit, sources.twoEdit]);
      assert.equal(d.querySelectorAll('#short video').length, 0, 'extra player only mounts on demand');
      assert.equal(d.querySelectorAll('#short .sb-switch button').length, 4);
      assert.equal(d.querySelectorAll('#short .sb-cut-controls button').length, 2);
      const create = d.querySelector<HTMLAnchorElement>('#settings a[href^="/app?"]');
      assert.ok(create && create.relList.contains('noreferrer'));
      const destination = new URL(create.href, 'https://maxvideoai.com');
      assert.deepEqual(Object.fromEntries(destination.searchParams), { engine: 'happywan', mode: 'ref2v', lang: locale });
      assert.ok(existsSync('frontend/public/assets/editorial/storyboard/voice-' + locale + '.vtt'));
      for (const asset of d.querySelectorAll('.sb-angle-frame img, video[poster]')) {
        const path = asset.getAttribute('poster') || asset.getAttribute('src');
        assert.ok(path && existsSync('frontend/public' + path), String(path));
      }
      assert.doesNotMatch(html, /editorial\/drafts|generationPrompt|storageKey|file:\/\//);
    } finally { dom.window.close(); }
  });
}

test('A changed grid, missing sheet or unrelated guide keeps its native reader', () => {
  const guide = example('en');
  assert.equal(storyboardLayout({ ...guide, canonicalSlug: 'other-guide' }), undefined);
  assert.equal(storyboardLayout({ ...guide, assets: guide.assets.slice(0, 2) }), undefined);
  guide.assets[1].sha256 = 'a'.repeat(64);
  assert.equal(storyboardLayout(guide), undefined);
});


test('No blocks disappear into a specialized layout if an editor changes the structure', () => {
  const guide = example('en');
  assert.equal(typeof storyboardLayout(guide), 'function');
  const extra = structuredClone(guide);
  extra.article.blocks.push({ ...extra.article.blocks[0], id: 'editor-note' });
  assert.equal(storyboardLayout(extra), undefined);
  const updated = structuredClone(guide);
  updated.article.blocks[5] = { ...updated.article.blocks[0], id: 'starter' };
  assert.equal(storyboardLayout(updated), undefined);
});

test('Storyboard prompts carry edits across shots without overwriting timing ranges', () => {
  const original = '9:16 · 20 s\n\nKeep [2, 4, 6] with [the actor] and [glasses].\n\n[10–12 s] Match [the hand].';
  const one = videoTemplate(original, 1, '16:9', 'en');
  assert.ok(one.includes('16:9') && !one.includes('[10–12 s]') && !one.includes('[action]'));
  const two = promptText('bridge', videoTemplate(original, 2, '9:16', 'en'), { topic: 'Ali', detail: 'the door' });
  assert.ok(two.includes('[10–12 s] Match the door.') && two.includes('with Ali'));
  const three = videoTemplate(original, 3, '16:9', 'en');
  assert.ok(three.includes('30') && three.includes('16:9'));
  assert.deepEqual(timingRows(3, 'fr', [])[1].slice(1), ['Image 3', '1', '13']);
});

test('Milo starts each board at zero, the video prompt spans both, and exports retain revisions', () => {
  for (const locale of ['en', 'fr', 'es'] as const) {
    for (const ratio of ['9:16', '16:9'] as const) {
      for (const count of [1, 2] as const) {
        const project = {
          locale, ratio, count, subject: 'A controlled focus change', topic: 2, keep: 'brushed metal',
          values: { detail: 'the engraving', topic: 'Alex' },
        };
        const plan = planShots(project);
        assert.equal(plan.briefs.length, count);
        assert.ok(plan.briefs.every(brief => brief.includes('0 to 2 s.') && !brief.includes('10 to 12 s.')));
        assert.equal(plan.timed.includes('10 to 12 s. Image 2'), count === 2);
        assert.equal(plan.timed.includes('the engraving'), count === 2);
        assert.ok(plan.timed.includes('Alex') && plan.timed.includes(ratio));
        assert.ok(plan.timed.includes(ratio === '9:16' ? '3 columns and 2 rows' : '2 columns and 3 rows'));
        const download = projectText(project, '/app/tools/storyboard', plan, 'Use a slower focus pull.');
        assert.ok(download.includes('Use a slower focus pull.'));
        assert.ok(download.includes('https://maxvideoai.com/app/tools/storyboard'));
      }
    }
  }
});
