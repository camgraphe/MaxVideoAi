import assert from 'node:assert/strict';
import test from 'node:test';
import * as React from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { JSDOM } from 'jsdom';
import { useAudioCreationDraft } from '../frontend/app/(core)/(workspace)/app/audio/_hooks/useAudioCreationDraft';
import { useAudioCreationQuote } from '../frontend/app/(core)/(workspace)/app/audio/_hooks/useAudioCreationQuote';
import { audioCreationReusePatch } from '../frontend/app/(core)/(workspace)/app/audio/_lib/audio-creation-reuse';
import { validateAudioGenerateRequest } from '../frontend/src/server/audio/audio-generate-validation';
import { useAudioCreationScope } from '../frontend/app/(core)/(workspace)/app/audio/_hooks/useAudioCreationScope';
import { buildAudioCreationRequest, directedVoiceSelection, portraitVoiceSelection, isAudioDraftReady, newAudioDraft, repairAudioCreationDraft, type AudioCreationIntent } from '../frontend/src/lib/audio-creation';

function environment(fetchImpl?: typeof fetch) {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/app/audio' });
  const globals = { window: dom.window, document: dom.window.document, navigator: dom.window.navigator,
    localStorage: dom.window.localStorage, React, IS_REACT_ACT_ENVIRONMENT: true, ...(fetchImpl ? { fetch: fetchImpl } : {}) };
  const saved = new Map(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  const root = createRoot(dom.window.document.getElementById('root')!);
  return { dom, root, async close() { await act(async () => root.unmount()); dom.window.close(); for (const [key, descriptor] of saved) { if (descriptor) Object.defineProperty(globalThis, key, descriptor); else Reflect.deleteProperty(globalThis, key); } } };
}

test('intent drafts retain references and lyrics across navigation, isolate accounts, and reject late setters', async () => {
  const env = environment();
  let state!: ReturnType<typeof useAudioCreationDraft>;
  function Fixture({ owner, intent }: { owner: string | null; intent: AudioCreationIntent }) { state = useAudioCreationDraft(owner, intent); return null; }
  const render = (owner: string | null, intent: AudioCreationIntent) => act(async () => env.root.render(React.createElement(Fixture, { owner, intent })));
  try {
    await render('a', 'voice');
    await act(async () => state.update({ script: 'Owned script', reference: { url: 'https://fixture.example/original.wav', name: 'Voice' } }));
    const lateUpdate = state.update;
    await render('a', 'song');
    await act(async () => state.update({ lyrics: '[Verse]\nLine one\nLine two' }));
    await render('a', 'voice');
    assert.equal(state.draft.script, 'Owned script');
    assert.equal(state.draft.reference?.url, 'https://fixture.example/original.wav');
    await render('b', 'voice');
    assert.equal(state.draft.script, '');
    assert.equal(state.draft.reference, null);
    await act(async () => lateUpdate({ script: 'Late old account response' }));
    assert.equal(state.draft.script, '');
    await render(null, 'voice');
    assert.equal(state.draft.reference, null);
    await render('a', 'song');
    assert.equal(state.draft.lyrics, '[Verse]\nLine one\nLine two');
    await render('a', 'voice');
    assert.equal(state.draft.script, 'Owned script');
  } finally { await env.close(); }
});

test('long music drafts saved before the model picker hydrate as Lyria Pro', async () => {
  const env = environment();
  let state!: ReturnType<typeof useAudioCreationDraft>;
  function Fixture() { state = useAudioCreationDraft('a', 'music'); return null; }
  try {
    localStorage.setItem('maxvideoai.audio.creation.v1:a', JSON.stringify({
      version: 1,
      drafts: { music: { ...newAudioDraft('music'), durationSec: 120, musicModel: 'clip' } },
    }));
    await act(async () => env.root.render(React.createElement(Fixture)));
    assert.equal(state.draft.durationSec, 120);
    assert.equal(state.draft.musicModel, 'pro');
  } finally { await env.close(); }
});

test('persisted audio drafts repair retired model settings before they can poison a quote', async () => {
  const env = environment();
  let state!: ReturnType<typeof useAudioCreationDraft>;
  function Fixture({ intent }: { intent: AudioCreationIntent }) { state = useAudioCreationDraft('a', intent); return null; }
  try {
    localStorage.setItem('maxvideoai.audio.creation.v1:a', JSON.stringify({
      version: 1,
      drafts: {
        voice: {
          ...newAudioDraft('voice'), script: 'Keep this narration', voiceModel: 'retired-provider', minimaxVoiceId: 'Retired_Voice',
          voice: 'retired_voice', speed: 9, volume: -1, pitch: 24, outputFormat: 'aac', sampleRate: 96000,
          voiceDelivery: 'dramatic', voiceProfile: 'velvet', voiceGender: 'robot', language: 'italian',
        },
        music: {
          ...newAudioDraft('music'), prompt: 'Keep this instrumental direction', durationSec: 120,
          musicModel: 'lyria-2', bpm: 999, mood: 'nostalgic',
        },
        sfx: { ...newAudioDraft('sfx'), prompt: 'Keep this impact', durationSec: 120 },
        ambience: { ...newAudioDraft('ambience'), prompt: 'Keep this room tone', durationSec: 2 },
      },
    }));

    await act(async () => env.root.render(React.createElement(Fixture, { intent: 'voice' })));
    assert.equal(state.draft.script, 'Keep this narration');
    assert.deepEqual({
      voiceModel: state.draft.voiceModel, minimaxVoiceId: state.draft.minimaxVoiceId, voice: state.draft.voice,
      speed: state.draft.speed, volume: state.draft.volume, pitch: state.draft.pitch, outputFormat: state.draft.outputFormat,
      sampleRate: state.draft.sampleRate, voiceDelivery: state.draft.voiceDelivery, voiceProfile: state.draft.voiceProfile,
      voiceGender: state.draft.voiceGender, language: state.draft.language,
    }, {
      voiceModel: 'eleven-v4', minimaxVoiceId: 'English_FriendlyPerson', voice: 'default', speed: 1.06, volume: 1,
      pitch: 0, outputFormat: 'mp3', sampleRate: 24000, voiceDelivery: 'cinematic', voiceProfile: 'balanced',
      voiceGender: 'female', language: 'auto',
    });

    await act(async () => env.root.render(React.createElement(Fixture, { intent: 'music' })));
    assert.deepEqual({ prompt: state.draft.prompt, durationSec: state.draft.durationSec, musicModel: state.draft.musicModel, bpm: state.draft.bpm, mood: state.draft.mood },
      { prompt: 'Keep this instrumental direction', durationSec: 120, musicModel: 'pro', bpm: 110, mood: 'dreamy' });
    await act(async () => env.root.render(React.createElement(Fixture, { intent: 'sfx' })));
    assert.deepEqual({ prompt: state.draft.prompt, durationSec: state.draft.durationSec }, { prompt: 'Keep this impact', durationSec: 8 });
    await act(async () => env.root.render(React.createElement(Fixture, { intent: 'ambience' })));
    assert.deepEqual({ prompt: state.draft.prompt, durationSec: state.draft.durationSec }, { prompt: 'Keep this room tone', durationSec: 60 });

    const repairedCases = [
      { intent: 'music' as const, input: { musicModel: 'clip' as const, durationSec: 15 }, expected: { musicModel: 'clip', durationSec: 30 } },
      { intent: 'music' as const, input: { musicModel: 'pro' as const, durationSec: 50 }, expected: { musicModel: 'pro', durationSec: 30 } },
      { intent: 'music' as const, input: { musicModel: 'pro' as const, durationSec: 120 }, expected: { musicModel: 'pro', durationSec: 120 } },
      { intent: 'sfx' as const, input: { durationSec: 12 }, expected: { durationSec: 8 } },
      { intent: 'ambience' as const, input: { durationSec: 12 }, expected: { durationSec: 60 } },
    ];
    for (const { intent, input, expected } of repairedCases) {
      const repaired = repairAudioCreationDraft(intent, {
        ...newAudioDraft(intent),
        prompt: 'A directly quotable audio idea',
        ...input,
      });
      assert.deepEqual(Object.fromEntries(Object.keys(expected).map(key => [key, repaired[key as keyof typeof repaired]])), expected);
      assert.doesNotThrow(() => validateAudioGenerateRequest(buildAudioCreationRequest(intent, repaired, 'en')));
    }
  } finally { await env.close(); }
});

test('quote errors preserve the route code and message while Retry uses the current payload', async () => {
  const requests: Array<{ body: any; resolve: (response: Response) => void }> = [];
  const env = environment(async (_input, init) => new Promise<Response>(resolve => requests.push({ body: JSON.parse(String(init?.body)), resolve })));
  let state!: ReturnType<typeof useAudioCreationQuote>;
  function Fixture({ prompt }: { prompt: string }) { state = useAudioCreationQuote({ pack: 'music_only', prompt, durationSec: 30, musicModel: 'clip', musicBpm: 110, mood: 'dreamy' }, 'a', true); return null; }
  const render = (prompt: string) => act(async () => env.root.render(React.createElement(Fixture, { prompt })));
  const tick = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 380)); });
  try {
    await render('Warm synths'); await tick();
    await act(async () => requests[0].resolve(new Response(JSON.stringify({ ok: false, error: 'music_model_invalid', message: 'This music quality is no longer available.' }), { status: 400 })));
    assert.deepEqual(state.error, { code: 'music_model_invalid', message: 'This music quality is no longer available.', status: 400 });
    await render('Warm synths with a slower build');
    await act(async () => state.retry()); await tick();
    assert.equal(requests.at(-1)?.body.prompt, 'Warm synths with a slower build');
    await act(async () => requests.at(-1)!.resolve(new Response(JSON.stringify({ ok: true, inputKey: 'current', pricing: { totalCents: 20, currency: 'USD' }, expiresAt: Date.now() + 60_000 }))));
    assert.equal(state.quote?.inputKey, 'current');
  } finally { await env.close(); }
});

test('edited and account-switched quotes cannot be displayed or submitted after late responses', async () => {
  const requests: Array<{ body: any; resolve: (response: Response) => void }> = [];
  const env = environment(async (_input, init) => new Promise<Response>(resolve => requests.push({ body: JSON.parse(String(init?.body)), resolve })));
  let state!: ReturnType<typeof useAudioCreationQuote>;
  function Fixture({ owner, text }: { owner: string; text: string }) { state = useAudioCreationQuote({ pack: 'voice_only', script: text }, owner, true); return null; }
  const render = (owner: string, text: string) => act(async () => env.root.render(React.createElement(Fixture, { owner, text })));
  const tick = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 380)); });
  const respond = (index: number, patch = {}) => act(async () => requests[index].resolve(new Response(JSON.stringify({ ok: true, inputKey: `quote-${index}`, pricing: { totalCents: 20, currency: 'USD' }, expiresAt: Date.now() + 60000, ...patch }))));
  try {
    await render('a', 'First'); await tick();
    await render('a', 'Second');
    assert.equal(state.quote, null);
    await respond(0);
    assert.equal(state.quote, null, 'old quote never becomes usable');
    await tick(); await respond(1);
    assert.equal(state.quote?.inputKey, 'quote-1');
    await render('b', 'Second');
    assert.equal(state.quote, null, 'account transition invalidates synchronously');
    await tick(); await respond(2, { expiresAt: 'invalid' });
    assert.equal(state.quote, null);
    assert.ok(state.error, 'invalid expiry fails closed');
    await act(async () => state.retry()); await tick(); await respond(3, { expiresAt: Date.now() - 1 });
    assert.equal(state.quote, null);
  } finally { await env.close(); }
});

test('intent request binds the actual model behind the human voice choice and reference', () => {
  const draft = newAudioDraft('voice');
  const preset = buildAudioCreationRequest('voice', draft, 'fr');
  assert.equal(preset.voiceModel, 'eleven-v4');
  assert.equal(preset.elevenVoiceId, 'nPczCjzI2devNBz1zQrb');
  const reference = buildAudioCreationRequest('voice', { ...draft, reference: { url: 'https://fixture.example/original.wav', name: 'Reference' } }, 'fr');
  assert.equal(reference.voiceModel, 'seed');
  assert.equal(reference.minimaxVoiceId, undefined);
  assert.equal(reference.voiceSampleUrl, 'https://fixture.example/original.wav');
  assert.equal(buildAudioCreationRequest('music', { ...draft, durationSec: 120, musicModel: 'pro' }, 'fr').musicModel, 'pro');
  assert.equal(buildAudioCreationRequest('music', { ...draft, durationSec: 30, musicModel: 'pro' }, 'fr').musicModel, 'pro');
});

test('expired quote is removed and refreshed without reusing the confirmed amount', async () => {
  let requests = 0;
  const env = environment(async () => { requests++; return new Response(JSON.stringify({ ok: true, inputKey: `quote-${requests}`, pricing: { totalCents: requests * 10, currency: 'USD' }, expiresAt: Date.now() + 120 })); });
  let state!: ReturnType<typeof useAudioCreationQuote>;
  function Fixture() { state = useAudioCreationQuote({ pack: 'voice_only', script: 'Hello' }, 'a', true); return null; }
  try {
    await act(async () => env.root.render(React.createElement(Fixture)));
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 390)); });
    assert.equal(state.quote?.pricing.totalCents, 10);
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 150)); });
    assert.equal(state.quote, null);
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 380)); });
    assert.equal(state.quote?.pricing.totalCents, 20);
  } finally { await env.close(); }
});


test('retired draft updaters stay retired after A → B → A and unmount/recreate', async () => {
  const env = environment();
  let state!: ReturnType<typeof useAudioCreationDraft>;
  const observations: string[] = [];
  function Fixture({ owner }: { owner: string }) { state = useAudioCreationDraft(owner, 'voice'); observations.push(state.draft.script); return null; }
  const render = (owner: string) => act(async () => env.root.render(React.createElement(Fixture, { owner })));
  try {
    await render('a');
    await act(async () => state.update({ script: 'Initial A' }));
    const retired = state.update;
    await render('b');
    observations.length = 0;
    await render('a');
    assert.equal(observations[0], '', 'old observations hidden before hydration effects');
    await act(async () => state.update({ script: 'New A' }));
    await act(async () => retired({ script: 'Late upload under old A' }));
    assert.equal(state.draft.script, 'New A');
    const beforeUnmount = state.update;
    await act(async () => env.root.render(null));
    await render('a');
    await act(async () => state.update({ script: 'Recreated A' }));
    await act(async () => beforeUnmount({ script: 'Late unmounted setter' }));
    assert.equal(state.draft.script, 'Recreated A');
    assert.equal(JSON.parse(localStorage.getItem('maxvideoai.audio.creation.v1:a')!).drafts.voice.script, 'Recreated A');
  } finally { await env.close(); }
});

test('async scope callbacks cannot regain ownership on return to account or remount', async () => {
  const env = environment();
  let scope!: ReturnType<typeof useAudioCreationScope>;
  function Fixture({ owner }: { owner: string }) { scope = useAudioCreationScope(owner); return null; }
  const render = (owner: string) => act(async () => env.root.render(React.createElement(Fixture, { owner })));
  try {
    await render('a'); const first = scope;
    await render('b'); await render('a');
    assert.equal(first.isCurrent(), false); assert.equal(scope.isCurrent(), true);
    const beforeUnmount = scope;
    await act(async () => env.root.render(null)); await render('a');
    assert.equal(beforeUnmount.isCurrent(), false); assert.notEqual(scope, beforeUnmount);
  } finally { await env.close(); }
});

test('late quote and retry from earlier A cannot replace or clear a fresh A quote', async () => {
  const requests: Array<(response: Response) => void> = [];
  const env = environment(async () => new Promise(resolve => requests.push(resolve)));
  let state!: ReturnType<typeof useAudioCreationQuote>;
  function Fixture({ owner }: { owner: string }) { state = useAudioCreationQuote({ pack: 'voice_only', script: 'Same script' }, owner, true); return null; }
  const render = (owner: string) => act(async () => env.root.render(React.createElement(Fixture, { owner })));
  const tick = () => act(async () => { await new Promise(resolve => setTimeout(resolve, 380)); });
  const respond = (index: number) => act(async () => requests[index](new Response(JSON.stringify({ ok: true, inputKey: `quote-${index}`, pricing: { totalCents: 20, currency: 'USD' }, expiresAt: Date.now() + 60000 }))));
  try {
    await render('a'); await tick(); const old = state;
    await render('b'); await render('a'); await tick(); await respond(1);
    assert.equal(state.quote?.inputKey, 'quote-1'); assert.equal(old.isCurrent(), false);
    await respond(0); await act(async () => old.retry());
    assert.equal(state.quote?.inputKey, 'quote-1');
    const beforeUnmount = state;
    await act(async () => env.root.render(null)); await render('a'); await tick(); await respond(2);
    await act(async () => beforeUnmount.retry());
    assert.equal(state.quote?.inputKey, 'quote-2');
  } finally { await env.close(); }
});

test('historical Seed voice settings roundtrip through reuse, draft and validated request', () => {
  const initial = newAudioDraft('voice');
  const patch = audioCreationReusePatch({ pack: 'voice_only', script: 'Hello again', seedAudioOutputFormat: 'wav', seedAudioSampleRate: 48000, voiceDelivery: 'intimate', voiceProfile: 'deep', voiceGender: 'male', seedAudioSpeed: 0.85 }, initial, 'Reference');
  const result = validateAudioGenerateRequest(buildAudioCreationRequest('voice', { ...initial, ...patch }, 'fr'));
  assert.equal(result.voiceModel, 'seed'); assert.equal(result.seedAudioOutputFormat, 'wav'); assert.equal(result.seedAudioSampleRate, 48000);
  assert.equal(result.voiceDelivery, 'intimate'); assert.equal(result.voiceProfile, 'deep'); assert.equal(result.voiceGender, 'male'); assert.equal(result.seedAudioSpeed, 0.85);
  assert.equal(buildAudioCreationRequest('voice', initial, 'fr').seedAudioSampleRate, undefined, 'MiniMax does not receive unsupported Seed options');
});

test('switching voice formats repairs only the incompatible target and keeps historical Seed selectable', async () => {
  const env = environment();
  let state!: ReturnType<typeof useAudioCreationDraft>;
  function Fixture() { state = useAudioCreationDraft('a','voice'); return null; }
  try {
    await act(async () => env.root.render(React.createElement(Fixture)));
    for (const outputFormat of ['pcm','ogg_opus','wav']) {
      const old = { ...newAudioDraft('voice'),voiceModel:'seed' as const, script:'The sky is clear.',outputFormat,sampleRate:24000 };
      await act(async () => state.update(old));
      assert.equal(state.draft.outputFormat,outputFormat);
      assert.equal(state.draft.sampleRate,24000);
      await act(async () => state.update({voiceModel:'eleven-v4'}));
      await act(async () => state.update({voiceModel:'seed-1.5',referenceRequired:true,reference:{url:'https://fixture.invalid/voice.wav',name:'Voice'}}));
      const restored = repairAudioCreationDraft('voice',{...old,voiceModel:'seed-1.5'});
      for (const selected of [state.draft,restored]) {
        assert.equal(selected.outputFormat,outputFormat==='pcm'?'mp3':outputFormat);
        assert.equal(selected.sampleRate,outputFormat==='ogg_opus'?48000:24000);
        const sent=validateAudioGenerateRequest(buildAudioCreationRequest('voice',selected,'fr'));
        assert.equal(sent.seedAudioOutputFormat,selected.outputFormat);
        assert.equal(sent.seedAudioSampleRate,selected.sampleRate);
      }
    }
  } finally { await env.close(); }
});

test('choosing a reference cannot silently quote a different voice if the sample is missing', () => {
  const draft = { ...newAudioDraft('voice'), script: 'Wait for the flare.', voiceModel: 'seed-1.5' as const };
  assert.equal(isAudioDraftReady('voice', draft), true, 'script direction is valid when chosen on purpose');
  const pending = repairAudioCreationDraft('voice', { ...draft, referenceRequired: true });
  assert.equal(isAudioDraftReady('voice', pending), false);
  const withSample = { ...pending, reference: { url: 'https://example.test/clip.mp3', name: 'Voice' } };
  assert.equal(isAudioDraftReady('voice', withSample), true);
  const sent = buildAudioCreationRequest('voice', withSample, 'en');
  assert.equal(sent.voiceSampleUrl, withSample.reference.url);
  assert.ok(!('referenceRequired' in sent));
  const history = audioCreationReusePatch({ pack: 'voice_only', voiceModel: 'eleven-v4', script: 'A new line.' }, pending, 'Sample');
  assert.equal(isAudioDraftReady('voice', { ...pending, ...history }), true);
  const lost = repairAudioCreationDraft('voice', { ...draft, reference: null, referenceRequired: true, voiceModel: 'minimax' });
  assert.equal(isAudioDraftReady('voice', lost), false);
  assert.equal(lost.voiceModel, 'seed-1.5');
});

test('reusing a sample keeps the named voice and its settings available when removing that sample', () => {
  const preferred = {
    ...newAudioDraft('voice'), voiceModel:'eleven-v4-turbo' as const, elevenVoiceId:'Xb7hH8MSUJpSbSDYk0k2',
    elevenStability:0, elevenSimilarityBoost:0.93, voiceBitrateKbps:192, voiceGender:'male', qwenVoice:'Vivian',
  };
  for (const voiceModel of ['qwen3-1.7b','seed-1.5','seed'] as const) {
    const historical = { pack:'voice_only', voiceModel, voiceMode:'clone', script:'Turn left.' };
    for (const voiceSampleUrl of [undefined, '   ', 'https://fixture.example/owned.wav']) {
      const patch = audioCreationReusePatch({ ...historical, refs:{voiceSampleUrl} }, preferred, 'My voice');
      const draft = repairAudioCreationDraft('voice', { ...preferred, ...patch });
      assert.equal(draft.referenceRequired,true);
      assert.equal(isAudioDraftReady('voice',draft),Boolean(voiceSampleUrl?.trim()));
      const sent = buildAudioCreationRequest('voice', draft, 'en');
      assert.equal(sent.voiceModel,voiceModel);
      assert.equal(sent.voiceSampleUrl, voiceSampleUrl?.trim() || undefined);
      for (const key of ['elevenVoiceId','voiceGender','qwenVoice','seedAudioVoice','voiceBitrateKbps']) {
        assert.ok(!(key in sent), key + ' should stay out of reference creation');
      }
      const back = { ...draft, voiceModel:draft.catalogVoiceModel!, reference:null, referenceRequired:false };
      assert.deepEqual(buildAudioCreationRequest('voice',back,'en'),
        buildAudioCreationRequest('voice',{...preferred,script:historical.script},'en'));
      assert.equal(back.voiceGender,preferred.voiceGender);
      assert.equal(back.qwenVoice,preferred.qwenVoice);
    }
  }
});

test('blank pre-upgrade tabs get the two current choices, intentional clears and authored historical versions stay intact', async () => {
  const env = environment();
  let state!: ReturnType<typeof useAudioCreationDraft>;
  function Fixture({intent}:{intent:AudioCreationIntent}) { state=useAudioCreationDraft('existing',intent); return null; }
  const render = (intent:AudioCreationIntent) => act(async () => env.root.render(React.createElement(Fixture,{intent})));
  try {
    localStorage.setItem('maxvideoai.audio.creation.v1:existing',JSON.stringify({ version:1,drafts:{
      song:{prompt:'',lyrics:'',durationSec:30,musicModel:'clip'},
      music:{prompt:'',durationSec:30,musicModel:'clip',bpm:110,mood:'dreamy'},
      sfx:{prompt:'My old effect',durationSec:8},
      ambience:{prompt:'',durationSec:90},
    }}));
    await render('song');
    assert.equal(state.draft.soundModel,'minimax-music-3');
    await render('music');
    assert.equal(state.draft.musicModel,'lyria-3.5');
    await act(async()=>state.update({prompt:'A lively pop trio.'}));
    await act(async()=>state.prepareArrangement('song'));
    await render('song');
    assert.equal(state.draft.prompt,'A lively pop trio.');
    await act(async()=>state.update({prompt:''}));
    await render('music'); await act(async()=>state.prepareArrangement('song'));
    await render('song');
    assert.equal(state.draft.prompt,'','cleared text must not return');
    await render('sfx');
    assert.equal(state.draft.soundModel,undefined);
    assert.equal(state.draft.prompt,'My old effect');
    await render('ambience');
    assert.equal(state.draft.soundModel,undefined);
    assert.equal(state.draft.durationSec,90,'a manual parameter makes a historical draft intentional');
  } finally { await env.close(); }
});

test('a saved voice sample preserves the chosen catalogue bitrate without passing MP3 settings to the reference provider', () => {
  const draft = repairAudioCreationDraft('voice', {
    ...newAudioDraft('voice'), voiceModel: 'seed-1.5', referenceRequired: true, script: 'A new line.',
    reference: { url: 'https://fixture.example/voice.wav', name: 'voice' }, catalogVoiceModel: 'eleven-v4-turbo',
    voiceBitrateKbps: 192,
  });
  assert.equal(draft.voiceBitrateKbps, 192);
  assert.equal(buildAudioCreationRequest('voice', draft, 'en').voiceBitrateKbps, undefined);
  const preset = { ...draft, voiceModel: draft.catalogVoiceModel!, reference: null, referenceRequired: false };
  assert.equal(buildAudioCreationRequest('voice', preset, 'en').voiceBitrateKbps, 192);
  assert.equal(repairAudioCreationDraft('voice', { ...draft, voiceBitrateKbps: 256 }).voiceBitrateKbps, 128);
});

test('composing a voice guides the speaker and returns to the same named tier after reload and a recording', () => {
  const start = { ...newAudioDraft('voice'), script:'Meet me on the bridge.', voiceModel:'eleven-v4-turbo' as const,
    voiceBitrateKbps:192, elevenStability:0.21, elevenSimilarityBoost:0.83 };
  const directed = repairAudioCreationDraft('voice', { ...start, ...directedVoiceSelection(start, 'male') });
  const request = buildAudioCreationRequest('voice',directed,'fr');
  assert.equal(request.voiceModel, 'seed-1.5');
  assert.equal(request.voiceGender, 'male');
  assert.equal(request.elevenVoiceId, undefined);
  assert.equal(request.voiceBitrateKbps, undefined);
  const withRecording = repairAudioCreationDraft('voice',{ ...directed, referenceRequired:true,
    catalogVoiceModel:directed.voiceModel, reference:{ url:'https://fixture.example/voice.wav',name:'A' } });
  assert.equal(buildAudioCreationRequest('voice',withRecording,'fr').voiceGender, undefined);
  const restored = repairAudioCreationDraft('voice',{ ...withRecording, reference:null, referenceRequired:false });
  const named = { ...restored, ...portraitVoiceSelection(restored, start.elevenVoiceId) };
  assert.deepEqual(buildAudioCreationRequest('voice',named,'fr'), buildAudioCreationRequest('voice',start,'fr'));
  assert.equal(portraitVoiceSelection({ ...directed, lastPortrait:{model:'eleven-v4',bitrateKbps:256} },start.elevenVoiceId).voiceBitrateKbps,128);
});
