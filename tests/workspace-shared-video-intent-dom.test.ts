import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { getBaseEngines } from '../frontend/src/lib/engines';
import { useWorkspaceRouteFormState } from '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceRouteFormState';
import { useWorkspaceAssetState } from '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceAssetState';
import { useWorkspaceVideoSettings } from '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceVideoSettings';
import { readParkedSources, writeParkedSources } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-parked-source';

const engines = getBaseEngines(), engineMap = new Map(engines.map((engine) => [engine.id, engine]));
const noop = () => {};
const comparison = (id: string) => `from=${id}&remix=1&engine=wan-3-prime&mode=t2v&duration=24&resolution=720p&aspect=16%3A9&audio=1`;
const video = (id: string) => ({ ok: true, video: {
  id, engineId: 'seedance-2-5', engineLabel: 'Seedance 2.5', prompt: `${id} public prompt`,
  durationSec: 24, aspectRatio: '16:9', outputWidth: 1280, outputHeight: 720, hasAudio: true, createdAt: '',
} });

async function mount(initialSearch: string, storage: Record<string, string> = {}, scope = 'intent-tests') {
  const dom = new JSDOM('<div id="root"></div>', { url: `http://localhost/app?${initialSearch}` });
  for (const [key, value] of Object.entries(storage)) dom.window.sessionStorage.setItem(key, value);
  const previous = new Map<string, PropertyDescriptor | undefined>();
  const requests: Array<{ url: string; resolve: (response: Response) => void }> = [];
  for (const [key, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: (url: string) => new Promise<Response>((resolve) => requests.push({ url, resolve })),
  })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  let searchString = initialSearch, current!: ReturnType<typeof useWorkspaceRouteFormState> & ReturnType<typeof useWorkspaceAssetState>;
  const replacements: string[] = [];
  const notices: unknown[] = [];
  const setNotice = (notice: unknown) => { notices.push(notice); };
  const replaceRoute = (href: string) => replacements.push(href);
  function Fixture() {
    const route = useWorkspaceRouteFormState(scope), assets = useWorkspaceAssetState(scope);
    const params = new URLSearchParams(searchString);
    useWorkspaceVideoSettings({
      ...route, ...assets, accountScope: scope === 'anon' ? 'public' : scope, activeDraftReady: true, draftRevision: JSON.stringify([route.prompt, route.form]),
      engines, engineMap, provider: 'fal', fromVideoId: params.get('from'), requestedJobId: null, searchString,
      authChecked: true, hydratedForScope: scope, storageScope: scope, effectiveRequestedEngineId: params.get('engine'),
      effectiveRequestedEngineToken: null, rendersLength: 0, readScopedStorage: () => null, writeScopedStorage: noop,
      replaceRoute, focusComposer: noop, setSelectedPreview: noop, setNotice,
    });
    current = { ...route, ...assets };
    return null;
  }
  const root = createRoot(dom.window.document.getElementById('root')!);
  await act(async () => root.render(React.createElement(Fixture)));
  const change = (next: string) => { searchString = next; root.render(React.createElement(Fixture)); };
  const resolve = (url: string, body: unknown) => {
    const request = requests.find((candidate) => candidate.url === url);
    assert.ok(request, `expected pending ${url}`);
    request.resolve(new Response(JSON.stringify(body), { status: 200 }));
  };
  return {
    get current() { return current; }, requests, replacements, notices, change, resolve, storage: dom.window.sessionStorage,
    async dispose() {
      await act(async () => root.unmount()); dom.window.close();
      for (const [key, descriptor] of previous) {
        if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key);
      }
    },
  };
}

for (const next of [comparison('b'), '']) test(`a queued shared payload cannot apply after ${next ? 'choosing another source' : 'leaving the import'}`, async () => {
  const fixture = await mount(comparison('a'));
  try {
    const originalPrompt = fixture.current.prompt;
    await act(async () => {
      fixture.resolve('/api/videos/a', video('a'));
      // Let fetch + Response.json enqueue fields without committing the passive apply.
      for (let step = 0; step < 12; step += 1) await Promise.resolve();
      fixture.change(next);
    });
    assert.equal(fixture.current.prompt, originalPrompt);
    assert.deepEqual(fixture.replacements, [], 'an obsolete import cannot clear the new route');
    if (next) {
      await act(async () => fixture.resolve('/api/videos/b', video('b')));
      assert.equal(fixture.current.prompt, 'b public prompt');
      assert.equal(fixture.current.form?.engineId, 'wan-3-prime');
      assert.equal(fixture.replacements.length, 1);
    }
  } finally { await fixture.dispose(); }
});

test('a previous original job cannot replace the draft while a new example is pending', async () => {
  const fixture = await mount('from=a');
  try {
    await act(async () => fixture.resolve('/api/videos/a', video('a')));
    assert.equal(fixture.current.prompt, 'a public prompt');
    assert.ok(fixture.requests.some(({ url }) => url === '/api/jobs/a'));
    await act(async () => fixture.change(''));
    await act(async () => fixture.change(comparison('b')));
    await act(async () => fixture.resolve('/api/jobs/a', { ok: true, settingsSnapshot: {
      schemaVersion: 1, surface: 'video', engineId: 'seedance-2-5', inputMode: 't2v', prompt: 'a obsolete private details',
      core: { durationSec: 24, resolution: '720p', aspectRatio: '16:9', audio: true }, refs: { inputs: [] },
    } }));
    assert.equal(fixture.current.prompt, 'a public prompt');
    await act(async () => fixture.resolve('/api/videos/b', video('b')));
    assert.equal(fixture.current.prompt, 'b public prompt');
    assert.equal(fixture.current.form?.engineId, 'wan-3-prime');
  } finally { await fixture.dispose(); }
});


test('storyboard import ignores ownerless and foreign handoffs but applies its own account handoff',async()=>{
  const {buildStoryboardGeneratorHandoff}=await import('../frontend/lib/storyboard-generator-handoff');
  const base='maxvideoai.storyboard.generatorHandoff.v1';
  const handoff=JSON.stringify(buildStoryboardGeneratorHandoff({targetModel:'seedance',imageUrl:'https://example.invalid/board.png',subject:'Private board source',durationSec:10,frameCount:6}));
  for(const key of [base,base+':other-account',base+':intent-tests']){
    const f=await mount('storyboard=1',{[key]:handoff});
    try{assert.equal(f.current.prompt.includes('Private board source'),key===base+':intent-tests');}
    finally{await f.dispose();}
  }
});

test('a pending route change cannot expire a storyboard Create just accepted', async () => {
  const { buildStoryboardGeneratorHandoff, STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY } = await import('../frontend/lib/storyboard-generator-handoff');
  const key = STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY + ':intent-tests';
  const handoff = buildStoryboardGeneratorHandoff({
    targetModel: 'happywan', imageUrl: 'https://example.invalid/board.png', subject: 'At the train station', durationSec: 10, frameCount: 6,
  });
  const f = await mount('engine=happywan&storyboard=1', { [key]: JSON.stringify(handoff) });
  try {
    assert.equal(f.current.prompt, handoff.prompt);
    assert.equal(f.storage.getItem(key), null);
    // Create updates the mode while Next is still resolving router.replace.
    await act(async () => f.change('engine=happywan&mode=ref2v&storyboard=1'));
    assert.equal(f.notices.some(text => String(text).includes('expired')), false);
    assert.equal(f.replacements.length, 1);
    await act(async () => f.change('engine=happywan&mode=ref2v'));
    await act(async () => f.change('storyboard=1'));
    assert.match(String(f.notices.at(-1)), /expired/);
    assert.equal(f.replacements.length, 2);
    f.storage.setItem(key, JSON.stringify(handoff));
    await act(async () => f.change('note=storyboard=1'));
    assert.notEqual(f.storage.getItem(key), null);
    await act(async () => f.change('storyboard=1'));
    assert.equal(f.storage.getItem(key), null);
    assert.equal(f.replacements.length, 3);
    assert.equal(f.notices.at(-1), null);
  } finally { await f.dispose(); }
});

test('a Storyboard handoff replaces the previous draft including references that were waiting for another model', async () => {
  const { buildStoryboardGeneratorHandoff, STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY } = await import('../frontend/lib/storyboard-generator-handoff');
  const view = await mount('');
  try {
    const handoff = buildStoryboardGeneratorHandoff({ targetModel: 'seedance', imageUrl: 'https://example.invalid/new-board.png', subject: 'A new project', durationSec: 10, frameCount: 6 });
    const asset = { id: 'old', fieldId: 'video_urls', kind: 'video' as const, name: 'old clip', type: 'video/mp4', size: 1024, status: 'ready' as const,
      url: 'https://example.invalid/old.mp4', previewUrl: 'https://example.invalid/old.mp4' };
    await act(async () => view.current.setParkedCreateReferences([{ fieldId: asset.fieldId, index: 0, role: 'reference', asset }]));
    assert.ok(writeParkedSources('intent-tests', handoff.engineId, new Map([['create', { assets: { video_urls: [asset] } }]])));
    view.storage.setItem(`${STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY}:intent-tests`, JSON.stringify(handoff));
    await act(async () => view.change('storyboard=1'));
    assert.match(view.current.prompt, /A new project/);
    assert.deepEqual(view.current.parkedCreateReferences, []);
    assert.equal(readParkedSources('intent-tests', handoff.engineId)?.size, 0);
  } finally {
    await view.dispose();
  }
});

test('anonymous Create handoff is one-use and accepts only the corresponding published High Tide sheet', async () => {
  const { buildStoryboardGeneratorHandoff, STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY } = await import('../frontend/lib/storyboard-generator-handoff');
  const { storyboardSampleSheet } = await import('../frontend/lib/storyboard-sample-sheet');
  const sample = storyboardSampleSheet(8, true);
  const key = STORYBOARD_GENERATOR_HANDOFF_STORAGE_KEY + ':anon';
  const original = buildStoryboardGeneratorHandoff({
    targetModel: 'happywan', imageUrl: 'http://localhost' + sample.src, width: sample.width, height: sample.height,
    frameCount: 8, durationSec: 15, subject: 'At the train station', orientation: 'portrait',
  });
  const tampered = [
    { ...original, imageUrl: 'https://other.invalid' + sample.src }, { ...original, imageUrl: original.imageUrl + '?alt' },
    { ...original, jobId: 'private' }, { ...original, width: 7 }, { ...original, durationSec: 10 },
    { ...original, thumbUrl: 'https://other.invalid/poster' }, { ...original, aspectRatio: '16:9' },
  ];
  for (const payload of [original, ...tampered]) {
    const f = await mount('storyboard=1', { [key]: JSON.stringify(payload) }, 'anon');
    try {
      assert.equal(f.storage.getItem(key), null);
      assert.equal(f.requests.length, 0);
      assert.ok(f.replacements.length > 0);
      if (payload === original) {
        assert.equal(f.current.form?.engineId, 'happywan');
        assert.equal(f.current.prompt, original.prompt);
        const image = f.current.inputAssets.reference_image_urls?.[0];
        assert.equal(image?.url, original.imageUrl);
        assert.equal(image?.id, sample.id);
        assert.equal(image?.assetId, undefined);
        assert.ok(f.notices.some(text => String(text).includes('Sign in to import')));
      } else {
        assert.equal(Object.keys(f.current.inputAssets).length, 0);
        assert.notEqual(f.current.prompt, original.prompt);
      }
    } finally { await f.dispose(); }
  }
});
