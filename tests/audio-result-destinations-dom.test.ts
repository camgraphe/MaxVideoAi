import assert from 'node:assert/strict';
import test from 'node:test';
import { getBaseEngines } from '../frontend/src/lib/engines';
import { consumeMediaHandoff } from '../frontend/lib/media-handoff';
import { mountToolFixture } from './helpers/tool-selection-fixture';

const url = 'https://media.example/original.mp3';
const ref = { type: 'job-output', outputId: 'original', jobId: 'take-1', kind: 'audio' };
const ready = { id: 'original', ref, jobId: ref.jobId, kind: 'audio', url, mime: 'audio/mpeg', status: 'ready',
  size: 12_345, durationSec: 8, accessUrl: 'https://private.example/access?token=private', prompt: 'private' };
const catalog = { ok: true, engines: getBaseEngines().filter(engine =>
  ['ltx-2-5-fast', 'ltx-2-5-pro', 'seedance-2-5'].includes(engine.id)) };

async function mount() {
  const f = await mountToolFixture(`
    import { AudioCreationResults } from './app/(core)/(workspace)/app/audio/_components/AudioCreationResults';
    import { audioCreationCopy } from './app/(core)/(workspace)/app/audio/_lib/audio-creation-copy';
    function App() {
      const result = { jobId: window.job, status: 'completed', audioUrl: '${url}',
        settingsSnapshot: { pack: window.pack, voiceModel: 'qwen3-1.7b', qwenVoice: 'Ryan', script: 'private' } };
      return <AudioCreationResults userId={window.owner} locale="en" lipSyncEnabled={window.lip}
        copy={audioCreationCopy('en')} intent="voice" result={result} pending={0} onNewLine={noop} onReuse={noop} />;
    }`, {
    './audio-take-player.module.css': 'export default {};',
    './audio-creation.module.css': 'export default {};',
    '@/lib/authFetch': 'export const authFetch=(url,init)=>window.fixtureFetch(url,init);',
    '@/lib/supabaseClientLoader': 'export const loadSupabaseClient=async()=>({auth:{getSession:async()=>({data:{session:{user:{id:window.sessionOwner},access_token:"fixture"}}})}});',
    '@/content/feature-flags': 'export const FEATURES={studio:{maxVideoAiEditor:true}};',
    'next/navigation': 'export const useRouter=()=>({push:url=>window.navigations.push(url)});',
    'next/link': "import React from 'react';export default p=>React.createElement('a',{href:p.href},p.children);",
    'next/dynamic': "import React,{lazy,Suspense} from 'react';export default load=>{const Component=lazy(()=>load().then(value=>({default:value})));return props=>React.createElement(Suspense,{fallback:null},React.createElement(Component,props));};",
  }, w => {
    w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
    w.HTMLDialogElement.prototype.close = function () { this.open = false; };
    w.job = 'take-1'; w.owner = w.sessionOwner = 'owner'; w.navigations = []; w.pack = 'voice_only'; w.lip = true;
  });
  const button = (text: string) => Array.from<HTMLButtonElement>(f.w.document.querySelectorAll('button'))
    .find(el => el.textContent?.startsWith(text));
  const showMenu = async () => {
    const trigger = button('Use in a video');
    assert.ok(trigger);
    await f.act(async () => trigger.click());
    assert.ok(f.w.document.querySelector('dialog[open]'));
  };
  const click = async (label: string) => {
    if (!f.w.document.querySelector('dialog[open]')) await showMenu();
    const target = button(label);
    assert.ok(target, label);
    await f.act(async () => target.click());
  };
  return { ...f, button, click, showMenu };
}

for (const [label, mode, engine] of [
  ['Create a video from this audio', 'a2v', 'ltx-2-5-fast'],
  ['Use as a video reference', 'ref2v', 'seedance-2-5'],
  ['Make a character speak', 'lip-sync', null],
] as const) test(`completed speech to ${mode} forwards the original once and never submits a generation`, async () => {
  const f = await mount();
  try {
    assert.equal(f.w.requests.length, 0, 'idle playback cannot touch the library, Studio or the catalog');
    await f.click(label);
    await f.click(label);
    assert.equal(f.w.requests.length, 1);
    assert.match(f.w.requests[0].url, /recent-outputs\?kind=audio&jobId=take-1/);
    assert.equal(f.w.requests[0].init.headers.get('x-maxvideoai-auth-mode'), 'bearer');
    await f.respond(f.w.requests[0], { ok: true, outputs: [ready] });
    if (engine) {
      assert.equal(f.w.requests[1].url, '/api/engines');
      await f.respond(f.w.requests[1], catalog);
    }
    assert.equal(f.w.navigations.length, 1);
    const target = new URL(f.w.navigations[0], 'https://example.invalid');
    assert.equal(target.pathname, engine ? '/app' : '/app/tools/lip-sync');
    assert.equal(target.searchParams.get('engine'), engine);
    assert.equal(target.searchParams.get('mode'), engine ? mode : null);
    assert.doesNotMatch(target.search, /private|https|mp3/);
    const token = target.searchParams.get('media')!;
    const dest = engine ? 'video' : 'lip-sync';
    const original = consumeMediaHandoff(f.w.sessionStorage, 'owner', dest, token);
    assert.equal(original?.url, url);
    assert.deepEqual(original?.ref, ref);
    assert.doesNotMatch(JSON.stringify(original), /private/);
    assert.equal(consumeMediaHandoff(f.w.sessionStorage, 'owner', dest, token), null);
    assert.equal(f.w.requests.length, engine ? 2 : 1);
    assert.ok(f.w.requests.every((r: any) => (r.init.method ?? 'GET') === 'GET'));
  } finally { await f.close(); }
});

test('long takes disclose the limit and re-check the source after the user chooses the excerpt path', async () => {
  const f = await mount();
  try {
    const outputs = [{ ...ready, durationSec: 32 }];
    await f.click('Create a video');
    await f.respond(f.w.requests[0], { ok: true, outputs });
    await f.respond(f.w.requests[1], catalog);
    assert.match(f.w.document.body.textContent, /20 s max/);
    assert.equal(f.w.navigations.length, 0);
    assert.equal(f.w.sessionStorage.length, 0);
    await f.click('Choose an excerpt');
    await f.respond(f.w.requests[2], { ok: true, outputs });
    await f.respond(f.w.requests[3], catalog);
    assert.match(f.w.navigations[0], /engine=ltx-2-5-fast&mode=a2v/);
    assert.equal(JSON.parse(f.w.sessionStorage.getItem('maxvideoai:media-handoff:v1')).asset.durationSec, 32);
  } finally { await f.close(); }
});

test('only enabled speech can open lip sync. Late jobs, stale accounts and unavailable models cannot navigate', async () => {
  const f = await mount();
  try {
    f.w.lip = false; await f.render(); await f.showMenu();
    assert.equal(f.button('Make a character speak'), undefined);
    f.w.lip = true; f.w.pack = 'sfx_only'; await f.render();
    assert.equal(f.button('Make a character speak'), undefined);
    await f.click('Create a video');
    f.w.job = 'other-take'; await f.render();
    assert.equal(f.w.requests[0].init.signal.aborted, true);
    await f.respond(f.w.requests[0], { ok: true, outputs: [ready] });
    assert.equal(f.w.requests.length, 1);
    f.w.job = 'take-1'; await f.render();
    await f.click('Create a video');
    await f.respond(f.w.requests[1], { ok: true, outputs: [ready] });
    f.w.owner = 'other-account'; await f.render();
    assert.equal(f.w.requests[2].init.signal.aborted, true);
    await f.respond(f.w.requests[2], catalog);
    await f.click('Create a video');
    assert.equal(f.w.requests.length, 3, 'mismatched session cannot read the previous user’s audio');
    f.w.owner = 'owner'; await f.render();
    await f.click('Create a video');
    await f.respond(f.w.requests[3], { ok: true, outputs: [ready] });
    await f.respond(f.w.requests[4], { ...catalog, degraded: true });
    assert.match(f.w.document.querySelector('[role=alert]').textContent, /No available video model/);
    assert.equal(f.w.navigations.length, 0);
    assert.equal(f.w.sessionStorage.length, 0);
  } finally { await f.close(); }
});

test('closing the video choices retires an in-flight handoff without losing the take', async () => {
  const f = await mount();
  try {
    assert.equal(f.w.document.querySelector('dialog'), null);
    await f.showMenu();
    assert.equal(f.w.requests.length, 0);
    await f.click('Use as a video reference');
    assert.equal(f.w.requests.length, 1);
    await f.act(async () => f.w.document.querySelector('dialog').dispatchEvent(new f.w.Event('cancel')));
    assert.equal(f.w.requests[0].init.signal.aborted, true);
    assert.equal(f.w.document.querySelector('dialog'), null);
    await f.respond(f.w.requests[0], {ok:true,outputs:[ready]});
    assert.equal(f.w.requests.length, 1);
    assert.equal(f.w.navigations.length, 0);
    assert.ok(f.w.document.querySelector('audio'));
  } finally { await f.close(); }
});
