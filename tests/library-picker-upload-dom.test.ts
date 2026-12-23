import assert from 'node:assert/strict';
import test from 'node:test';
import { bundleClientFlow, createClientFlowDom } from './helpers/client-flow-dom';

const bundle = bundleClientFlow(`
  import React,{act} from 'react';
  import {createRoot} from 'react-dom/client';
  import {AssetLibraryModal} from './components/library/AssetLibraryModal';
  const root=createRoot(document.getElementById('root'));
  window.IS_REACT_ACT_ENVIRONMENT=true;
  window.fx={act,render:owner=>root.render(<AssetLibraryModal fieldLabel="Source" ownerId={owner}
    assetType={window.kind} source="upload" assets={[]} onSelect={asset=>{window.selected.push(asset)}}/>),
    unmount:()=>root.unmount()};
`, {
  '@/lib/i18n/I18nProvider': 'export const useI18n=()=>({locale:"en",t:(_,fallback)=>fallback});',
  '@/components/library/AssetLibraryBrowser': 'export const AssetLibraryBrowser=()=>null;',
  '@/lib/client-image-upload': 'export const prepareImageFileForUpload=async file=>file;',
  '@/lib/authFetch': 'export const authFetch=(input,init)=>window.upload(input,init);',
  '@/lib/supabaseClientLoader': 'export const loadSupabaseClient=async()=>({auth:{getSession:async()=>({data:{session:{user:{id:"A"},access_token:"test-only"}}})}});',
});

for (const kind of ['image','video'] as const) {
  test(`immediate ${kind} import retains exact originals, posters and owner access, retiring old selections`, async () => {
    const dom = createClientFlowDom('/app/library');
    const w = dom.window as any;
    const assetId = 'ma_' + 'c'.repeat(32);
    const ref = { type: 'asset', kind, assetId };
    const asset = {
      id: 'legacy', assetId, ref, url: 'https://storage.example/source.' + (kind === 'image' ? 'png' : 'mp4'),
      thumbUrl: 'https://storage.example/cover.webp', readAccessOwnerId: 'A', readAccessRef: ref,
      accessUrl: 'https://storage.example/signed-original', thumbnailAccessUrl: 'https://storage.example/signed-cover',
      readAccessRevision: 'exact', mediaFacts: { source: 'probe', width: 900, height: 500 },
    };
    w.kind = kind;
    w.selected = [];
    let release!: () => void;
    let pending = false;
    const requests: RequestInit[] = [];
    w.upload = async (_url: string, init: RequestInit) => {
      requests.push(init);
      if (pending) await new Promise<void>(resolve => { release = resolve; });
      return { ok: true, json: async () => ({ ok: true, asset }) };
    };
    w.eval(await bundle);
    const send = async () => {
      const field = w.document.querySelector('input[type=file]');
      const file = new w.File(['file'], 'upload', { type: kind === 'image' ? 'image/png' : 'video/mp4' });
      Object.defineProperty(field, 'files', { configurable: true, value: [file] });
      await w.fx.act(async () => { field.dispatchEvent(new w.Event('change', { bubbles: true })); });
    };
    try {
      await w.fx.act(async () => w.fx.render('A'));
      await send();
      assert.equal(w.selected.length, 1);
      const result = JSON.parse(JSON.stringify(w.selected[0]));
      for (const [field, value] of Object.entries(asset)) assert.deepEqual(result[field], value, field);
      assert.equal(requests[0].headers instanceof Headers && requests[0].headers.get('Authorization'), 'Bearer test-only');
      pending = true;
      await send();
      assert.equal(requests.length, 2);
      await w.fx.act(async () => w.fx.render('B'));
      await w.fx.act(async () => w.fx.render('A'));
      await w.fx.act(async () => release());
      assert.equal(w.selected.length, 1, 'a retired response never selects into a new account session');
    } finally { await w.fx.act(async () => w.fx.unmount()); dom.window.close(); }
  });
}
