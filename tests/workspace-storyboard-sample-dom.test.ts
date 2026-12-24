import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { createElement, act, StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { useWorkspaceStoryboardSample } from '../frontend/app/(core)/(workspace)/app/_hooks/useWorkspaceStoryboardSample';
import type { ReferenceAsset } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-assets';
import { storyboardSampleSheet } from '../frontend/lib/storyboard-sample-sheet';
import { listFalEngines } from '../frontend/src/config/falEngines';

const engine = listFalEngines().find(row => row.id === 'happywan')!.engine;
const sheet = storyboardSampleSheet(6, false);
const fieldId = 'reference_image_urls';
const url = 'http://localhost' + sheet.src;
const example: ReferenceAsset = { id: sheet.id, fieldId, name: 'High Tide', url, previewUrl: url, status: 'ready',
  kind: 'image', size: 0, type: 'image/webp', width: sheet.width, height: sheet.height };
type Inputs = Parameters<typeof useWorkspaceStoryboardSample>[0];

async function mount() {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/app' });
  const globals = new Map<string, PropertyDescriptor | undefined>();
  const pending: { src: string; options: RequestInit; resolve: (value: Response) => void }[] = [];
  const uploads: Parameters<Inputs['handleAssetAdd']>[] = [];
  for (const [key, value] of Object.entries({
    window: dom.window, document: dom.window.document, IS_REACT_ACT_ENVIRONMENT: true,
    fetch: (src: string, options: RequestInit) => new Promise<Response>(resolve => pending.push({ src, options, resolve })),
  })) {
    globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  let asset: ReferenceAsset | null;
  let set: Inputs['setInputAssets'];
  let accountScope = 'anon';
  let active = true;
  const valid = () => active;
  function Fixture() {
    const [inputAssets, setInputAssets] = useState<Inputs['inputAssets']>({ [fieldId]: [null, example] });
    set = setInputAssets;
    asset = inputAssets[fieldId][1];
    useWorkspaceStoryboardSample({ accountScope, inputAssets, setInputAssets, inputSchema: engine.inputSchema, valid, locale: 'fr',
      handleAssetAdd(...args) { uploads.push(args); return true; } });
    return null;
  }
  const root = createRoot(dom.window.document.getElementById('root')!);
  const render = () => root.render(createElement(StrictMode, {}, createElement(Fixture)));
  await act(async () => { render(); });
  return {
    pending, uploads, get asset() { return asset; },
    async login() { accountScope = 'owner'; await act(async () => { render(); }); },
    async replace(value: ReferenceAsset) { await act(async () => { set({ [fieldId]: [null, value] }); }); },
    retire() { active = false; },
    async respond(index: number, body: string, type = 'image/webp') {
      await act(async () => pending[index].resolve(new Response(body, { headers: { 'Content-Type': type } })));
    },
    async dispose() {
      await act(async () => root.unmount());
      dom.window.close();
      for (const [key, value] of globals) {
        if (value) Object.defineProperty(globalThis, key, value);
        else Reflect.deleteProperty(globalThis, key);
      }
    },
  };
}

test('High Tide uses the expected file and same input slot only after sign-in', async () => {
  const f = await mount();
  try {
    assert.equal(f.pending.length, 0);
    assert.equal(f.asset, example);
    await f.login();
    assert.equal(f.pending.length, 1);
    assert.equal(f.pending[0].src, sheet.src);
    assert.equal(f.pending[0].options.mode, 'same-origin');
    assert.equal(f.pending[0].options.redirect, 'error');
    assert.equal(f.asset?.status, 'uploading');
    await f.respond(0, 'original');
    assert.equal(f.uploads.length, 1);
    const [field, file, index, size] = f.uploads[0];
    assert.equal(field.id, fieldId);
    assert.equal(index, 1);
    assert.equal(file.name, 'high-tide.webp');
    assert.equal(file.type, 'image/webp');
    assert.equal(await file.text(), 'original');
    assert.deepEqual(size, { width: sheet.width, height: sheet.height });
  } finally { await f.dispose(); }
});

test('a replaced slot or retired account cannot complete the example upload', async () => {
  const f = await mount();
  try {
    await f.login();
    const uploaded = { ...example, assetId: 'already-owned' };
    await f.replace(uploaded);
    assert.equal(f.pending[0].options.signal?.aborted, true);
    await f.respond(0, 'original');
    assert.equal(f.asset, uploaded);
    await f.replace({ ...example, url: 'https://other.invalid' + sheet.src });
    await f.replace({ ...example, storyboardJobId: 'other' });
    await f.replace({ ...example, id: 'public-high-tide-8-landscape' });
    assert.equal(f.pending.length, 1);
    await f.replace(example);
    f.retire();
    await f.respond(1, 'source');
    assert.equal(f.uploads.length, 0);
  } finally { await f.dispose(); }
});

test('an invalid sample response fails in the same slot and does not proceed to upload', async () => {
  const f = await mount();
  try {
    await f.login();
    await f.respond(0, '<html>', 'text/html');
    assert.equal(f.asset?.status, 'error');
    assert.match(f.asset?.error ?? '', /Remplace la référence/);
    await f.replace(example);
    await f.respond(1, '');
    assert.equal(f.asset?.status, 'error');
    assert.equal(f.uploads.length, 0);
  } finally { await f.dispose(); }
});
