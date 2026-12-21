import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import test from 'node:test';
import React, { act } from 'react';
import { NextIntlClientProvider } from 'next-intl';
import { JSDOM } from 'jsdom';
import { getHubCopy } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_lib/ai-video-engines-copy';
import { loadHubEngineScoreData } from '../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_lib/ai-video-engines-scores';

const root = process.cwd();
const familySelectPath = join(
  root,
  'frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_components/CompareEngineFamilySelect.client.tsx'
);
const detailSelectorPath = join(
  root,
  'frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/[slug]/CompareEngineSelector.client.tsx'
);
const hubWidgetPath = join(
  root,
  'frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/CompareNowWidget.client.tsx'
);

const familySelectSource = readFileSync(familySelectPath, 'utf8');
const detailSelectorSource = readFileSync(detailSelectorPath, 'utf8');
const hubWidgetSource = readFileSync(hubWidgetPath, 'utf8');

test('compare engine selectors use the family/model selector instead of a flat select menu', () => {
  assert.ok(existsSync(familySelectPath), 'family selector should live in compare route components');
  assert.match(familySelectSource, /export function CompareEngineFamilySelect/);
  assert.match(familySelectSource, /sm:grid-cols-\[170px_minmax\(0,1fr\)\]/);
  assert.match(familySelectSource, /function getDropdownPosition/);
  assert.match(familySelectSource, /className="fixed z-50/);
  assert.match(familySelectSource, /maxHeight: dropdownPosition\.maxHeight/);
  assert.match(familySelectSource, /overflow-x-hidden overflow-y-auto/);
  assert.doesNotMatch(familySelectSource, /left-1\/2 top-full/);
  assert.match(familySelectSource, /grid min-h-\[250px\] min-w-0/);
  assert.match(familySelectSource, /overflow-x-auto overscroll-x-contain/);
  assert.match(familySelectSource, /max-h-\[min\(36vh,300px\)\]/);
  assert.match(familySelectSource, /formatEngineSelectScore\(engineScores\?\.\[option\.value\]\)/);
  assert.match(familySelectSource, /estimatedLabel \?\? 'Score'/);
  assert.match(familySelectSource, /engineScoreReviews\?\.\[option\.value\]/);
  assert.doesNotMatch(familySelectSource, /formatEngineSelectScorePercent\(engineScores/);
  assert.match(familySelectSource, /getEngineSelectFamilyRank/);
  assert.match(familySelectSource, /EngineIcon/);

  assert.match(detailSelectorSource, /CompareEngineFamilySelect/);
  assert.doesNotMatch(detailSelectorSource, /<SelectMenu\b/);

  assert.match(hubWidgetSource, /CompareEngineFamilySelect/);
  assert.doesNotMatch(hubWidgetSource, /<SelectMenu\b/);
});

test('the hub labels the launch scores in the selector and preserves the historical score order', async () => {
  const { launchScores, scores } = await loadHubEngineScoreData('fr');
  assert.deepEqual(launchScores['happywan'], { value: '9,3', label: 'Note éditoriale de lancement' });
  assert.deepEqual(launchScores['happywan-prime'], { value: '9,3', label: 'Note éditoriale de lancement' });
  assert.equal(scores.has('happywan'), false);
  assert.equal(scores.has('happywan-prime'), false);
  assert.equal(scores.get('kling-v4'), 9.2);

  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/fr/comparatif', pretendToBeVisual: true });
  const globals = { window: dom.window, self: dom.window, document: dom.window.document, navigator: dom.window.navigator, React, IS_REACT_ACT_ENVIRONMENT: true };
  const previous = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const doc = dom.window.document;
  const { createRoot } = createRequire(join(root, 'frontend/package.json'))('react-dom/client') as typeof import('react-dom/client');
  const container = createRoot(doc.getElementById('root')!);
  try {
    const { CompareNowWidget } = await import('../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/CompareNowWidget.client');
    const options = [{ value: 'happywan', label: 'HappyWan' }, { value: 'happywan-prime', label: 'HappyWan Prime' }];
    await act(async () => container.render(React.createElement(NextIntlClientProvider, { locale: 'fr', messages: {}, children: React.createElement(CompareNowWidget, {
      options, defaultLeft: 'happywan', defaultRight: 'happywan-prime', launchScores,
      engineMetaBySlug: { 'happywan': { overall: 8, strengths: null }, 'happywan-prime': { overall: 9, strengths: null } },
      labels: getHubCopy('fr').hero.compareNow,
    }) })));
    assert.equal(doc.querySelector('.compare-pair-action')?.getAttribute('href'), '/fr/comparatif/happywan-vs-happywan-prime');
    const sides = [...doc.querySelectorAll('.compare-pair-side')];
    assert.deepEqual(sides.map(side => side.querySelector('.compare-pair-score')?.textContent), ['9,3/10', '9,3/10']);
    assert.ok(sides.every(side => side.textContent?.includes('Note éditoriale de lancement')));
    await act(async () => sides[0].querySelector('button')!.click());
    const rows = [...doc.querySelectorAll('[role="option"]')];
    assert.equal(rows.length, 2);
    assert.match(rows[0].textContent ?? '', /HappyWan Prime.*9,3\/10.*Note éditoriale de lancement/);
    assert.match(rows[1].textContent ?? '', /HappyWan.*9,3\/10.*Note éditoriale de lancement/);

    await act(async () => container.render(React.createElement(NextIntlClientProvider, { locale: 'fr', messages: {}, children: React.createElement(CompareNowWidget, {
      key: 'reversed', illustrated: true, options, defaultLeft: 'happywan-prime', defaultRight: 'happywan', launchScores,
      engineMetaBySlug: {}, labels: getHubCopy('fr').hero.compareNow,
    }) })));
    assert.equal(doc.querySelector('.compare-pair-action')?.getAttribute('href'), '/fr/comparatif/happywan-vs-happywan-prime?order=happywan-prime');
    assert.equal(doc.querySelectorAll('.compare-cover').length, 2);
    assert.equal(doc.querySelectorAll('.compare-pair-score').length, 2);
  } finally {
    await act(async () => container.unmount());
    dom.window.close();
    for (const [key, saved] of previous) if (saved) Object.defineProperty(globalThis, key, saved); else Reflect.deleteProperty(globalThis, key);
  }
});

test('model search prefers an exact family over a partial hit in another model without removing useful alternatives', async () => {
  const { searchFamilies } = await import('../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_components/CompareEngineFamilySelect.client');
  const group = (id: string, label: string) => ({
    id, label, rank: 0, options: [{ value: id, label, meta: null, disabled: false }],
  });
  const groups = [
    group('grok-imagine-video', 'Grok Imagine'),
    group('magi-2', 'MAGI-2'),
    group('happywan', 'HappyWan'),
    group('wan-3', 'Wan 3'),
    group('seedance-2-5', 'Seedance 2.5'),
  ];
  const filtered = (input: string) => searchFamilies(groups, input).map(entry => entry.id);
  assert.deepEqual(filtered('magi'), ['magi-2', 'grok-imagine-video']);
  assert.deepEqual(filtered('MAGI 2'), ['magi-2']);
  assert.deepEqual(filtered('seedance2.5'), ['seedance-2-5']);
  assert.deepEqual(filtered('wan'), ['wan-3', 'happywan']);
  assert.deepEqual(filtered('no-such-engine'), []);
  assert.equal(searchFamilies(groups, ''), groups);
});

test('the comparison hub uses approved artwork and keeps model variants distinct', async () => {
  const { getHubEngines, getPopularComparisons } = await import('../frontend/lib/compare-hub/data');
  const { hubCover, popularCovers } = await import('../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_lib/compare-hub-artwork');
  const { HERO_ENGINE_MEDIA } = await import('../frontend/components/marketing/home/home-redesign-visuals');
  const { isStablePublicMediaUrl } = await import('../frontend/lib/media');
  const engines = getHubEngines();
  const pairs = getPopularComparisons(engines).slice(0, 6);
  const picks = popularCovers(pairs);
  const images = picks.flatMap((pick, index) => [pick[pairs[index].leftSlug], pick[pairs[index].rightSlug]]);
  assert.ok(images.every(Boolean));
  assert.equal(new Set(images).size, images.length);
  for (const asset of [...images, ...engines.map(engine => hubCover(engine.modelSlug))]) {
    if (!asset) continue;
    if (asset.startsWith('https://media.maxvideoai.com/')) {
      assert.ok(isStablePublicMediaUrl(asset));
      assert.ok(Object.values(HERO_ENGINE_MEDIA).some(media => media?.posterSrc === asset));
      continue;
    }
    assert.match(asset, /^\/(hero|assets)\//);
    assert.ok(existsSync(join(root, 'frontend/public', asset)), asset);
  }
  assert.equal(hubCover('unknown-variant'), undefined);
});

test('hub examples allow exact model aliases, exclude siblings and reject protected or missing media', async () => {
  const { exampleCover } = await import('../frontend/server/compare-hub-examples');
  const { loadHubCovers } = await import('../frontend/app/(localized)/[locale]/(marketing)/ai-video-engines/_lib/compare-hub-artwork');
  const src = 'https://media.maxvideoai.com/renders/poster.jpg';
  const video = {
    engineId: 'seedance-2-0-mini', visibility: 'public' as const, indexable: true,
    videoUrl: 'https://media.maxvideoai.com/renders/video.mp4', thumbUrl: src,
  };
  const slug = 'dreamina-seedance-2-0-mini';
  assert.equal(exampleCover(slug, video), src);
  assert.equal(exampleCover(slug, { ...video, thumbUrl: src.replace('media.maxvideoai.com', 'videohub-uploads-us.s3.amazonaws.com') }), src);
  assert.equal(exampleCover('kling-3-standard', { ...video, engineId: 'kling-3-pro' }), undefined);
  assert.equal(exampleCover('minimax-hailuo-02-text', { ...video, engineId: 'minimax-hailuo-02-image' }), undefined);
  assert.equal(exampleCover(slug, undefined), undefined);
  assert.equal(exampleCover(slug, { ...video, visibility: 'private' }), undefined);
  assert.equal(exampleCover(slug, { ...video, indexable: false }), undefined);
  assert.equal(exampleCover(slug, { ...video, videoUrl: undefined }), undefined);
  for (const thumbUrl of [undefined, '/api/private', src + '?token=secret', 'https://other.invalid/poster.jpg']) {
    assert.equal(exampleCover(slug, { ...video, thumbUrl }), undefined);
  }
  const covers = await loadHubCovers(['kling-v4', 'gemini-omni-flash']);
  assert.ok(covers['kling-v4']);
  assert.equal(covers['gemini-omni-flash'], undefined);
});
