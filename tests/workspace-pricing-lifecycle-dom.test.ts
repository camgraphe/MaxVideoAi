import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { storyboardSampleSheet } from '../frontend/lib/storyboard-sample-sheet';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import type { useWorkspacePricingGate } from '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspacePricingGate';
import { listFalEngines } from '../frontend/src/config/falEngines';

import {coerceFormState} from '../frontend/app/(core)/(workspace)/app/_lib/workspace-engine-helpers';
import {resolveVideoOperationEngine} from '../frontend/lib/video-operation';
type Options = Parameters<typeof useWorkspacePricingGate>[0];
async function mount() {
  process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://maxvideoai-test.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/app' });
  const previous = new Map<string, PropertyDescriptor | undefined>();
  const requests: Array<{ resolve: (response: Response) => void; reject: (error: Error) => void }> = [];
  for (const [key, value] of Object.entries({
    window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    IS_REACT_ACT_ENVIRONMENT: true, BroadcastChannel: undefined,
    fetch: (url: string) => {
      assert.equal(url, '/api/preflight');
      return new Promise<Response>((resolve, reject) => requests.push({ resolve, reject }));
    },
  })) {
    previous.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const { useWorkspacePricingGate: useGate } = await import('../frontend/app/(core)/(workspace)/app/_hooks/useWorkspacePricingGate');
  let options = {
    accountId: 'account-a', accessToken: 'fixture-a', authChecked: true, locale: 'en', memberTier: 'Member', setMemberTier: () => {},
    topUpCopy: {}, selectedEngine: { id: 'seedance-2-0', modes: ['t2v'], modeCaps: {} }, submissionMode: 't2v',
    form: { engineId: 'seedance-2-0', mode: 't2v', durationSec: 5, resolution: '720p', aspectRatio: '16:9', fps: 24, iterations: 1, audio: false, extraInputValues: {} },
    effectiveDurationSec: 5, supportsAudioToggle: false, voiceControlEnabled: false, inputAssets: {},
  } as Options;
  const { useWorkspaceWalletPreflight } = await import('../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceWalletPreflight');
  let wallet!: ReturnType<typeof useWorkspaceWalletPreflight>;
  let current!: ReturnType<typeof useGate>;
  const observed: Array<typeof current> = [];
  function Fixture() {
    current = useGate(options);
    wallet = useWorkspaceWalletPreflight({ workspaceCopy: { wallet: { insufficient: 'Insufficient', insufficientWithAmount: 'Need {amount}' } }, setTopUpModal: current.setTopUpModal, showComposerError: current.showComposerError });
    observed.push(current); return null;
  }
  const root = createRoot(dom.window.document.getElementById('root')!);
  await act(async () => root.render(React.createElement(Fixture)));
  return {
    requests, observed, get wallet() { return wallet; }, get current() { return current; }, get options() { return options; },
    async update(patch: Partial<Options>) { observed.length = 0; options = { ...options, ...patch }; await act(async () => root.render(React.createElement(Fixture))); },
    async tick() { await act(async () => { await new Promise((resolve) => setTimeout(resolve, 230)); }); },
    async respond(index: number, response = { ok: true, total: 125 }) { await act(async () => requests[index].resolve(new Response(JSON.stringify(response)))); },
    async dispose() { await act(async () => root.unmount()); dom.window.close(); for (const [key, descriptor] of previous) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); } },
  };
}
function masked(fixture: Awaited<ReturnType<typeof mount>>) {
  assert.ok(fixture.observed.every(value => value.preflight === null && value.price === null));
}
test('Extend waits for an uploaded source before pricing and revokes the quote when it is removed', async () => {
  const f = await mount();
  try {
    const engine = listFalEngines().find(entry => entry.id === 'wan-3')!.engine;
    await f.update({ selectedEngine: engine, submissionMode: 'extend',
      form: { ...f.options.form!, engineId: engine.id, mode: 'extend' } });
    await f.tick();
    assert.equal(f.requests.length, 0);
    assert.equal(f.current.isPricing, false);
    assert.equal(f.current.preflightError, undefined);
    const source = { id: 'source', fieldId: 'video_url', kind: 'video', name: 'source.mp4',
      type: 'video/mp4', size: 1, previewUrl: 'blob:source', status: 'uploading' } as const;
    await f.update({ inputAssets: { video_url: [source] } });
    await f.tick(); assert.equal(f.requests.length, 0);
    await f.update({ inputAssets: { video_url: [{ ...source, status: 'ready', url: 'https://example.com/source.mp4' }] } });
    await f.tick(); assert.equal(f.requests.length, 1);
    await f.respond(0); assert.equal(f.current.price, 1.25);
    await f.update({ inputAssets: {} });
    masked(f); await f.tick(); assert.equal(f.requests.length, 1);
    assert.equal(f.current.preflightError, undefined);
  } finally { await f.dispose(); }
});
for (const { id, engine } of listFalEngines().filter(entry => entry.modes.some(({ mode }) => mode === 'v2v'))) {
test(`${id}: Modify prices only a ready source and removes the previous quote immediately`, async () => {
  const f = await mount();
  try {
    const form=coerceFormState(engine,'v2v',null);
    const projected=resolveVideoOperationEngine(engine,'v2v',form.operation);
    await f.update({ selectedEngine: { ...projected, modeAvailability: { ...projected.modeAvailability, v2v: { available: true, reason: 'available' } } }, submissionMode: 'v2v',form });
    await f.tick();
    assert.equal(f.requests.length, 0);
    assert.equal(f.current.isPricing, false);
    assert.equal(f.current.preflightError, undefined);
    if(id==='flux-3-draft') {
      await f.update({inputAssets:{video_url:[{kind:'video',name:'upload.mp4',size:1,type:'video/mp4',status:'ready',url:'https://example.com/upload.mp4'}] as never}});
      await f.tick();assert.equal(f.requests.length,0,'an upload cannot supply native Draft authority');
      await f.update({form:{...form,extraInputValues:{source_job_id:'owned-native-draft',source_output_id:'owned-output'}}});
      await f.tick();assert.equal(f.requests.length,1);
      await f.respond(0);assert.equal(f.current.price,1.25);
      await f.update({form});masked(f);await f.tick();assert.equal(f.requests.length,1);
      return;
    }
    const source = { id: 'source', fieldId: 'video_url', kind: 'video', name: 'source.mp4',
      type: 'video/mp4', size: 1, previewUrl: 'blob:source', status: 'uploading' } as const;
    await f.update({ inputAssets: { video_url: [source] } });
    await f.tick(); assert.equal(f.requests.length, 0);
    await f.update({ inputAssets: { video_url: [{ ...source, status: 'ready', url: 'https://example.com/source.mp4' }] } });
    await f.tick(); assert.equal(f.requests.length, 1);
    await f.respond(0); assert.equal(f.current.price, 1.25);
    await f.update({ inputAssets: {} });
    masked(f); await f.tick(); assert.equal(f.requests.length, 1);
    assert.equal(f.current.preflightError, undefined);
  } finally { await f.dispose(); }
});
}

test('H3 Max guides a lone start frame to image-to-video and resumes pricing after either correction', async () => {
  const f = await mount();
  try {
    const engine = listFalEngines().find(entry => entry.id === 'minimax-h3-max')!.engine;
    const frame = {
      id: 'start-frame', fieldId: 'image_url', kind: 'image', name: 'start.png',
      type: 'image/png', size: 1, url: 'https://example.com/start.png',
      previewUrl: 'https://example.com/start.png', status: 'ready',
    } as const;
    const frames = { image_url: [frame] };
    const refForm = coerceFormState(engine, 'ref2v', null);
    await f.update({ locale: 'fr', selectedEngine: engine, submissionMode: 'ref2v', form: refForm, inputAssets: frames });
    assert.match(f.current.referenceModeGuidance ?? '', /Image → vidéo/);
    await f.tick();
    assert.equal(f.requests.length, 0);
    assert.equal(f.current.price, null);

    const reference = { ...frame, id: 'reference', fieldId: 'reference_image_urls' };
    await f.update({ inputAssets: { ...frames, reference_image_urls: [reference] } });
    assert.equal(f.current.referenceModeGuidance, null);
    await f.tick();
    assert.equal(f.requests.length, 1);
    await f.respond(0);
    assert.equal(f.current.price, 1.25);

    await f.update({ inputAssets: frames });
    masked(f);
    await f.tick();
    assert.equal(f.requests.length, 1);
    await f.update({ submissionMode: 'i2v', form: coerceFormState(engine, 'i2v', null) });
    assert.equal(f.current.referenceModeGuidance, null);
    await f.tick();
    assert.equal(f.requests.length, 2);
    await f.respond(1);
    assert.equal(f.current.price, 1.25);
  } finally { await f.dispose(); }
});

test('Edit availability immediately revokes its quote and requests a fresh quote when restored', async () => {
  const f = await mount();
  try {
    const selectedEngine = { ...f.options.selectedEngine!, id: 'seedance-2-5', modeAvailability: { v2v: { available: true, reason: 'available' } } } as Options['selectedEngine'];
    await f.update({ selectedEngine, submissionMode: 'v2v', form: { ...f.options.form!, engineId: 'seedance-2-5', mode: 'v2v' } });
    await f.tick(); await f.respond(0); assert.equal(f.current.price, 1.25);
    await f.update({ selectedEngine: { ...selectedEngine!, modeAvailability: { v2v: { available: false, reason: 'provider_disabled' } } } as Options['selectedEngine'] });
    masked(f); assert.equal(f.current.isPricing, false);
    assert.match(f.current.preflightError ?? '', /unavailable/i);
    await f.tick(); assert.equal(f.requests.length, 1);
    await f.update({ selectedEngine }); masked(f); await f.tick();
    assert.equal(f.requests.length, 2); await f.respond(1); assert.equal(f.current.price, 1.25);
  } finally { await f.dispose(); }
});
for (const mode of ['v2v', 'extend'] as const) {
  test(`${mode} explains an overlong source immediately and requotes after replacement`, async () => {
    const f = await mount();
    try {
      const engine = listFalEngines().find(entry => entry.id === 'seedance-2-0')!.engine;
      const fieldId = mode === 'extend' ? 'extension_source_videos' : 'video_url';
      const clip = { id: 'long', assetId: 'long', fieldId, kind: 'video', status: 'ready', url: 'https://example.com/long.mp4', previewUrl: 'https://example.com/long.mp4', durationSec: 20 } as const;
      await f.update({ locale: 'fr', selectedEngine: engine, submissionMode: mode,
        form: { ...f.options.form!, mode }, inputAssets: { [fieldId]: [clip] } });
      assert.match(f.current.preflightError ?? '', /20/);
      assert.match(f.current.preflightError ?? '', /15/);
      assert.match(f.current.preflightError ?? '', /[Rr]accourcissez/);
      assert.equal(f.current.videoDurationBlocked, true);
      assert.equal(f.current.price, null);
      assert.equal(f.current.isPricing, false);
      await f.tick();
      assert.equal(f.requests.length, 0, 'an invalid source should not request a price');
      await f.update({ inputAssets: { [fieldId]: [{ ...clip, id: 'trimmed', assetId: 'trimmed', url: 'https://example.com/trimmed.mp4', durationSec: 15 }] } });
      assert.equal(f.current.preflightError, undefined);
      assert.equal(f.current.videoDurationBlocked, false);
      assert.equal(f.current.isPricing, true);
      await f.tick(); await f.respond(0);
      assert.equal(f.current.price, 1.25);
    } finally { await f.dispose(); }
  });
}

test('duration guidance follows combined reference limits and disappears when the source is removed', async () => {
  const f = await mount();
  try {
    const engine = listFalEngines().find(entry => entry.id === 'seedance-2-5')!.engine;
    const clip = { id: 'a', assetId: 'a', fieldId: 'extension_source_videos', kind: 'video', status: 'ready', url: 'https://example.com/a.mp4', previewUrl: 'https://example.com/a.mp4', durationSec: 16 } as const;
    await f.update({ locale: 'es', selectedEngine: engine, submissionMode: 'extend', form: { ...f.options.form!, engineId: engine.id, mode: 'extend' },
      inputAssets: { extension_source_videos: [clip, { ...clip, id: 'b', assetId: 'b', url: 'https://example.com/b.mp4' }] } });
    assert.match(f.current.preflightError ?? '', /32/);
    assert.match(f.current.preflightError ?? '', /30,2/);
    assert.match(f.current.preflightError ?? '', /[Rr]ecorta/);
    await f.update({ inputAssets: {} });
    assert.equal(f.current.preflightError, undefined);
  } finally { await f.dispose(); }
});
test('server-verified duration errors explain how to repair clips with missing browser metadata', async () => {
  const f = await mount();
  try {
    await f.update({ locale: 'en', submissionMode: 'v2v' });
    await f.tick();
    await act(async () => f.requests[0].resolve(Response.json({ ok: false, error: {
      code: 'MEDIA_DURATION_UNSUPPORTED', message: 'Each video reference must be between 3 and 10 seconds.',
      field: 'video_url', durationSec: 20, maxDurationSec: 10,
    } })));
    assert.match(f.current.preflightError ?? '', /20/);
    assert.match(f.current.preflightError ?? '', /10/);
    assert.match(f.current.preflightError ?? '', /Trim/);
    assert.equal(f.current.price, null);
    assert.equal(f.current.videoDurationBlocked, true);
    await f.update({ effectiveDurationSec: 6 });
    assert.equal(f.current.videoDurationBlocked, false, 'a different draft must not retain a server rejection');
  } finally { await f.dispose(); }
});
test('the French composer explains a preflight reference-duration rejection before charging', async () => {
  const f = await mount();
  try {
    await f.update({ locale: 'fr', selectedEngine: { ...f.options.selectedEngine!, id: 'seedance-2-5' }, form: { ...f.options.form!, engineId: 'seedance-2-5' } });
    await f.tick();
    await act(async () => f.requests[0].resolve(Response.json({ ok: false, error: {
      code: 'MEDIA_COMBINED_DURATION_EXCEEDED', message: 'Combined video references must be 30.2 seconds or shorter.', field: 'extension_source_videos', durationSec: 44,
    } })));
    assert.equal(f.current.price, null);
    assert.match(f.current.preflightError!, /vidéos de référence/);
    assert.match(f.current.preflightError!, /44/);
    assert.match(f.current.preflightError!, /Aucun crédit.*débité/);
  } finally { await f.dispose(); }
});
test('current draft masks a resolved quote synchronously before debounce and scopes iteration totals', async () => {
  const f = await mount();
  try {
    await f.tick(); await f.respond(0); assert.equal(f.current.price, 1.25);
    await f.update({ form: { ...f.options.form!, iterations: 3 } }); assert.equal(f.current.price, 3.75);
    await f.update({ effectiveDurationSec: 10 }); masked(f); assert.equal(f.current.isPricing, true);
    await f.tick(); await f.respond(f.requests.length - 1, { ok: false, total: 900 });
    assert.equal(f.current.preflight, null); assert.equal(f.current.price, null);
  } finally { await f.dispose(); }
});

test('anonymous draft requests and displays its public quote after auth readiness', async () => {
  const f = await mount();
  try {
    await f.update({ accountId: null, accessToken: null });
    assert.equal(f.current.price, null);
    assert.equal(f.current.isPricing, true);

    await f.tick();
    assert.equal(f.requests.length, 1);
    await f.respond(0, { ok: true, total: 328 });

    assert.equal(f.current.price, 3.28);
    assert.equal(f.current.currency, 'USD');
  } finally { await f.dispose(); }
});

test('engine, inputs and account changes mask every render and superseded responses cannot install', async () => {
  const f = await mount();
  try {
    await f.tick(); await f.respond(0);
    const engine = { ...f.options.selectedEngine!, id: 'veo-3-1' };
    await f.update({ selectedEngine: engine, form: { ...f.options.form!, engineId: engine.id } }); masked(f);
    await f.tick();
    await f.update({ inputAssets: { image_url: [{ id: 'reference', fieldId: 'image_url', kind: 'image', status: 'ready', url: 'https://example.com/original.jpg', previewUrl: 'https://example.com/preview.jpg' } as never] } }); masked(f);
    await f.tick(); await f.respond(1); assert.equal(f.current.price, null);
    await f.respond(2); assert.equal(f.current.price, 1.25);
    await f.update({ accountId: 'account-b', accessToken: 'fixture-b' }); masked(f); assert.equal(f.current.isPricing, true);
    await f.tick(); await f.respond(3); assert.equal(f.current.price, 1.25);
    await f.update({ accountId: null, accessToken: null }); masked(f); assert.equal(f.current.isPricing, true);
    await f.tick(); assert.equal(f.requests.length, 5); await f.respond(4); assert.equal(f.current.price, 1.25);
    await f.update({ accountId: null, accessToken: 'fixture-b', authChecked: false }); masked(f);
    await f.tick(); assert.equal(f.requests.length, 5);
    await f.update({ accountId: 'account-b', authChecked: true }); masked(f); await f.tick(); await f.respond(5);
    await f.update({ form: null }); masked(f); assert.equal(f.current.isPricing, false);
  } finally { await f.dispose(); }
});

test('rapid A to B to A starts a new quote, failures stay empty, and caller errors survive quote completion', async () => {
  const f = await mount();
  try {
    await f.tick(); // A in flight
    await f.update({ effectiveDurationSec: 10 }); masked(f);
    await f.tick(); // B in flight
    await f.update({ effectiveDurationSec: 5 }); masked(f);
    await f.tick(); // new A in flight
    await f.respond(0); assert.equal(f.current.price, null);
    await f.respond(1); assert.equal(f.current.price, null);
    await act(async () => f.requests[2].reject(new Error('Quote unavailable')));
    assert.equal(f.current.price, null); assert.equal(f.current.preflightError, 'Quote unavailable'); assert.equal(f.current.isPricing, false);
    await f.update({ accountId: null, authChecked: false }); masked(f); assert.equal(f.current.preflightError, undefined);
    await f.update({ accountId: 'account-a', authChecked: true }); await f.tick();
    await act(async () => f.current.showComposerError('A prompt is required'));
    await f.respond(3); assert.equal(f.current.price, 1.25); assert.equal(f.current.preflightError, 'A prompt is required');
    await act(async () => f.current.setPreflightError(undefined)); assert.equal(f.current.preflightError, undefined);
    await f.update({ effectiveDurationSec: 10 }); masked(f);
    await f.update({ effectiveDurationSec: 5 }); masked(f);
    await f.tick(); await f.respond(4, { ok: false, total: 125 }); assert.equal(f.current.price, null); assert.equal(f.current.preflight, null);
  } finally { await f.dispose(); }
});

test('semantically equal objects and live iteration changes do not restart a matching quote', async () => {
  const f = await mount();
  try {
    await f.tick(); await f.respond(0);
    await f.update({ form: { ...f.options.form!, iterations: 3 }, selectedEngine: { ...f.options.selectedEngine! }, inputAssets: {} });
    assert.equal(f.current.price, 3.75); await f.tick(); assert.equal(f.requests.length, 1);
    await f.update({ selectedEngine: null }); masked(f); assert.equal(f.current.isPricing, false);
  } finally { await f.dispose(); }
});


test('existing wallet preflight blocks null, failed and invalid quotes before any wallet request', async () => {
  const f = await mount();
  try {
    for (const preflight of [null, { ok: false, total: 125 }, { ok: true }, { ok: true, total: NaN }, { ok: true, total: -1 }]) {
      let accepted: boolean | undefined;
      await act(async () => { accepted = await f.wallet.verifyWalletBalance({ preflight, iterationCount: 1, currencyCode: 'USD' }); });
      assert.equal(accepted, false);
    }
    await f.tick(); await f.respond(0);
    await f.update({ effectiveDurationSec: 10 });
    let accepted: boolean | undefined;
    await act(async () => { accepted = await f.wallet.verifyWalletBalance({ preflight: f.current.preflight, iterationCount: 1, currencyCode: 'USD' }); });
    assert.equal(accepted, false, 'the current recalculation window cannot pass the existing submit preflight');
    await act(async () => { accepted = await f.wallet.verifyWalletBalance({ preflight: { ok: true, total: 0 }, iterationCount: 1, currencyCode: 'USD' }); });
    assert.equal(accepted, true, 'a valid free quote needs no wallet request');
  } finally { await f.dispose(); }
});

test('a previous account response stays masked through logout and reauthentication', async () => {
  const f = await mount();
  try {
    await f.tick();
    await f.update({ accountId: null, accessToken: null }); masked(f);
    await f.respond(0); masked(f);
    await f.update({ accountId: 'account-b', accessToken: 'fixture-b' }); await f.tick();
    await f.update({ accountId: 'account-c', accessToken: 'fixture-c' }); masked(f);
    await f.tick(); await f.respond(1); assert.equal(f.current.preflight, null); assert.equal(f.current.price, null);
    await f.respond(2); assert.equal(f.current.price, 1.25);
  } finally { await f.dispose(); }
});

test('explicit quote retry creates a fresh observation for identical wire input and ignores superseded completion', async () => {
  const dom = new JSDOM('<div id="retry-root"></div>', { url: 'http://localhost/app' });
  const previous = new Map<string, PropertyDescriptor | undefined>();
  const requests: Array<{body: string; resolve: (response: Response) => void; reject: (error: Error) => void}> = [];
  for (const [key, value] of Object.entries({ window:dom.window, document:dom.window.document,navigator:dom.window.navigator, IS_REACT_ACT_ENVIRONMENT:true, fetch:(_url:string, init:RequestInit) => new Promise<Response>((resolve,reject)=>requests.push({body:String(init.body),resolve,reject})) })) {
    previous.set(key,Object.getOwnPropertyDescriptor(globalThis,key));Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
  }
  const {useWorkspacePreflightQuote}=await import('../frontend/app/(core)/(workspace)/app/_hooks/useWorkspacePreflightQuote');
  let quote!: ReturnType<typeof useWorkspacePreflightQuote>;
  const request={engine:'seedance-2-0',mode:'t2v',durationSec:5,fps:24,inputs:{},user:{memberTier:'Member'}} as Parameters<typeof useWorkspacePreflightQuote>[0]['request'];
  function Fixture(){quote=useWorkspacePreflightQuote({request,iterations:1,accessToken:'retry-token',authChecked:true});return null;}
  const root=createRoot(dom.window.document.getElementById('retry-root')!);
  const tick=()=>act(async()=>{await new Promise(resolve=>setTimeout(resolve,230));});
  try {
    await act(async()=>root.render(React.createElement(Fixture)));await tick();
    await act(async()=>requests[0].reject(new Error('Offline')));assert.equal(quote.preflightError,'Offline');
    await act(async()=>quote.retry());assert.equal(quote.price,null);assert.equal(quote.preflightError,undefined);await tick();
    const oldRetry=quote.retry;await act(async()=>quote.retry());await tick();
    await act(async()=>requests[1].resolve(new Response(JSON.stringify({ok:true,total:999}))));assert.equal(quote.price,null);
    await act(async()=>requests[2].resolve(new Response(JSON.stringify({ok:true,total:125}))));assert.equal(quote.price,1.25);
    await act(async()=>oldRetry());assert.equal(quote.price,1.25);await tick();assert.equal(requests.length,3);
    assert.ok(requests.every(entry=>entry.body===requests[0].body));assert.doesNotMatch(requests[0].body,/nonce|retry/);
  } finally {await act(async()=>root.unmount());dom.window.close();for (const [key,descriptor] of previous){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key);}}
});

test('the public storyboard stays viewable without pricing a media ID until Create issues one', async () => {
  const f = await mount();
  try {
    const engine = listFalEngines().find(entry => entry.id === 'happywan')!.engine;
    const field = 'reference_image_urls';
    const { id, src } = storyboardSampleSheet(6, false);
    const url = 'http://localhost' + src;
    const sample = { id, fieldId: field, name: 'Example', kind: 'image' as const,
      type: 'image/webp', size: 0, url, previewUrl: url, status: 'ready' as const };
    await f.update({ selectedEngine: engine, submissionMode: 'ref2v', accountId: null, accessToken: null,
      form: { ...f.options.form!, engineId: engine.id, mode: 'ref2v' }, inputAssets: { [field]: [sample] } });
    await f.tick();
    assert.equal(f.requests.length, 0);
    masked(f);
    assert.equal(f.current.preflightError, undefined);
    assert.equal(f.current.referenceUploadStatus, null, 'the guest is not uploading');
    assert.equal(f.current.referenceModeGuidance, null, 'do not divert a guest to image-to-video');
    await f.update({ accountId: 'owner', accessToken: 'fixture', inputAssets: { [field]: [{ ...sample, status: 'uploading' }] } });
    await f.tick();
    assert.equal(f.requests.length, 0);
    assert.equal(f.current.referenceUploadStatus, 'uploading');
    await f.update({ inputAssets: { [field]: [{ ...sample, id: 'uploaded', assetId: 'owned' }] } });
    await f.tick();
    assert.equal(f.requests.length, 1);
    await f.respond(0);
    assert.equal(f.current.price, 1.25);
    await f.update({ inputAssets: { [field]: [sample] } });
    masked(f);
  } finally { await f.dispose(); }
});
