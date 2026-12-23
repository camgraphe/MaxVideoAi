import assert from 'node:assert/strict';
import test from 'node:test';
import { build } from 'esbuild';
import { JSDOM } from 'jsdom';
import { resolve } from 'node:path';

const bundle = build({
  stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
    import React,{act,useRef,useState} from 'react';
    import{createRoot}from'react-dom/client';
    import{useAudioSourceMediaHandlers}from'./frontend/app/(core)/(workspace)/app/audio/_hooks/useAudioSourceMediaHandlers';
    import{DEFAULT_AUDIO_WORKSPACE_COPY as copy}from'./frontend/app/(core)/(workspace)/app/audio/copy';
    import AudioWorkspace from './frontend/app/(core)/(workspace)/app/audio/AudioWorkspace';
    import { AudioOptionsSection } from './frontend/app/(core)/(workspace)/app/audio/_components/audio-options-section';
    import { useAudioGenerationRunner } from './frontend/app/(core)/(workspace)/app/audio/_hooks/useAudioGenerationRunner';
    import { useAudioActiveJobPolling } from './frontend/app/(core)/(workspace)/app/audio/_hooks/useAudioActiveJobPolling';
    function SoundtrackRunner({prompt}){
      const [activeJob,setActiveJob]=useState(null);
      const [result,setResult]=useState(null);
      const [,setPendingAudioGenerations]=useState([]);
      const [notice,setNotice]=useState(null);
      const {generate,canSubmit}=useAudioGenerationRunner({
        activeJob,setActiveJob,setResult,setNotice,setPendingAudioGenerations,onGeneratedJobId(){},
        userId:'A',canGenerate:true,prompt,pack:'cinematic',locale:'en',copy,
        sourceVideo:{url:'https://fixture.invalid/synthetic.mp4'},showExportToggle:true,exportAudioFile:true,
      });
      useAudioActiveJobPolling({activeJob,setActiveJob,setResult});
      return <button disabled={!canSubmit} onClick={generate} data-job={result?.jobId} data-state={activeJob?.status}>{notice}</button>;
    }
    function SoundtrackOptions() {
      const [music, setMusic] = useState(false);
      const [voice, setVoice] = useState(false);
      return <>
        <button onClick={() => setVoice(true)}>Include voice-over</button>
        <AudioOptionsSection copy={copy} pack={voice ? 'cinematic_voice' : 'cinematic'}
          showMusicToggle musicEnabled={music} onMusicEnabledChange={setMusic}
          showVoiceFields={voice} seedAudioOutputFormatOptions={[]} seedAudioSampleRateOptions={[]}
          seedAudioSpeedOptions={[]} seedAudioVolumeOptions={[]} seedAudioPitchOptions={[]} />
      </>;
    }
    window.IS_REACT_ACT_ENVIRONMENT=true;
    function Fixture({userId}){
      const[voice,setVoiceSample]=useState({url:'/saved.wav',name:'Saved voice'});
      const[busy,setIsUploadingVoice]=useState(false),[notice,setNotice]=useState(null);
      const voiceInputRef=useRef(null),sourceInputRef=useRef(null),manualWorkspaceOverrideRef=useRef(false);
      const handlers=useAudioSourceMediaHandlers({userId,copy,manualWorkspaceOverrideRef,voiceInputRef,sourceInputRef,setIsUploadingVoice,setVoiceSample,setNotice,setGeneratedPickerOpen(){},setIsUploadingSource(){},setResult(){},setSourceVideo(){}});
      return <><input type="file" ref={voiceInputRef} onChange={e=>void handlers.handleVoiceFileSelect(e.target.files)}/><button onClick={handlers.handleClearVoiceSample??(()=>setVoiceSample(null))}>Remove</button><output data-busy={busy}>{voice?.name}</output><aside>{notice}</aside>
        <input id="source" type="file" ref={sourceInputRef} onChange={e=>void handlers.handleSourceFileSelect(e.target.files)}/>
        <button id="clearSource" onClick={handlers.handleClearSourceVideo}>Clear video</button></>;
    }
    const root=createRoot(document.getElementById('root'));
    window.fx={act,renderRunner:prompt=>root.render(<SoundtrackRunner prompt={prompt}/>),render:owner=>root.render(<Fixture key={owner} userId={owner}/>),renderWorkspace:()=>root.render(<AudioWorkspace/>),renderOptions:()=>root.render(<SoundtrackOptions/>),unmount:()=>root.unmount()};
  ` },
  bundle: true, write: false, platform: 'browser', format: 'iife', jsx: 'automatic', tsconfig: 'frontend/tsconfig.json',
  define: { 'process.env.NODE_ENV': '"test"' },
  nodePaths: [resolve('frontend/node_modules')],
  plugins: [{ name: 'session-boundary', setup(builder) {
    builder.onResolve({ filter: /\.module\.css$/ }, () => ({ path:'styles', namespace:'css' }));
    builder.onLoad({ filter: /.*/, namespace:'css' }, () => ({ contents:'export default {};' }));
    const mocks = {
      'next/navigation': `export const useSearchParams=()=>new URLSearchParams();export const usePathname=()=>'/app/audio';export const useRouter=()=>({replace:url=>{window.lastNavigation=url}});`,
      '@/hooks/useRequireAuth': `export const useRequireAuth=()=>({user:{id:'A'},loading:false});`,
      '@/lib/i18n/I18nProvider': `export const useI18n=()=>({locale:'en',t:(_key,fallback)=>fallback});export const useOptionalI18n=useI18n;`,
      '@/components/ui/Button': `import React from 'react';export const ButtonLink=()=>null;export const Button=React.forwardRef((props,ref)=><button ref={ref} {...props}/>);`,
      './AudioLatestRendersRail': `export default()=>null;`,
      './_components/audio-generated-video-picker': `export const AudioGeneratedVideoPickerModal=()=>null;`,
      './_components/audio-workspace-composer-surface': `import React from'react';export const AudioWorkspaceComposerSurface=p=><><input type="file" ref={p.voiceInputRef} onChange={e=>void p.onVoiceFileSelect(e.target.files)}/><button onClick={()=>p.handlePackChange('voice_only')}>Voice</button>
        <button onClick={()=>p.handlePackChange('cinematic_voice')}>With voice</button>
        <button onClick={()=>p.handlePackChange('cinematic')}>Only effects</button>
        <button onClick={()=>p.handlePackChange('music_only')}>Music</button><button onClick={()=>p.handleSelectLatestJob('saved-job')}>History</button><button onClick={()=>p.voiceControls.onChange({voiceModel:'eleven-v4-turbo',elevenVoiceId:'CwhRBWXzGAHq8TQ4Fs17'})}>Roger</button><button onClick={p.onClearVoiceSample}>Clear</button><output data-model={p.voiceControls.selection.voiceModel} data-speaker={p.voiceControls.selection.elevenVoiceId} data-notice={p.notice} data-busy={p.isUploadingVoice} data-pack={p.pack} data-music={p.musicEnabled} data-export-audio={p.exportAudioFile}>{p.voiceSample?.name}</output></>;`,
      './_hooks/useAudioActiveJobPolling': `export const useAudioActiveJobPolling=()=>{};`,
      './useAudioCreationQuote': `export const useAudioCreationQuote=({prompt})=>({isCurrent:()=>true,quote:{inputKey:prompt,pricing:{totalCents:5,currency:'USD'},expiresAt:Date.now()+60000}});`,
      '@/lib/api': `export const runAudioGenerate=body=>window.issue(body);export const getJobStatus=id=>window.read(id);`,
      './_hooks/useAudioGenerationRunner': `export const useAudioGenerationRunner=()=>({generate(){},quote:null,canSubmit:false});`,
      './_hooks/useAudioGeneratedVideos': `export const useAudioGeneratedVideos=()=>({generatedVideos:[],generatedVideosError:null,isGeneratedVideosLoading:false});`,
      './_hooks/useAudioWorkspaceRestoration': `import{useRef}from'react';export const useAudioWorkspaceRestoration=()=>({manualWorkspaceOverrideRef:useRef(false)});`,
    };
    builder.onResolve({ filter: /.*/ }, args => args.path in mocks ? { path: args.path, namespace: 'workspace-fixture' } : undefined);
    builder.onLoad({ filter: /.*/, namespace: 'workspace-fixture' }, args => ({ contents: mocks[args.path], loader: 'tsx', resolveDir: process.cwd() }));
    builder.onResolve({ filter: /^@\/lib\/supabaseClient$/ }, () => ({ path: 'session', namespace: 'fixture' }));
    builder.onLoad({ filter: /.*/, namespace: 'fixture' }, () => ({ contents: 'export const supabase={auth:{getSession:()=>window.getSession()}};' }));
  } }],
}).then(result => result.outputFiles[0].text);

async function fixture() {
  const dom = new JSDOM('<div id="root"></div>', { url: 'http://localhost/app/audio?intent=video', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window as any;
  const requests: Array<{ url: string; init: RequestInit }> = [];
  w.Headers = Headers;
  w.audioSeconds = 10;
  w.liveObjectUrls = 0;
  w.URL.createObjectURL = () => { w.liveObjectUrls++; return 'blob:fixture'; };
  w.URL.revokeObjectURL = () => w.liveObjectUrls--;
  w.Audio = class {
    duration=w.audioSeconds;
    onloadedmetadata=()=>{};
    set src(_url:string) { queueMicrotask(() => this.onloadedmetadata()); }
    removeAttribute() {}
    load() {}
  };
  w.MessageChannel = class {
    port1 = { onmessage() {} };
    port2 = { postMessage: () => setTimeout(() => this.port1.onmessage(), 0) };
  };
  w.sessionStorage.setItem('last-known:user-id', 'A');
  w.getSession = async () => ({ data: { session: { user: { id: 'A' }, access_token: 'token-A' } }, error: null });
  w.fetch = async (url: string, init: RequestInit) => {
    if (url === '/api/legal/reference-rights') {
      assert.ok(['omit','same-origin','include'].includes(init.credentials!));
      return Response.json({ accepted: true, userId: 'A', version: '2026-11-30' });
    }
    requests.push({ url, init });
    if (url === '/api/uploads/video') return Response.json({ ok: true, asset: {
      url: 'https://example.invalid/synthetic.mp4', mediaFacts:{source:'probe',durationSec:8}, name:'Synthetic' } });
    return new Response(JSON.stringify({ ok: true, asset: { url: 'https://example.invalid/uploaded.wav', name: 'Uploaded voice' } }));
  };
  w.eval(await bundle);
  await w.fx.act(async () => w.fx.render('A'));
  return { w, requests,
    async select(video = false) { await w.fx.act(async () => {
      const input = w.document.querySelector(video ? '#source' : 'input');
      Object.defineProperty(input, 'files', { configurable: true, value: [video ? new w.File([], 'mock.mp4', { type:'video/mp4' }) : new w.File(['synthetic'], 'private-A.wav', { type: 'audio/wav' })] });
      input.dispatchEvent(new w.Event('change', { bubbles: true }));
    }); },
    async close() { await w.fx.act(async () => w.fx.unmount()); w.close(); },
  };
}

test('the video soundtrack locks only its active quote and waits for its own terminal status before another paid take', async () => {
  const f = await fixture();
  const { w } = f;
  const attempts: string[] = [];
  let status = { jobId: 'original', status: 'running', progress: 5 };
  let poll: () => void;
  w.setInterval = (callback: () => void) => { poll = callback; return 42; };
  w.issue = async (body: {submissionId: string; expectedQuote: {totalCents: number}}) => {
    attempts.push(body.submissionId);
    if (attempts.length === 1) throw new Error('Temporary interruption');
    return { jobId: 'original', status: 'pending', progress: 0, pricing: body.expectedQuote, outputKind: 'audio' };
  };
  w.read = async () => status;
  const button = () => w.document.querySelector('button');
  const render = async (value: string) => w.fx.act(async () => w.fx.renderRunner(value));
  const click = async () => w.fx.act(async () => button().click());
  try {
    await render('rain');
    await click();
    await click();
    assert.equal(attempts.length, 2);
    assert.ok(attempts[0]);
    assert.equal(attempts[0], attempts[1]);
    assert.equal(button().dataset.state, 'running');
    assert.equal(button().disabled, true);
    await click();
    assert.equal(attempts.length, 2);
    await render('wind');
    assert.equal(button().disabled, false);
    await render('rain');
    assert.equal(button().disabled, true);
    status = { jobId: 'another-take', status: 'completed', progress: 100 };
    await w.fx.act(async () => poll!());
    assert.equal(button().disabled, true);
    assert.equal(button().dataset.job, 'original');
    status = { jobId: 'original', status: 'failed', progress: 0 };
    await w.fx.act(async () => poll!());
    assert.equal(button().dataset.state, 'failed');
    assert.equal(button().disabled, false);
    assert.equal(w.sessionStorage.getItem('maxvideoai.audio.submission.v1:A:rain'), null);
    await click();
    assert.equal(attempts.length, 3);
    assert.notEqual(attempts[2], attempts[1]);
  } finally { await f.close(); }
});

test('the existing soundtrack voice picker uses the owned transport and displays a successful upload', async () => {
  const f = await fixture();
  try {
    await f.select();
    assert.equal(f.requests.length, 1);
    assert.equal(new Headers(f.requests[0].init.headers).get('Authorization'), 'Bearer token-A');
    assert.equal(f.requests[0].init.credentials, 'omit');
    assert.ok(f.requests[0].init.signal);
    assert.equal(f.w.document.querySelector('output').textContent, 'Uploaded voice');
    assert.equal(f.w.document.querySelector('output').dataset.busy, 'false');
  } finally { await f.close(); }
});

test('the soundtrack source uses an account-bound cancellable request', async () => {
  const f = await fixture();
  try {
    await f.select(true);
    assert.equal(f.requests.length, 1);
    const [{ url, init }] = f.requests;
    assert.equal(url, '/api/uploads/video');
    assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer token-A');
    assert.ok(init.signal);
    await f.w.fx.act(async () => f.w.document.querySelector('#clearSource').click());
  } finally { await f.close(); }
});

test('opening Soundtrack a video defaults to synchronized sound effects with a separate audio file', async () => {
  const f = await fixture();
  try {
    await f.w.fx.act(async () => f.w.fx.renderWorkspace());
    const output = f.w.document.querySelector('output');
    assert.equal(output.dataset.pack, 'cinematic');
    assert.equal(output.dataset.music, 'false');
    assert.equal(output.dataset.exportAudio, 'true');
  } finally { await f.close(); }
});

test('the mix validates a new recording before upload, then restores the selected name and tier on clear', async () => {
  const f = await fixture();
  try {
    await f.w.fx.act(async () => f.w.fx.renderWorkspace());
    const click = (name:string) => f.w.fx.act(async () => [...f.w.document.querySelectorAll('button')].find(button => button.textContent === name).click());
    const output = f.w.document.querySelector('output');
    await click('Voice');
    await click('Roger');
    f.w.audioSeconds=1;
    await f.select();
    assert.equal(f.requests.length,0);
    assert.equal(output.dataset.model,'eleven-v4-turbo');
    assert.match(output.dataset.notice,/2.30/);
    f.w.audioSeconds=31;
    await f.select();
    assert.equal(f.requests.length,0);
    f.w.audioSeconds=5;
    await f.select();
    assert.equal(f.requests.length,1);
    assert.equal(output.dataset.model,'seed-1.5');
    assert.equal(output.textContent,'Uploaded voice');
    await click('Clear');
    assert.equal(output.dataset.model,'eleven-v4-turbo');
    assert.equal(output.dataset.speaker,'CwhRBWXzGAHq8TQ4Fs17');
    assert.equal(output.textContent,'');
    assert.equal(f.w.liveObjectUrls,0);
  } finally { await f.close(); }
});

test('turning narration off cancels a replacement and preserves the previous confirmed speaker', async () => {
  const f = await fixture();
  try {
    await f.w.fx.act(async () => f.w.fx.renderWorkspace());
    const click = (name:string) => f.w.fx.act(async () => [...f.w.document.querySelectorAll('button')].find(button => button.textContent === name).click());
    const output = f.w.document.querySelector('output');
    await click('With voice');
    await click('Roger');
    await f.select();
    assert.equal(output.textContent,'Uploaded voice');
    let resolve!: (value:unknown) => void;
    f.w.getSession = () => new Promise(r => { resolve = r; });
    await f.select();
    assert.equal(output.dataset.busy,'true');
    await click('Only effects');
    assert.equal(output.dataset.busy,'false');
    await f.w.fx.act(async () => resolve({ data: { session: { user: { id: 'A' }, access_token: 'token-A' } }, error: null }));
    await click('With voice');
    assert.equal(f.requests.length,1);
    assert.equal(output.textContent,'Uploaded voice');
    assert.equal(output.dataset.model,'seed-1.5');
    await click('Clear');
    assert.equal(output.dataset.model,'eleven-v4-turbo');
  } finally { await f.close(); }
});

test('the soundtrack controls summarize the selected music and voice-over plus the effects exclusions', async () => {
  const f = await fixture();
  try {
    await f.w.fx.act(async () => f.w.fx.renderOptions());
    const contents = () => [...f.w.document.querySelectorAll('[aria-label="Render contents"] li')].map(item => item.textContent);
    assert.deepEqual(contents(), [
      'Synchronized effects', 'Music off', 'No voice-over', 'Source dialogue excluded', 'Singing excluded from effects',
    ]);
    await f.w.fx.act(async () => f.w.document.querySelector('input[type="checkbox"]').click());
    await f.w.fx.act(async () => f.w.document.querySelector('button').click());
    assert.deepEqual(contents(), [
      'Synchronized effects', 'Music on', 'Voice-over added', 'Source dialogue excluded', 'Singing excluded from effects',
    ]);
  } finally { await f.close(); }
});

for (const transition of ['remove', 'account', 'unmount']) test(`soundtrack voice upload cannot dispatch after ${transition} during session lookup`, async () => {
  const f = await fixture();
  let resolve!: (value: unknown) => void;
  f.w.getSession = () => new Promise(r => { resolve = r; });
  try {
    await f.select();
    assert.equal(typeof resolve, 'function', 'the picker must pass owner options and reach session validation');
    if (transition === 'remove') await f.w.fx.act(async () => f.w.document.querySelector('button').click());
    if (transition === 'account') await f.w.fx.act(async () => { f.w.sessionStorage.setItem('last-known:user-id', 'B'); f.w.fx.render('B'); });
    if (transition === 'unmount') await f.w.fx.act(async () => f.w.fx.unmount());
    await f.w.fx.act(async () => resolve({ data: { session: { user: { id: 'A' }, access_token: 'token-A' } }, error: null }));
    assert.deepEqual(f.requests, []);
    if (transition === 'remove') assert.equal(f.w.document.querySelector('output').textContent, '');
    if (transition === 'account') assert.equal(f.w.document.querySelector('output').textContent, 'Saved voice');
  } finally { if (transition !== 'unmount') await f.close(); else f.w.close(); }
});

for (const transition of ['remove', 'account', 'unmount']) test(`soundtrack source selection cannot dispatch after ${transition} during session lookup`, async () => {
  const f = await fixture();
  let resolve!: (value: unknown) => void;
  f.w.getSession = () => new Promise(r => { resolve = r; });
  try {
    await f.select(true);
    assert.equal(typeof resolve, 'function', 'the picker must pass owner options and reach session validation');
    if (transition === 'remove') await f.w.fx.act(async () => f.w.document.querySelector('#clearSource').click());
    if (transition === 'account') await f.w.fx.act(async () => { f.w.sessionStorage.setItem('last-known:user-id', 'B'); f.w.fx.render('B'); });
    if (transition === 'unmount') await f.w.fx.act(async () => f.w.fx.unmount());
    await f.w.fx.act(async () => resolve({ data: { session: { user: { id: 'A' }, access_token: 'token-A' } }, error: null }));
    assert.deepEqual(f.requests, []);
    if (transition === 'account') assert.equal(f.w.document.querySelector('output').textContent, 'Saved voice');
  } finally { if (transition !== 'unmount') await f.close(); else f.w.close(); }
});

for (const transition of ['Music', 'History']) test(`the actual soundtrack workspace retires a pending upload on ${transition}`, async () => {
  const f = await fixture();
  let resolve!: (value: unknown) => void;
  f.w.getSession = () => new Promise(r => { resolve = r; });
  try {
    await f.w.fx.act(async () => f.w.fx.renderWorkspace());
    await f.w.fx.act(async () => [...f.w.document.querySelectorAll('button')].find(button => button.textContent === 'Voice').click());
    await f.select();
    assert.equal(typeof resolve, 'function');
    await f.w.fx.act(async () => [...f.w.document.querySelectorAll('button')].find(button => button.textContent === transition).click());
    await f.w.fx.act(async () => resolve({ data: { session: { user: { id: 'A' }, access_token: 'token-A' } }, error: null }));
    assert.deepEqual(f.requests, [], 'retired intent must not upload the file');
    assert.equal(f.w.document.querySelector('output').textContent, '');
    assert.equal(f.w.document.querySelector('output').dataset.busy, 'false');
    if (transition === 'History') assert.equal(f.w.lastNavigation, '/app/audio?intent=video&job=saved-job');
  } finally { await f.close(); }
});
