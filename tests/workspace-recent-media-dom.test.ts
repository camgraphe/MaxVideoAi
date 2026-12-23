import { mockBrowserSession } from './helpers/browser-session-fixture';
import assert from 'node:assert/strict';
import test from 'node:test';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { SWRConfig } from 'swr';
import { useWorkspaceRecentMedia } from '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceRecentMedia';
import { useWorkspaceRecentMetadata } from '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceRecentMetadata';
import { WorkspaceRecentReferences } from '../frontend/app/(core)/(workspace)/app/_components/WorkspaceRecentReferences.client';
import { RECENT_MEDIA_DRAG_TYPE } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-recent-media';
import { WorkspaceRecentRoleDialog } from '../frontend/app/(core)/(workspace)/app/_components/WorkspaceRecentRoleDialog.client';
import type { ReferenceAsset, UserAsset } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-assets';
import type { AssetFieldConfig } from '../frontend/components/Composer';
import { SearchParamsContext } from 'next/dist/shared/lib/hooks-client-context.shared-runtime';
import { stageAudioVideoHandoff } from '../frontend/lib/audio-result-continuation';
import { getBaseEngines } from '../frontend/src/lib/engines';
import { MEDIA_HANDOFF_KEY, stageMediaHandoff, stageVideoSourceHandoff } from '../frontend/lib/media-handoff';

async function harness() {
  const dom = new JSDOM('<button id="opener">Recents</button><div id="root"></div>', { url: 'http://localhost', pretendToBeVisual: true });
  const globals = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator, HTMLElement: dom.window.HTMLElement, React, IS_REACT_ACT_ENVIRONMENT: true };
  const saved = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  dom.window.HTMLElement.prototype.getClientRects = function () { return (this.closest('[hidden]') ? [] : [{ width: 44, height: 44 }]) as unknown as DOMRectList; };
  const session = await mockBrowserSession(null);
  const root = createRoot(dom.window.document.getElementById('root')!);
  return { dom, root, session, render: async (element: React.ReactElement) => act(async () => root.render(element)),
    flush: async () => act(async () => { await new Promise(resolve => setTimeout(resolve, 5)); }),
    close: async () => { await act(async () => root.unmount()); await session.restore(); dom.window.close(); for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); } } };
}
const image: UserAsset = { id: 'out1', url: '/assets/source.png?signature=secret', kind: 'image', mime: 'image/png', size: 1000 };

test('an explicit Modify action fills only the exact source after mode hydration and resumes interrupted preparation', async () => {
  const h = await harness();
  h.session.setUserId('owner-source');
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ ok: true, outputs: [] });
  const asset = { id: 'movie-original', kind: 'video' as const, url: 'https://media.example/movie.mp4',
    mime: 'video/mp4', size: 4000, width: 720, height: 1280, durationSec: 4 };
  const source = { id: 'video_url', type: 'video' as const, label: 'Source', maxCount: 1, modes: ['v2v' as const] };
  const reference = { id: 'reference_video_urls', type: 'video' as const, label: 'Video reference', maxCount: 3 };
  const fields = [{ field: source, required: true }, { field: reference, required: false }];
  const schema = { required: [source], optional: [reference] };
  const inserted: Array<{ field: string; id: string; slot?: number; isCurrent?: () => boolean }> = [];
  let resolveInsert!: (value: unknown) => void;
  const prepare = async (field: { id: string }, item: UserAsset, slot?: number, isCurrent?: () => boolean) => {
    inserted.push({ field: field.id, id: item.id, slot, isCurrent });
    return new Promise(resolve => { resolveInsert = resolve; });
  };
  const storage = h.dom.window.sessionStorage;
  const cache = new Map();
  function view(mode: 't2v' | 'v2v', key = 'first') {
    return React.createElement(SWRConfig, { value: { provider: () => cache } },
      React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams('media=chosen&engine=wan-3-prime&mode=v2v') },
        React.createElement(WorkspaceRecentReferences, {
          key, userId: 'owner-source', locale: 'en', engineId: 'wan-3-prime', mode,
          workflowIntent: mode === 'v2v' ? mode : null, fields, inputAssets: {}, inputSchema: schema,
          availability: { inputAssets: {}, isUnifiedSeedance: false, isUnifiedKlingO3: false, klingO3VideoToVideoSupported: true,
            hasAnyVideoInput: false, guestUploadLockedReason: null, workflowCopy: { clearReferencesToUseStartEnd: '', clearStartEndToUseReferences: '' } },
          onInsert: prepare, children: () => null,
        })));
  }
  try {
    h.dom.window.history.replaceState(null, '', '/app?media=chosen&engine=wan-3-prime&mode=v2v&keep=1');
    stageVideoSourceHandoff(storage, 'owner-source', asset, { engineId: 'wan-3-prime', mode: 'v2v' }, 'chosen');
    await h.render(view('t2v'));
    assert.equal(inserted.length, 0);
    assert.equal(h.dom.window.document.querySelector('[role=dialog]'), null);
    await h.render(view('v2v'));
    assert.deepEqual(inserted.map(({field, id, slot}) => ({field, id, slot})), [{ field: 'video_url', id: asset.id, slot: undefined }]);
    assert.ok(storage.getItem(MEDIA_HANDOFF_KEY), 'keep the explicit source until insertion finishes');
    await h.render(view('v2v', 'after-reload'));
    assert.equal(inserted.length, 2, 'a new receiver can resume the interrupted preparation');
    assert.equal(inserted[0].isCurrent?.(), false);
    assert.equal(inserted[1].isCurrent?.(), true);
    await act(async () => resolveInsert(true));
    assert.equal(storage.getItem(MEDIA_HANDOFF_KEY), null);
    assert.equal(h.dom.window.location.search, '?keep=1');
    assert.equal(h.dom.window.document.querySelector('[role=dialog]'), null);
  } finally { globalThis.fetch = oldFetch; await h.close(); }
});

test('a directed source keeps the current clip until the user confirms replacement', async () => {
  const h = await harness();
  const asset = { id: 'new-video', kind: 'video' as const, url: 'https://media.example/new.mp4',
    mime: 'video/mp4', size: 3000, width: 720, height: 1280, durationSec: 4 };
  const field = { id: 'video_url', type: 'video' as const, label: 'Source video', modes: ['extend' as const], maxCount: 1 };
  const original: ReferenceAsset = { id: 'previous', kind: 'video', fieldId: field.id, name: 'Existing clip',
    type: 'video/mp4', url: 'https://media.example/old.mp4', previewUrl: 'https://media.example/old.mp4', status: 'ready', size: 2000 };
  const inserts: Array<number | undefined> = [];
  let closed = 0;
  const render = (key: string) => h.render(React.createElement(WorkspaceRecentRoleDialog, {
    key, asset, fields: [{ field, required: true }], inputAssets: { video_url: [original] },
    inputSchema: { required: [field] }, mode: 'extend', workflowIntent: 'extend', sourceWorkflow: 'extend',
    locale: 'en', onClose: () => { closed += 1; }, onInsert: async (_entry, slot) => { inserts.push(slot); return true; },
  }));
  try {
    await render('cancel');
    assert.deepEqual(inserts, []);
    const dialog = h.dom.window.document.querySelector('[role=dialog]')!;
    assert.match(dialog.textContent ?? '', /Video to extend/);
    assert.match(dialog.textContent ?? '', /Existing clip/);
    assert.equal(dialog.querySelector('fieldset,select'), null);
    const close = dialog.querySelector<HTMLButtonElement>('button[aria-label="Close"]')!;
    await act(async () => close.click());
    assert.equal(closed, 1);
    assert.deepEqual(inserts, []);
    await render('replace');
    const button = h.dom.window.document.querySelector<HTMLButtonElement>('.app-recent-insert')!;
    assert.match(button.textContent ?? '', /Replace/);
    await act(async () => button.click());
    assert.deepEqual(inserts, [0]);
  } finally { await h.close(); }
});

test('an incoming Modify video can enter the Luma source role while its custom editor remains enabled', async () => {
  const h = await harness();
  h.session.setUserId('modify-owner');
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ ok: true, outputs: [] });
  const video = { id: 'video-output', source: 'recent', sourceOutputId: 'video-output', jobId: 'job-source', kind: 'video' as const,
    url: 'https://media.example/exact-original.mp4', mime: 'video/mp4', durationSec: 5, size: 1000 };
  const field = { id: 'video_url', type: 'video' as const, label: 'Source video', modes: ['v2v' as const], maxCount: 1, maxDurationSec: 18 };
  const inserted: unknown[] = [];
  try {
    stageMediaHandoff(h.dom.window.sessionStorage, 'modify-owner', video, 'video', 'incoming-modify');
    await h.render(React.createElement(SWRConfig, { value: { provider: () => new Map() } },
      React.createElement(SearchParamsContext.Provider, { value: new URLSearchParams('media=incoming-modify&engine=luma-ray-3-2&mode=v2v') },
        React.createElement(WorkspaceRecentReferences, {
          userId: 'modify-owner', locale: 'en', engineId: 'luma-ray-3-2', mode: 'v2v', fields: [{ field, required: true }], inputAssets: {},
          inputSchema: { required: [field] },
          availability: { inputAssets: {}, isUnifiedSeedance: false, isUnifiedKlingO3: false, klingO3VideoToVideoSupported: true, hasAnyVideoInput: false,
            guestUploadLockedReason: null, workflowCopy: { clearReferencesToUseStartEnd: '', clearStartEndToUseReferences: '' },
            showOmniStudioPanel: false, showLumaRay32KeyframeEditor: true },
          onInsert: async (selectedField, selectedAsset) => { inserted.push({ field: selectedField.id, url: selectedAsset.url }); },
          children: () => null,
        }))));
    await h.flush();
    const add = h.dom.window.document.querySelector<HTMLButtonElement>('.app-recent-insert');
    assert.ok(add, 'custom editor must not hide the source role from the incoming video');
    assert.equal(add.disabled, false);
    assert.equal(inserted.length, 0, 'opening never overwrites existing input silently');
    await act(async () => add.click());
    assert.deepEqual(inserted, [{ field: 'video_url', url: video.url }]);
  } finally { globalThis.fetch = oldFetch; await h.close(); }
});

test('actual SWR recents deduplicate the shared page and suppress old account/filter responses and logout data', async () => {
  const h = await harness();
  const oldFetch = globalThis.fetch;
  const requests: { url: string; resolve: (response: Response) => void }[] = [];
  globalThis.fetch = async (input) => new Promise<Response>(resolve => requests.push({ url: String(input), resolve }));
  function Feed({ owner, kind }: { owner: string | null; kind: 'image' | 'audio' }) {
    const feed = useWorkspaceRecentMedia(owner, kind);
    return React.createElement(React.Fragment, {}, React.createElement('output', {}, JSON.stringify({ ids: feed.assets.map(a => a.id), loading: feed.loading })), React.createElement('button', { 'data-recent-refresh': true, onClick: feed.retry }, 'Refresh pending'));
  }
  const cache = new Map();
  const view = (owner: string | null, kind: 'image' | 'audio') => {
    h.session.setUserId(owner);
    return React.createElement(SWRConfig, { value: { provider: () => cache } }, React.createElement(Feed, { owner, kind }), React.createElement(Feed, { owner, kind }));
  };
  try {
    await h.render(view('owner-a', 'image')); await h.flush(); assert.equal(requests.length, 1);
    await act(async () => h.dom.window.document.querySelector<HTMLButtonElement>('[data-recent-refresh]')!.click());
    assert.equal(requests.length, 1, 'opening while the current page is loading must not duplicate its request');
    await h.render(view('owner-b', 'audio')); await h.flush(); assert.equal(requests.length, 2);
    await act(async () => requests[0].resolve(Response.json({ ok: true, outputs: [{ ...image, url: 'https://media.example/image.png', jobId: 'job1', status: 'ready' }] })));
    assert.doesNotMatch(h.dom.window.document.body.textContent ?? '', /out1/);
    await act(async () => requests[1].resolve(Response.json({ ok: true, outputs: [{ ...image, id: 'audio-b', url: 'https://media.example/audio.mp3', kind: 'audio', jobId: 'job2', status: 'ready' }] })));
    await h.flush(); assert.match(h.dom.window.document.body.textContent ?? '', /audio-b/);
    await h.render(view('owner-b', 'image')); assert.doesNotMatch(h.dom.window.document.body.textContent ?? '', /audio-b|out1/);
    await h.render(view(null, 'image')); assert.doesNotMatch(h.dom.window.document.body.textContent ?? '', /audio-b|out1/);
    assert.match(requests[0].url, /limit=30&kind=image/);
  } finally { globalThis.fetch = oldFetch; await h.close(); }
});

test('metadata reads abort when selection changes, discard stale identities and expose retry after failure', async () => {
  const h = await harness();
  const oldFetch = globalThis.fetch;
  const requests: { signal?: AbortSignal | null; resolve: (response: Response) => void }[] = [];
  globalThis.fetch = async (_input, init) => new Promise<Response>(resolve => requests.push({ signal: init?.signal, resolve }));
  function Metadata({ selected, owner }: { selected: UserAsset | null; owner: string }) {
    const result = useWorkspaceRecentMetadata(selected, owner, true);
    return React.createElement('div', {}, React.createElement('output', {}, JSON.stringify({ size: result.asset?.size, loading: result.loading, error: result.error })), React.createElement('button', { onClick: result.retry }, 'Retry'));
  }
  try {
    const first = { ...image, size: null };
    await h.render(React.createElement(Metadata, { selected: first, owner: 'a' }));
    await h.render(React.createElement(Metadata, { selected: { ...first, id: 'second' }, owner: 'b' }));
    assert.equal(requests[0].signal?.aborted, true);
    await act(async () => requests[0].resolve(Response.json({ ok: true, asset: { ...image, userId: 'a', size: 9999 } })));
    assert.doesNotMatch(h.dom.window.document.querySelector('output')?.textContent ?? '', /9999/);
    await act(async () => requests[1].resolve(Response.json({ ok: false }, { status: 503 })));
    assert.match(h.dom.window.document.querySelector('output')?.textContent ?? '', /"error":true/);
    await act(async () => h.dom.window.document.querySelector('div#root button')?.dispatchEvent(new h.dom.window.MouseEvent('click', { bubbles: true })));
    assert.equal(requests.length, 3);
    await act(async () => requests[2].resolve(Response.json({ ok: true, asset: { ...image, id: 'second', userId: 'b', size: 1234 } })));
    assert.match(h.dom.window.document.querySelector('output')?.textContent ?? '', /1234/);
    await h.render(React.createElement(Metadata, { selected: null, owner: 'b' }));
    assert.doesNotMatch(h.dom.window.document.querySelector('output')?.textContent ?? '', /1234/);
  } finally { globalThis.fetch = oldFetch; await h.close(); }
});

test('role chooser uses visible exact fields, keeps sparse slot index, focuses close and restores trigger', async () => {
  const h = await harness();
  const fields: AssetFieldConfig[] = [{ field: { id: 'start', type: 'image', label: 'Start', maxCount: 1 }, required: true }, { field: { id: 'refs', type: 'image', label: 'References', maxCount: 4 }, required: false }];
  const inserted: unknown[] = []; let closed = false;
  const opener = h.dom.window.document.getElementById('opener') as HTMLButtonElement; opener.focus();
  try {
    await h.render(React.createElement(WorkspaceRecentRoleDialog, { asset: image, fields, inputAssets: { refs: [null, null, { ...image, fieldId: 'refs', previewUrl: image.url, name: 'old image', size: 1000, type: 'image/png', status: 'ready' }] }, mode: 'i2v', locale: 'en', onClose: () => { closed = true; }, onInsert: async (entry, slot) => { inserted.push(entry.field, slot); } }));
    await h.flush(); assert.equal(h.dom.window.document.activeElement?.getAttribute('aria-label'), 'Close');
    assert.match(h.dom.window.document.body.textContent ?? '', /source.png/); assert.doesNotMatch(h.dom.window.document.body.textContent ?? '', /signature=secret/);
    const choices = [...h.dom.window.document.querySelectorAll<HTMLButtonElement>('fieldset button')]; assert.equal(choices.length, 2);
    await act(async () => choices[1].click());
    const slot = h.dom.window.document.querySelector<HTMLSelectElement>('select')!;
    assert.equal(slot.options[1].value, '2');
    await act(async () => { slot.value = '2'; slot.dispatchEvent(new h.dom.window.Event('change', { bubbles: true })); });
    await act(async () => h.dom.window.document.querySelector<HTMLButtonElement>('.app-recent-insert')!.click());
    assert.equal(inserted[0], fields[1].field); assert.equal(inserted[1], 2); assert.equal(closed, true);
    await h.render(React.createElement('div'));
    assert.equal(h.dom.window.document.activeElement, opener);
  } finally { await h.close(); }
});


test('production internal drag validates current feed token and shares the exact click insertion owner', async () => {
  const h = await harness();
  const oldFetch = globalThis.fetch;
  globalThis.fetch = async () => Response.json({ ok: true, outputs: [{ ...image, url: 'https://media.example/source.png', jobId: 'job', status: 'ready' }] });
  const fields: AssetFieldConfig[] = [{ field: { id: 'start', type: 'image', label: 'Start', maxCount: 1 }, required: true }];
  const inserted: unknown[] = [];
  const view = (userId: string) => {
    h.session.setUserId(userId);
    return React.createElement(WorkspaceRecentReferences, {
    userId, locale: 'en', engineId: 'engine', fields, inputAssets: {}, mode: 'i2v',
    availability: { inputAssets: {}, isUnifiedSeedance: false, isUnifiedKlingO3: false, klingO3VideoToVideoSupported: true, hasAnyVideoInput: false, guestUploadLockedReason: null, workflowCopy: { clearReferencesToUseStartEnd: '', clearStartEndToUseReferences: '' }, showOmniStudioPanel: false, showLumaRay32KeyframeEditor: false },
    onInsert: async (field, asset, slot) => { inserted.push(field, asset, slot); },
    children: ({ recentMedia, recentDropProps }) => React.createElement('div', {}, recentMedia, React.createElement('div', { id: 'drop', ...recentDropProps }, 'Drop')),
  });
  };
  const data = new Map<string, string>();
  const transfer = { types: [RECENT_MEDIA_DRAG_TYPE], effectAllowed: '', dropEffect: '', setData: (key: string, value: string) => data.set(key, value), getData: (key: string) => data.get(key) ?? '' };
  const dispatch = async (node: Element, type: string) => act(async () => { const event = new h.dom.window.Event(type, { bubbles: true, cancelable: true }); Object.defineProperty(event, 'dataTransfer', { value: transfer }); node.dispatchEvent(event); });
  try {
    await h.render(view('drag-owner')); await h.flush();
    await dispatch(h.dom.window.document.getElementById('drop')!, 'drop');
    assert.equal(h.dom.window.document.querySelector('[role="dialog"]'), null);
    const card = h.dom.window.document.querySelector('.app-recent-list button')!;
    await dispatch(card, 'dragstart'); assert.ok(data.get(RECENT_MEDIA_DRAG_TYPE));
    await dispatch(h.dom.window.document.getElementById('drop')!, 'drop');
    assert.ok(h.dom.window.document.querySelector('[role="dialog"]'));
    await act(async () => h.dom.window.document.querySelector<HTMLButtonElement>('.app-recent-insert')!.click());
    assert.equal(inserted[0], fields[0].field); assert.equal((inserted[1] as UserAsset).url, 'https://media.example/source.png'); assert.equal(inserted[2], undefined);
    await dispatch(card, 'dragstart');
    await h.render(view('new-drag-owner')); await h.flush();
    await dispatch(h.dom.window.document.getElementById('drop')!, 'drop');
    assert.equal(h.dom.window.document.querySelector('[role="dialog"]'), null);
    assert.equal(inserted.length, 3);
  } finally { globalThis.fetch = oldFetch; await h.close(); }
});

test('reopening Recents and its visible Refresh action revalidate the same successful shared page after completion', async () => {
  const h = await harness();
  h.session.setUserId('refresh-owner');
  const oldFetch = globalThis.fetch;
  let completed = 0;
  const requests: string[] = [];
  globalThis.fetch = async (input) => {
    requests.push(String(input));
    return Response.json({ ok: true, outputs: Array.from({ length: completed }, (_, index) => ({ ...image, id: `new-${index}`, url: `https://media.example/new-${index}.png`, jobId: `job-${index}`, status: 'ready' })) });
  };
  function View() {
    const [open, setOpen] = React.useState(false);
    return React.createElement(WorkspaceRecentReferences, {
      userId: 'refresh-owner', locale: 'en', engineId: 'engine', fields: [], inputAssets: {}, mode: 'i2v',
      availability: { inputAssets: {}, isUnifiedSeedance: false, isUnifiedKlingO3: false, klingO3VideoToVideoSupported: true, hasAnyVideoInput: false, guestUploadLockedReason: null, workflowCopy: { clearReferencesToUseStartEnd: '', clearStartEndToUseReferences: '' }, showOmniStudioPanel: false, showLumaRay32KeyframeEditor: false },
      onInsert: async () => undefined,
      children: ({ recentMedia, refreshRecentMedia }) => React.createElement('div', {},
        React.createElement('button', { id: 'toggle-recents', onClick: () => { if (!open) refreshRecentMedia(); setOpen(!open); } }, open ? 'Activity' : 'Recents'),
        React.createElement('div', { hidden: !open }, recentMedia)),
    });
  }
  try {
    await h.render(React.createElement(View)); await h.flush();
    assert.equal(requests.length, 1);
    assert.equal(h.dom.window.document.querySelectorAll('.app-recent-list li').length, 0);
    completed = 1;
    await act(async () => h.dom.window.document.getElementById('toggle-recents')!.click()); await h.flush();
    assert.equal(requests.length, 2);
    assert.equal(h.dom.window.document.querySelectorAll('.app-recent-list li').length, 1);
    await act(async () => h.dom.window.document.getElementById('toggle-recents')!.click());
    completed = 2;
    await act(async () => h.dom.window.document.getElementById('toggle-recents')!.click()); await h.flush();
    assert.equal(requests.length, 3);
    assert.equal(h.dom.window.document.querySelectorAll('.app-recent-list li').length, 2);
    completed = 3;
    const refresh = h.dom.window.document.querySelector<HTMLButtonElement>('.app-recent-media button[aria-label="Refresh"]')!;
    assert.ok(refresh);
    assert.ok(refresh.getClientRects().length > 0, 'the accessible Refresh action should be visible while Recents is open');
    assert.equal(refresh.getAttribute('aria-busy'), 'false');
    await act(async () => refresh.click()); await h.flush();
    assert.equal(requests.length, 4);
    assert.equal(h.dom.window.document.querySelectorAll('.app-recent-list li').length, 3);
    assert.equal(new Set(requests).size, 1, 'all refreshes reuse the existing kind-filtered Library page');
  } finally { globalThis.fetch = oldFetch; await h.close(); }
});

for (const [engineId, targetMode, fieldId] of [
  ['ltx-2-5-fast', 'a2v', 'audio_url'],
  ['seedance-2-5', 'ref2v', 'audio_urls'],
] as const) test(`Audio hands the exact take to ${engineId} after hydration and explicit role confirmation`, async () => {
  const h = await harness();
  const oldFetch = globalThis.fetch;
  const owner = 'audio-owner';
  h.session.setUserId(owner);
  globalThis.fetch = async () => Response.json({ ok: true, outputs: [] });
  const engine = getBaseEngines().find(candidate => candidate.id === engineId)!;
  const schema = engine.inputSchema!;
  const fields = [...(schema.required ?? []).map(field => ({field,required:true})),
    ...(schema.optional ?? []).map(field => ({field,required:false}))]
    .filter(({field}) => field.type === 'audio' && (!field.modes?.length || field.modes.includes(targetMode)));
  const asset = {
    id:'out-voice', source:'recent' as const, kind:'audio' as const, jobId:'voice-take',
    url:'https://media.example/original.mp3', mime:'audio/mpeg', size:62000, durationSec:8,
    ref:{type:'job-output' as const,jobId:'voice-take',outputId:'out-voice',kind:'audio' as const},
  };
  const storage = h.dom.window.sessionStorage;
  const inserted: Array<[string, UserAsset]> = [];
  const cache = new Map();
  const href = stageAudioVideoHandoff(storage,owner,asset,engine,targetMode,'from-audio');
  const view = (engineReady: boolean) => React.createElement(SWRConfig, {value:{provider:()=>cache}},
    React.createElement(SearchParamsContext.Provider,{value:new URL(href,'http://localhost').searchParams},
      React.createElement(WorkspaceRecentReferences,{
        userId:owner, locale:'en', engineId:engineReady?engineId:'initial', engine:engineReady?engine:undefined,
        mode:engineReady && targetMode === 'a2v' ? targetMode : 't2v', workflowIntent:engineReady ? targetMode:null,
        fields:engineReady?fields:[],inputAssets:{}, inputSchema:schema,
        availability:{inputAssets:{},isUnifiedSeedance:targetMode==='ref2v',isUnifiedKlingO3:false,klingO3VideoToVideoSupported:false,
          hasAnyVideoInput:false,guestUploadLockedReason:null,workflowCopy:{clearReferencesToUseStartEnd:'',clearStartEndToUseReferences:''}},
        onInsert:async(field,reference)=>{inserted.push([field.id,reference]);return true;},children:()=>null,
      })));
  try {
    h.dom.window.history.replaceState(null,'',href);
    await h.render(view(false));
    assert.equal(h.dom.window.document.querySelector('[role=dialog]'),null);
    assert.ok(storage.getItem(MEDIA_HANDOFF_KEY));
    await h.render(view(true)); await h.flush();
    const insert = h.dom.window.document.querySelector<HTMLButtonElement>('.app-recent-insert');
    assert.ok(insert && !insert.disabled, h.dom.window.document.body.textContent || '');
    assert.equal(inserted.length,0);
    await act(async()=>insert.click()); await h.flush();
    assert.equal(inserted.length,1);
    assert.equal(inserted[0][0],fieldId);
    assert.equal(inserted[0][1].url,asset.url);
    assert.deepEqual(inserted[0][1].ref,asset.ref);
    assert.equal(storage.getItem(MEDIA_HANDOFF_KEY),null);
    await h.render(view(true)); await h.flush();
    assert.equal(inserted.length,1);
    assert.equal(h.dom.window.document.querySelector('[role=dialog]'),null);
  } finally { globalThis.fetch=oldFetch; await h.close(); }
});
