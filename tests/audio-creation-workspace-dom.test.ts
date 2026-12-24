import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import { build } from 'esbuild';
import * as React from 'react';
import { act } from 'react';
import { JSDOM } from 'jsdom';
import { newAudioDraft } from '../frontend/src/lib/audio-creation';

const require = createRequire(import.meta.url);
const frontendRequire = createRequire(resolve('frontend/package.json'));
const mocks: Record<string, string> = {
  'next/navigation': `import {useSyncExternalStore} from 'react';const subscribe=fn=>{window.addEventListener('popstate',fn);window.addEventListener('audio-history',fn);return()=>{window.removeEventListener('popstate',fn);window.removeEventListener('audio-history',fn)}};export const useSearchParams=()=>new URLSearchParams(useSyncExternalStore(subscribe,()=>window.location.search));export const usePathname=()=>'/app/audio'; const router={replace(){throw Error('Unexpected RSC navigation')},push(){throw Error('Unexpected RSC navigation')}};export const useRouter=()=>router;`,
  './AudioWorkspace': `export default ()=>null;`,
  'next/dynamic': `export default ()=>()=>null;`,
  '@/hooks/useRequireAuth': `export const useRequireAuth=()=>({user:{id:globalThis.audioReview.owner}});`,
  '@/lib/i18n/I18nProvider': `export const useI18n=()=>({locale:'en'});`,
  '@/lib/api': `export const runAudioGenerate=body=>new Promise((resolve,reject)=>globalThis.audioReview.runs.push({body,resolve,reject}));export const useInfiniteJobs=()=>({stableJobs:[{jobId:'old-job',prompt:'Restore previous job',createdAt:'2026-09-08',status:'completed',audioUrl:'https://fixture.example/old-job.mp3',engineLabel:'MMAudio V2',pricing:{currency:'USD',totalCents:5}}],mutate:()=>{globalThis.audioReview.refreshes++},isLoading:false});`,
  '../_lib/audio-workspace-helpers': `export const fetchJobDetail=()=>new Promise(resolve=>globalThis.audioReview.restores.push(resolve));`,
  './_lib/audio-workspace-helpers': `export const uploadAsset=()=>new Promise(resolve=>globalThis.audioReview.uploads.push(resolve));export const fetchJobDetail=()=>new Promise(resolve=>globalThis.audioReview.restores.push(resolve));`,
};

test('actual workspace handles local intent history and retires stale asynchronous responses', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'audio-workspace-test-'));
  const output = join(directory, 'workspace.cjs');
  const compiled = await build({ entryPoints: [resolve('frontend/app/(core)/(workspace)/app/audio/AudioCreationWorkspace.tsx')], outfile: output, bundle: true, write: false, platform: 'node', format: 'cjs', jsx: 'automatic', tsconfig: 'frontend/tsconfig.json', packages: 'external', loader: { '.css': 'empty', '.module.css': 'empty' }, plugins: [{name:'audio-fixture',setup(builder) {
    builder.onResolve({filter:/.*/}, args => {
      if (args.path in mocks) return { path: args.path, namespace: 'fixture' };
      if (args.path === 'react' || args.path.startsWith('react/')) return { path: require.resolve(args.path), external: true };
      // The bundle lives in /tmp, outside pnpm's package resolution tree.
      if (!args.path.startsWith('.') && !args.path.startsWith('/') && !args.path.startsWith('@/')) {
        return { path: frontendRequire.resolve(args.path), external: true };
      }
      return undefined;
    });
    builder.onLoad({filter:/.*/,namespace:'fixture'},args=>({contents:mocks[args.path],loader:'js'}));
  }}] });
  await writeFile(output, compiled.outputFiles[0].contents);
  const dom = new JSDOM('<div id="root"></div>', {url:'http://localhost/app/audio'});
  dom.window.HTMLMediaElement.prototype.pause = () => {};
  dom.window.HTMLMediaElement.prototype.load = () => {};
  const nativePush = dom.window.history.pushState.bind(dom.window.history);
  dom.window.history.pushState = (data, unused, url) => {
    nativePush(data, unused, url);
    // Model Next's native history subscription; the browser integration is verified separately.
    dom.window.dispatchEvent(new dom.window.Event('audio-history'));
  };
  const nativeReplace = dom.window.history.replaceState.bind(dom.window.history);
  dom.window.history.replaceState = (data, unused, url) => {
    nativeReplace(data, unused, url);
    dom.window.dispatchEvent(new dom.window.Event('audio-history'));
  };
  let quoteResponse: 'normal' | 'provider' | 'higher' | 'same' | 'missing' = 'normal';
  const review = { owner:'a', runs:[] as any[], uploads:[] as any[], restores:[] as any[], refreshes:0 };
  const globals = { window:dom.window, document:dom.window.document, navigator:dom.window.navigator, localStorage:dom.window.localStorage, sessionStorage:dom.window.sessionStorage, CustomEvent:dom.window.CustomEvent, React, IS_REACT_ACT_ENVIRONMENT:true, audioReview:review,
    Audio: class { duration=1; onloadedmetadata=()=>{}; onerror=()=>{}; set src(_value:string) {queueMicrotask(()=>this.onloadedmetadata())} removeAttribute(){} load(){} },
    fetch: async () => {
      quotes++;
      return quoteResponse === 'provider'
      ? new Response(JSON.stringify({ok:false,error:'audio_provider_unavailable',message:'Provider internals'}),{status:503})
      : new Response(JSON.stringify({ok:true,inputKey:'same-config',expiresAt:Date.now()+60000,pricing:{currency:'USD',totalCents:20},
        comparison:quoteResponse === 'same' ? {currency:'USD',totalCents:20} : quoteResponse === 'higher' ? {currency:'USD',totalCents:30} : quoteResponse === 'missing' ? null : undefined}));
    },
  };
  const saved = new Map(Object.keys(globals).map(key=>[key,Object.getOwnPropertyDescriptor(globalThis,key)]));
  for(const [key,value] of Object.entries(globals))Object.defineProperty(globalThis,key,{configurable:true,writable:true,value});
  // React detects native input support when the renderer loads. Install JSDOM first.
  const {createRoot} = frontendRequire('react-dom/client') as typeof import('react-dom/client');
  const Workspace = require(output).default;
  const root = createRoot(dom.window.document.getElementById('root')!);
  const render = (owner:string) => act(async()=>{review.owner=owner;root.render(React.createElement(Workspace));});
  const tick = () => act(async()=>{await new Promise(resolve=>setTimeout(resolve,390));});
  const click = (text:string) => act(async()=>{const button=[...dom.window.document.querySelectorAll('button')].find(button=>button.textContent?.startsWith(text));assert.ok(button,text);button.click();});
  const generateResult = (id:string) => ({ok:true,jobId:id,status:'completed',audioUrl:`https://fixture.example/${id}.mp3`,durationSec:1,providers:{},pricing:{currency:'USD',totalCents:20}});
  let quotes=0;
  let notifications=0;dom.window.addEventListener('jobs:status',()=>notifications++);
  try {
    localStorage.setItem('maxvideoai.audio.creation.v1:a',JSON.stringify({version:1,drafts:{
      voice:{...newAudioDraft('voice'),script:'Voice draft'},
      sfx:{...newAudioDraft('sfx'),prompt:'An electric click'},
      ambience:{...newAudioDraft('ambience'),soundModel:undefined,prompt:'Gentle rain'},
    }}));
    dom.window.history.replaceState(null,'','?intent=voice&job=linked-job&reuse=1&context=studio');
    await render('a');await tick();
    assert.equal(dom.window.document.querySelector('section audio')?.getAttribute('src'),'/api/audio/media/old-job?kind=audio','recent completed audio is directly playable with compact controls');
    const linkedRestore=review.restores.at(-1);
    const intent = () => dom.window.document.querySelector('main')?.getAttribute('data-audio-creation');
    const choose = (name:string) => act(async()=>{
      const button=[...dom.window.document.querySelectorAll('nav button')].find(button=>button.textContent?.includes(name));
      assert.ok(button,name);button.click();
    });
    const generateButton = () => [...dom.window.document.querySelectorAll('button')].find(button=>button.textContent?.startsWith('Generate'))!;
    await choose('Sound effects');
    assert.equal(intent(),'sfx','selection and editor change without waiting for a server response');
    assert.equal(dom.window.document.querySelector('textarea')?.value,'An electric click');
    assert.equal(dom.window.document.querySelector('textarea')?.maxLength, 450);
    const soundtrack = dom.window.document.querySelector('a[href="/app/audio?intent=video"]');
    assert.match(soundtrack?.textContent ?? '', /Synchronize with a video/);
    assert.equal(dom.window.location.search,'?intent=sfx&context=studio','manual choice retires job/reuse while preserving unrelated context');
    assert.ok(generateButton().disabled,'old voice quote is invalidated immediately');
    await act(async()=>linkedRestore({jobId:'linked-job',status:'completed',audioUrl:'https://fixture.example/stale.mp3',settingsSnapshot:{pack:'voice_only',script:'Wrong restoration'}}));
    assert.equal(dom.window.document.querySelector('aside > article audio'),null,'retired query-job callback cannot change current result');
    await choose('Ambiences');
    assert.equal(dom.window.document.querySelector('select')?.value,'','saved pre-upgrade ambience keeps its original route');
    await choose('Sound effects');
    assert.equal(intent(),'sfx');
    const traverse = (direction:'back'|'forward') => act(async()=>{
      await new Promise<void>(resolve=>{dom.window.addEventListener('popstate',()=>resolve(),{once:true});dom.window.history[direction]();});
    });
    await traverse('back');assert.equal(intent(),'ambience');
    await traverse('back');assert.equal(intent(),'sfx');
    await traverse('back');assert.equal(intent(),'voice');
    assert.equal(new URLSearchParams(dom.window.location.search).get('job'),'linked-job');
    assert.equal(dom.window.document.querySelector('textarea')?.value,'Voice draft');
    await traverse('forward');assert.equal(intent(),'sfx');
    const prompt = () => dom.window.document.querySelector<HTMLTextAreaElement>('#audio-creation-text')!.value;
    const oneTimer = () => {
      assert.equal(dom.window.document.querySelectorAll('input[type=range][aria-label*=uration],input[type=range][aria-label*=length]').length,1);
      assert.equal([...dom.window.document.querySelectorAll('button')].some(el=>/^\d+ s$/.test(el.textContent??'')),false);
    };
    oneTimer();
    await click('Impact');await click('Metal');await click('Close');
    assert.match(prompt(),/An electric click.*isolated impact.*metallic.*microphone/s);
    await click('Wood');assert.doesNotMatch(prompt(),/metallic/);
    await choose('Music');oneTimer();
    assert.equal(dom.window.document.querySelectorAll('nav button').length,4);
    await click('Pop');await click('Under speech');
    const style = prompt();
    await click('With vocals');assert.equal(intent(),'song');oneTimer();
    assert.equal(prompt(),style);
    assert.ok(generateButton().disabled,'the user needs to add lyrics first');
    await click('Duet');assert.match(prompt(),/singers/);
    const lyrics = dom.window.document.querySelector<HTMLTextAreaElement>('#audio-creation-lyrics')!;
    await act(async()=>{
      Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype,'value')!.set!.call(lyrics,'Stay with me');
      lyrics.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
    });
    await click('Instrumental');assert.equal(intent(),'music');
    assert.equal(prompt(),style);
    assert.equal(dom.window.document.querySelector('#audio-creation-lyrics'),null);
    await click('With vocals');
    await choose('Ambiences');oneTimer();await click('Forest');await click('Night');
    assert.match(prompt(),/Gentle rain.*trees.*night/s);
    await choose('Music');
    assert.equal(intent(),'song');
    assert.equal(dom.window.document.querySelector<HTMLTextAreaElement>('#audio-creation-lyrics')?.value,'Stay with me');
    assert.match(prompt(),/singers/);
    assert.equal(review.runs.length,0,'no helper, switch or restore submits a paid job');
    await act(async()=>root.render(null));
    for (const [pack, target] of [['music_only','music'],['song','song'],['ambience_only','ambience'],['sfx_only','sfx'],['cinematic_voice','video']]) {
      dom.window.history.replaceState(null,'','?job=media-take&context=library');
      const count = review.restores.length;
      await render('a');
      await act(async()=>review.restores.at(-1)({jobId:'media-take',surface:'audio',status:'completed',settingsSnapshot:{pack,prompt:'Unrelated media draft'}}));
      const params = new URLSearchParams(dom.window.location.search);
      assert.equal(params.get('intent'),target);
      assert.equal(params.get('context'),'library');
      assert.equal(params.get('job'),'media-take');
      if (target !== 'video') {
        assert.equal(intent(),target);
        assert.notEqual(prompt(),'Unrelated media draft','opening a job must not overwrite live writing');
      }
      assert.equal(review.restores.length,count+1,'normalizing a media deep link must not refetch the same job');
      await act(async()=>root.render(null));
    }
    dom.window.history.replaceState(null,'','?intent=voice');
    const longScript = 'That night, we took the last train. '.repeat(60).trim();
    localStorage.setItem('maxvideoai.audio.creation.v1:a',JSON.stringify({version:1,drafts:{voice:{
      ...newAudioDraft('voice'),voiceModel:'seed',script:longScript,
    }}}));
    const beforeLongScript = quotes;
    await render('a'); await tick();
    const languages = dom.window.document.querySelectorAll('select[aria-label="Language"] option');
    assert.deepEqual(Array.from(languages).map(option=>option.textContent),['Auto-detect','English','French','Spanish','German']);
    const longField = dom.window.document.querySelector<HTMLTextAreaElement>('#audio-creation-text')!;
    assert.equal(longField.value,longScript,'keep the complete legacy draft');
    assert.equal(longField.getAttribute('aria-invalid'),'true');
    assert.equal(quotes,beforeLongScript);
    assert.ok(generateButton().disabled);
    assert.match(dom.window.document.body.textContent!,/Shorten the script/);
    const counter = dom.window.document.querySelector('[data-composer-prompt-count]')!;
    const budget = Number(counter.textContent?.split('/')[1]);
    assert.ok(budget > 1700 && budget < 2048);
    await act(async()=>{
      Object.getOwnPropertyDescriptor(dom.window.HTMLTextAreaElement.prototype,'value')!.set!.call(longField,'😀'.repeat(budget));
      longField.dispatchEvent(new dom.window.Event('input',{bubbles:true}));
    });
    await tick();
    assert.equal(counter.textContent,budget+'/'+budget);
    assert.notEqual(longField.getAttribute('aria-invalid'),'true');
    assert.equal(quotes,beforeLongScript+1);
    assert.equal(generateButton().disabled,false);
    await act(async()=>root.render(null));
    dom.window.history.replaceState(null,'','?job=missing&reuse=1');
    localStorage.setItem('maxvideoai.audio.creation.v1:a',JSON.stringify({version:1,drafts:{voice:{
      ...newAudioDraft('voice'),voiceModel:'eleven-v4-turbo',elevenVoiceId:'Xb7hH8MSUJpSbSDYk0k2',script:'Old draft',
    }}}));
    const previousQuotes = quotes;
    await render('a');
    await tick();
    await act(async()=>review.restores.at(-1)({jobId:'missing',surface:'audio',status:'completed',
      settingsSnapshot:{pack:'voice_only',voiceMode:'clone',voiceModel:'seed-1.5',script:'Read with my recording.'}}));
    await tick();
    assert.equal(intent(),'voice');
    assert.equal(prompt(),'Read with my recording.');
    assert.equal(new URLSearchParams(dom.window.location.search).has('reuse'),false,'a reload cannot overwrite a new line with the old script');
    assert.equal(quotes,previousQuotes,'do not quote the previous draft while resolving a take, or a replacement for a missing recording');
    assert.ok(generateButton().disabled);
    assert.match(dom.window.document.body.textContent!,/Add a sample/);
    const back = dom.window.document.querySelector<HTMLButtonElement>('button[aria-label="Back to voices"]');
    assert.ok(back);
    await act(async()=>back.click());
    assert.match(dom.window.document.body.textContent!,/Alice/);
    await tick();
    assert.equal(generateButton().disabled,false);
    assert.equal(review.runs.length,0);
    await act(async()=>root.render(null));
    dom.window.history.replaceState(null,'','/app/audio');
    localStorage.setItem('maxvideoai.audio.creation.v1:a',JSON.stringify({version:1,drafts:{voice:{
      ...newAudioDraft('voice'),voiceModel:'qwen3-1.7b',qwenVoice:'Vivian',script:'The first take',
    }}}));
    await render('a'); await tick();
    await click('Generate');
    await act(async()=>review.runs.at(-1).resolve(generateResult('same-speaker')));
    const count = review.runs.length;
    assert.equal(dom.window.document.querySelector('aside > article strong')?.textContent,'Vivian');
    assert.ok(dom.window.document.querySelector('button[aria-label="New line with this voice"]'));
    await click('New line');
    assert.equal(dom.window.document.querySelector('textarea')?.value,'');
    assert.equal(dom.window.document.activeElement, dom.window.document.querySelector('textarea'));
    assert.equal((dom.window.document.querySelector('select[aria-label=Voice]') as HTMLSelectElement).value,'Vivian');
    assert.ok(generateButton().disabled);
    assert.equal(review.runs.length,count);
    await act(async()=>root.render(null));
    localStorage.setItem('maxvideoai.audio.creation.v1:a',JSON.stringify({ version:1,drafts:{voice:{...newAudioDraft('voice'),script:'Keep these words.'}} }));
    quoteResponse = 'provider';
    await render('a'); await tick();
    assert.ok(generateButton().disabled);
    assert.doesNotMatch(dom.window.document.body.textContent!, /Provider internals|audio_provider_unavailable/);
    assert.match(dom.window.document.body.textContent!, /This option is unavailable/);
    quoteResponse = 'higher';
    await click('Retry'); await tick();
    assert.equal(generateButton().disabled, false);
    assert.match(dom.window.document.body.textContent!, /Alternative/);
    assert.equal(dom.window.document.querySelector('textarea')?.value,'Keep these words.');
    await act(async()=>root.render(null));
    quoteResponse = 'same';
    await render('a'); await tick();
    const tied = dom.window.document.querySelector('[role=group][aria-label=Rendering]')!;
    assert.match(tied.textContent!,/Alternative/);
    assert.match(tied.textContent!,/Same price/);
    assert.doesNotMatch(tied.textContent!,/Economy|0[.]20/);
    assert.match(generateButton().textContent!,/0[.]20/);
    await click('Alternative'); await tick();
    assert.equal(tied.querySelector('button[aria-pressed=true]')?.textContent,'Alternative');
    assert.doesNotMatch(tied.textContent!,/Economy/);
    assert.equal(review.runs.length,count);
    await click('Quality'); await tick();
    await act(async()=>root.render(null));
    quoteResponse = 'missing';
    await render('a'); await tick();
    const eco = Array.from(dom.window.document.querySelectorAll('button')).find(b => b.textContent?.startsWith('Economy'));
    assert.ok(eco?.disabled);
    assert.equal(generateButton().disabled, false, 'a failed comparison cannot block the selected offer');
    assert.equal(review.runs.length,count,'repricing must never submit the draft');
    await act(async()=>root.render(null));
    quoteResponse = 'normal';
    localStorage.setItem('maxvideoai.audio.creation.v1:a',JSON.stringify({version:1,drafts:{voice:{...newAudioDraft('voice'),script:'Back in a minute.'}}}));
    await render('a'); await tick();
    await click('Generate');
    const interrupted = review.runs.at(-1);
    const attempt = interrupted.body.submissionId;
    await act(async()=>interrupted.reject(new Error('Lost response')));
    await tick();
    await click('Generate');
    const recovering = review.runs.at(-1);
    assert.notEqual(interrupted,recovering);
    assert.equal(recovering.body.submissionId,attempt);
    const accepted = { ...generateResult('in-progress'), status:'pending', audioUrl:null };
    await act(async()=>recovering.resolve(accepted));
    const key = 'maxvideoai.audio.submission.v1:a:same-config';
    assert.equal(sessionStorage.getItem(key),attempt,'pending is an acknowledgement, not a new attempt');
    assert.ok(generateButton().disabled,'disable the same quote while observing its active take');
    const sent = review.runs.length;
    await click('Generate');
    assert.equal(review.runs.length,sent);
    await act(async()=>root.render(null));
    await render('a'); await tick();
    await click('Generate');
    assert.equal(review.runs.at(-1).body.submissionId,attempt,'reload cannot charge a second take');
    await act(async()=>review.runs.at(-1).resolve(accepted));
    const previousReads = review.restores.length;
    await act(async()=>{await new Promise(resolve=>setTimeout(resolve,5100));});
    assert.equal(review.restores.length,previousReads+1);
    await act(async()=>review.restores.at(-1)(generateResult('in-progress')));
    assert.equal(sessionStorage.getItem(key),null);
    assert.equal(generateButton().disabled,false);
    await click('Generate');
    assert.notEqual(review.runs.at(-1).body.submissionId,attempt,'a deliberate new take is available after completion');
    await act(async()=>review.runs.at(-1).resolve(generateResult('next-take')));
    await act(async()=>root.render(null));
    await render('a'); await tick();
    await click('Generate');
    const beforeRejection = review.runs.length;
    await act(async()=>review.runs.at(-1).resolve({ ...generateResult('rejected'), status:'failed', audioUrl:null,
      failureCode:'voice_request_rejected', paymentStatus:'refunded_wallet' }));
    assert.match(dom.window.document.body.textContent!, /voice request was rejected.*returned to your wallet/i);
    assert.equal(review.runs.length, beforeRejection);
    await act(async()=>root.render(null));
    for(const transition of ['roundtrip','remount']) {
      localStorage.setItem('maxvideoai.audio.creation.v1:a',JSON.stringify({version:1,drafts:{voice:{...newAudioDraft('voice'),script:'An owned script'}}}));
      await render('a');await tick();
      await click('Generate');const oldRun=review.runs.at(-1);
      await act(async()=>{ const select=dom.window.document.querySelector('select[aria-label=Model]') as HTMLSelectElement; select.value='seed'; select.dispatchEvent(new dom.window.Event('change',{bubbles:true})); });
      await act(async()=>{const input=dom.window.document.querySelector('input[type=file]')!;Object.defineProperty(input,'files',{configurable:true,value:[new File(['audio'],'reference.wav',{type:'audio/wav'})]});input.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
      assert.ok(review.uploads.length);const oldUpload=review.uploads.at(-1);
      await click('Restore previous job');const oldRestore=review.restores.at(-1);
      if(transition==='roundtrip')await render('b');else await act(async()=>root.render(null));
      await render('a');await tick();
      assert.equal(dom.window.document.querySelector('aside > article audio'),null,'no retired result or reference displayed');
      await click('Generate');const currentRun=review.runs.at(-1);assert.notEqual(currentRun,oldRun);
      await act(async()=>currentRun.resolve(generateResult('current-'+transition)));
      const notificationsBefore=notifications;
      await act(async()=>{oldRun.resolve(generateResult('retired'));oldUpload({url:'https://fixture.example/retired.wav',name:'Retired reference'});oldRestore(generateResult('retired-job'));});
      assert.equal(notifications,notificationsBefore,'retired run cannot announce into current history');
      assert.equal(dom.window.document.querySelector('aside > article audio')?.getAttribute('src'),`/api/audio/media/current-${transition}?kind=audio`);
      assert.equal(JSON.parse(localStorage.getItem('maxvideoai.audio.creation.v1:a')!).drafts.voice.reference,null,'late upload cannot overwrite fresh draft');
      await act(async()=>root.render(null));
    }
  } finally {
    await act(async()=>root.unmount());dom.window.close();for(const [key,descriptor]of saved){if(descriptor)Object.defineProperty(globalThis,key,descriptor);else Reflect.deleteProperty(globalThis,key)}await rm(directory,{recursive:true,force:true});
  }
});
