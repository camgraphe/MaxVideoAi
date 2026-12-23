import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAudioCreationRequest, newAudioDraft, repairAudioCreationDraft } from '../frontend/src/lib/audio-creation';
import { buildAudioVendorCostFacts, type AudioVoiceModel } from '../frontend/src/lib/audio-generation';
import { audioCreationReusePatch } from '../frontend/app/(core)/(workspace)/app/audio/_lib/audio-creation-reuse';
import { validateAudioGenerateRequest } from '../frontend/src/server/audio/audio-generate-validation';
import { buildInitialAudioSettingsSnapshot } from '../frontend/src/server/audio/audio-generate-snapshots';
import { generateReferenceSpeech } from '../frontend/src/server/audio/providers/reference-speech';
import { generateMinimaxVoiceTrack, generateElevenVoiceTrack, generateAmbienceTrack, generateSongTrack } from '../frontend/src/server/audio/providers/standalone';
import { generateMusicTrack } from '../frontend/src/server/audio/providers/music';
import { generateSoundDesignTrack } from '../frontend/src/server/audio/providers/sound-design';
import { listAudioCapabilities, isAudioRunCapabilityAvailable } from '../frontend/src/server/agent-api/audio-capabilities';
import { prepareAudioGenerationInputSchema } from '../frontend/src/server/mcp/tools/prepare-audio-generation';
import { normalizeAudioGenerationRequest } from '../frontend/src/server/agent-api/audio-normalization';
import { readMobileAudioCatalog } from '../frontend/src/server/mobile/audio-catalog';
import { studioAudioCapabilityDetails } from '../frontend/src/server/studio/conversation-capabilities';
import { seedVoicePrompt } from '../frontend/src/lib/audio-seed-prompt';
import { buildSeedAudioVoiceInput } from '../frontend/src/server/audio/providers/voice-tracks';
import { prepareAudioRun, validateNewAudioRequest } from '../frontend/src/server/audio/prepare-audio';
import { inspectVoiceSample } from '../frontend/src/server/audio/voice-sample';

const catalog = listAudioCapabilities({ FAL_KEY: 'fixture' });
const sample = 'https://fixture.example/owned.wav';
const grant = 'https://fixture.example/read?private=1';
const clip = { url: 'https://fixture.example/sound.mp3' };
const voice = (voiceModel: AudioVoiceModel) => validateAudioGenerateRequest({pack:'voice_only',voiceModel,script:'a'.repeat(1000),language:'english'});

test('Audio availability uses the same direct, override and marketplace Fal accounts as queue submission', () => {
  const direct = listAudioCapabilities({ FAL_API_KEY: '  ', FAL_DIRECT_KEY: 'direct-test-only' });
  assert.equal(direct.revision, catalog.revision);
  assert.equal(listAudioCapabilities({ FAL_API_KEY: 'override-test-only' }).revision, catalog.revision);
  assert.equal(listAudioCapabilities({ FAL_DIRECT_KEY: '  ' }).revision, listAudioCapabilities({}).revision);
  assert.ok(isAudioRunCapabilityAvailable(direct, voice('seed-1.5')));
  assert.doesNotMatch(JSON.stringify(direct), /direct-test-only/);
});

test('direct speech catalog, controls, pricing and actual endpoint agree', async () => {
  const cases = [
    ['minimax-2.8-hd','fal-ai/minimax/speech-2.8-hd',10],
    ['minimax-2.8-turbo','fal-ai/minimax/speech-2.8-turbo',6],
    ['eleven-v4-turbo','elevenlabs/tts/eleven-v4-turbo',4],
    ['qwen3-1.7b','fal-ai/qwen-3-tts/text-to-speech/1.7b',9],
    ['seed-1.5','bytedance/seed-audio-1.5/text-to-audio',15],
  ] as const;
  const details = studioAudioCapabilityDetails(catalog,'audio-voice-only');
  assert.ok(details?.surface==='audio');
  const mobile = readMobileAudioCatalog(catalog,true).modes.find(m=>m.mode==='voice_only')!;
  const mobileScript = mobile.variants.find(v=>v.settings.voiceModel==='seed')!.controls.find(p=>p.key==='script')!;
  const studioScript = details.modes[0].variants.find(v=>v.settings.voiceModel==='seed')!.parameters.find(p=>p.key==='script')!;
  assert.deepEqual(mobileScript.scriptGuide, {
    maxPromptChars: 2048,
    scriptCharsAtDefaults: seedVoicePrompt({ script:'', hasSample:false }).limit,
    scriptCharsWithSampleAtDefaults: seedVoicePrompt({ script:'', hasSample:true }).limit,
  });
  assert.deepEqual(studioScript.scriptGuide, mobileScript.scriptGuide);
  for (const [model,endpoint,cents] of cases) {
    const input = voice(model);
    assert.ok(isAudioRunCapabilityAvailable(catalog,input));
    const facts = buildAudioVendorCostFacts({...input,durationSec:60});
    assert.equal(facts.vendorSubtotalCents,cents);
    assert.equal(facts.components[0].model,endpoint);
    assert.equal(details.modes[0].variants.find(v=>v.settings.voiceModel===model)?.models[0].id,endpoint);
    assert.ok(mobile.variants.some(v=>v.settings.voiceModel===model && v.available));
    const calls: string[] = [];
    const subscribe = async (id:string, payload:Record<string,unknown>) => {
      calls.push(id);
      if (model.startsWith('minimax')) {
        assert.equal(payload.prompt,input.script);
        assert.equal(payload.text,undefined);
        assert.equal(payload.output_format,'url');
      } else if (model==='eleven-v4-turbo') assert.equal(payload.voice,input.elevenVoiceId);
      else if (model==='qwen3-1.7b') assert.equal(payload.voice,'Ryan');
      else assert.ok(!('voice' in payload));
      return {data:{audio:clip}};
    };
    if (model.startsWith('minimax')) await generateMinimaxVoiceTrack(input,subscribe);
    else if (model==='eleven-v4-turbo') await generateElevenVoiceTrack(input,subscribe);
    else await generateReferenceSpeech(input,null,subscribe);
    assert.deepEqual(calls,[endpoint]);
  }
});

test('voice settings survive Audio draft repair, snapshot, reuse and MCP normalization', () => {
  for (const voiceModel of ['seed-1.5','qwen3-1.7b','minimax-2.8-hd','eleven-v4-turbo'] as const) {
    const initial = newAudioDraft('voice');
    const draft = repairAudioCreationDraft('voice',{...initial, voiceModel, script:'Turn left.', language:'english',
      elevenStability:0,minimaxVoiceId:'Wise_Woman',qwenVoice:'Aiden',reference:voiceModel==='seed-1.5'?{name:'sample',url:sample}:null});
    const body = buildAudioCreationRequest('voice',draft,'fr');
    const normalized = validateAudioGenerateRequest(body);
    const snapshot = buildInitialAudioSettingsSnapshot({normalized,durationSec:4,sourceJobId:null,sourceVideoUrl:null});
    const next = {...initial,...audioCreationReusePatch(snapshot,initial,'sample'),script:'Now turn right.'};
    const request = buildAudioCreationRequest('voice',next,'fr');
    assert.deepEqual(request,{...body,script:'Now turn right.'});
    const {pack,voiceSampleUrl,...settings} = request;
    const parsed = prepareAudioGenerationInputSchema.parse({surface:'audio',engineId:'audio-voice-only',mode:pack,
      settings,references:voiceSampleUrl?[{role:'voice_sample',asset:{kind:'audio',type:'asset',assetId:'ma_'+'a'.repeat(32)}}]:[]});
    const canonical = normalizeAudioGenerationRequest({...parsed,prompt:'',schemaVersion:1,outputCount:1});
    assert.equal(canonical.settings.voiceModel,voiceModel);
    assert.equal(canonical.settings.script,next.script);
    assert.doesNotMatch(JSON.stringify(canonical),/fixture.example/);
  }
});

for (const voiceGender of ['female', 'male', 'neutral'] as const) {
  test(`the ${voiceGender} direction applies to a new speaker and never overrides a recording`, async () => {
    const draft = { ...newAudioDraft('voice'), script:'Come closer.', voiceModel:'seed-1.5' as const,
      voiceGender, voiceProfile:'warm', voiceDelivery:'intimate' };
    const directed = buildAudioCreationRequest('voice', draft, 'en');
    assert.equal(directed.voiceGender,voiceGender);
    const referenced = buildAudioCreationRequest('voice', { ...draft, reference:{name:'Sample',url:sample} }, 'en');
    assert.equal(referenced.voiceGender,undefined,'sample does not send an implicit speaker type to Milo or generation');
    for (const [body,source] of [[directed,null],[referenced,grant]] as const) {
      const normalized = validateAudioGenerateRequest(body);
      const snapshot = buildInitialAudioSettingsSnapshot({ normalized, durationSec: 4, sourceJobId:null, sourceVideoUrl:null });
      assert.equal(snapshot.voiceGender, source ? null : voiceGender);
      await generateReferenceSpeech(normalized,source,async (_id,input) => {
        const prompt = String(input.prompt);
        assert.match(prompt,/intimate delivery, warm tone/);
        if (source) {
          assert.match(prompt,/Match the speaker/);
          assert.deepEqual(input.audio_urls,[source]);
          assert.doesNotMatch(prompt,/One (female|male|neutral) speaker/);
        } else {
          assert.equal(prompt.split('\n')[0], `One ${voiceGender} speaker.`);
          assert.equal(input.audio_urls,undefined);
        }
        return {data:{audio:clip}};
      });
    }
  });
}

test('Qwen encoding is scoped to one take. Seed 1.5 receives a direct sample. No retry or preset fallback', async () => {
  const body = {pack:'voice_only',script:'Turn left.',voiceSampleUrl:sample,language:'english'};
  const qwen = validateAudioGenerateRequest({...body,voiceModel:'qwen3-1.7b'});
  const calls:string[] = [];
  const result = await generateReferenceSpeech(qwen,grant,async (id,input) => {
    calls.push(id);
    if (calls.length===1) {
      assert.equal(input.audio_url,grant);
      return {data:{speaker_embedding:{url:'https://fixture.example/private.safetensors'}}};
    }
    assert.equal(input.speaker_voice_embedding_file_url,'https://fixture.example/private.safetensors');
    assert.equal(input.voice,undefined);
    assert.equal(input.language,'English');
    return {data:{audio:clip}};
  });
  assert.deepEqual(calls,['fal-ai/qwen-3-tts/clone-voice/1.7b','fal-ai/qwen-3-tts/text-to-speech/1.7b']);
  assert.doesNotMatch(JSON.stringify(result),/private/);
  let attempts=0;
  await assert.rejects(generateReferenceSpeech(qwen,grant,async()=>{attempts++;return {data:{audio:clip}};}));
  assert.equal(attempts,1);
  await generateReferenceSpeech(validateAudioGenerateRequest({...body,voiceModel:'seed-1.5'}),grant,async(id,input)=>{
    assert.equal(id,'bytedance/seed-audio-1.5/text-to-audio');
    assert.deepEqual(input.audio_urls,[grant]);
    assert.match(String(input.prompt),/english[\s\S]*Turn left\./);
    return {data:{audio:clip}};
  });
  await assert.rejects(inspectVoiceSample('https://unowned.example/audio.wav','owner'),{code:'voice_sample_invalid'});
  assert.throws(()=>validateAudioGenerateRequest({...body,voiceModel:'qwen3-1.7b',qwenVoice:'Ryan'}));
  assert.throws(()=>validateAudioGenerateRequest({...body,voiceModel:'minimax-2.8-hd'}));
  assert.throws(()=>validateAudioGenerateRequest({...body,voiceModel:'seed-1.5',seedAudioVoice:'default'}));
  assert.throws(()=>validateAudioGenerateRequest({...body,voiceModel:'seed-1.5',seedAudioOutputFormat:'pcm'}));
  assert.throws(()=>validateAudioGenerateRequest({...body,voiceModel:'qwen3-1.7b',voiceSampleUrl:' '}));
});

test('music, song, ambience, synchronized stereo each call the quoted route once', async () => {
  const calls:string[]=[];
  const subscribe=async(id:string,input:Record<string,unknown>)=>{
    calls.push(id);
    if (id.startsWith('mirelo')) {
      assert.equal(input.num_samples,1);
      assert.equal(input.preserve_speech,false);
      return {data:{audio:[clip]}};
    }
    if (id!=='google/lyria-3.5') assert.equal(input.duration,60);
    return {data:{audio:clip}};
  };
  const shared={durationSec:60,prompt:'Suspenseful strings',mood:'dark' as const,intensity:'standard' as const};
  await generateSongTrack({...shared,lyrics:'[Verse]\nKeep going',soundModel:'minimax-music-3'},subscribe);
  await generateAmbienceTrack({...shared,soundModel:'stable-audio-3'},subscribe);
  await generateMusicTrack({...shared,musicModel:'lyria-3.5'},{subscribe});
  await generateSoundDesignTrack({...shared,durationSec:8,model:'mirelo-ai/sfx2.1/video-to-audio',sourceVideoUrl:'fixture'},{subscribe});
  const facts = [
    buildAudioVendorCostFacts({pack:'song',durationSec:60,soundModel:'minimax-music-3'}),
    buildAudioVendorCostFacts({pack:'ambience_only',durationSec:60,soundModel:'stable-audio-3'}),
    buildAudioVendorCostFacts({pack:'music_only',durationSec:60,musicModel:'lyria-3.5'}),
    buildAudioVendorCostFacts({pack:'cinematic',durationSec:8,soundModel:'mirelo-2.1',musicEnabled:false}),
  ];
  assert.deepEqual(facts.map(f=>f.vendorSubtotalCents),[12,3.76,10,16]);
  assert.deepEqual(calls,facts.map(f=>f.components[0].model));
  assert.throws(()=>validateAudioGenerateRequest({...shared,pack:'song',soundModel:'minimax-music-3',lyrics:'[Verse] Lost words'}));
});

test('the MP3 dial affects the requested file, not delivery, voice identity or model pricing', async () => {
  for (const [voiceModel, rates] of [
    ['eleven-v4', [32,64,96,128,192]], ['eleven-v4-turbo',[32,64,96,128,192]],
    ['minimax',[32,64,128,256]], ['minimax-2.8-hd',[32,64,128,256]], ['minimax-2.8-turbo',[32,64,128,256]],
  ] as const) {
    for (const voiceBitrateKbps of rates) {
      const draft = repairAudioCreationDraft('voice', { ...newAudioDraft('voice'), script:'Never leave a friend behind.', voiceModel, voiceBitrateKbps });
      const { pack, ...settings } = buildAudioCreationRequest('voice', draft, 'fr');
      const parsed = prepareAudioGenerationInputSchema.parse({ surface:'audio', engineId:'audio-voice-only', mode:pack, settings, references:[] });
      const canonical = normalizeAudioGenerationRequest({ ...parsed, prompt:'', schemaVersion:1, outputCount:1 });
      const normalized = validateAudioGenerateRequest({ pack, ...canonical.settings });
      const previous = validateAudioGenerateRequest({ pack, ...settings, voiceBitrateKbps:undefined });
      assert.deepEqual(buildAudioVendorCostFacts({...normalized,durationSec:7}),buildAudioVendorCostFacts({...previous,durationSec:7}));
      const snapshot = buildInitialAudioSettingsSnapshot({ normalized, durationSec: 7, sourceJobId:null, sourceVideoUrl:null });
      const restored = audioCreationReusePatch(snapshot, newAudioDraft('voice'), 'sample');
      assert.equal(restored.voiceBitrateKbps, voiceBitrateKbps);
      const eleven = voiceModel.startsWith('eleven');
      let calls = 0;
      await (eleven ? generateElevenVoiceTrack : generateMinimaxVoiceTrack)(normalized, async (_id, payload) => {
        calls++;
        if (eleven) assert.equal(payload.output_format, 'mp3_44100_' + voiceBitrateKbps);
        else assert.equal((payload.audio_setting as {bitrate?:number}).bitrate ?? 128000, voiceBitrateKbps * 1000);
        return { data: { audio: clip } };
      });
      assert.equal(calls, 1);
    }
  }
  for(const [voiceModel, value] of [['seed',128],['qwen3-1.7b',128],['eleven-v4',256],['minimax-2.8-hd',96],['minimax',-1],['eleven-v4','128']] as const)
    assert.throws(() => validateAudioGenerateRequest({pack:'voice_only',voiceModel,script:'Take one.',voiceBitrateKbps:value as number}),
      {code:'voice_bitrate_invalid'});
});

test('Seed 1.0 counts the exact directed prompt for new quotes and preserves accepted historical inputs', async () => {
  for (const hasSample of [true, false]) {
    for (const language of ['auto','english'] as const) {
      const options = { language, locale:' fr ', voiceDelivery:'intimate', voiceProfile:'deep' } as const;
      const { limit } = seedVoicePrompt({ ...options, script:'', hasSample });
      const script = 'Go   now\n' + '😀'.repeat(limit - 7);
      const body = { pack:'voice_only', voiceModel:'seed', script, ...options, ...(hasSample ? { voiceSampleUrl:sample } : {}) } as const;
      const accepted = validateNewAudioRequest(body);
      assert.equal(accepted.script,script);
      const { prompt } = buildSeedAudioVoiceInput({ ...options, voiceGender:'female', script, referenceAudioUrl:body.voiceSampleUrl });
      assert.equal(Array.from(String(prompt)).length,2048);
      assert.equal(String(prompt).includes('@Audio1'),hasSample);
      const long = { ...body, script:script+'!' };
      assert.equal(validateAudioGenerateRequest(long).script,long.script);
      await assert.rejects(prepareAudioRun(long,'owner'),{status:400,code:'seed_script_too_long',field:'script'});
      await assert.rejects(prepareAudioRun({ ...long, pack:'cinematic_voice',sourceVideoUrl:'https://fixture.invalid/movie.mp4',mood:'epic' },'owner',{
        inspectSourceVideo:async()=>assert.fail('never read a source for an invalid narration'),
      }),{status:400,code:'seed_script_too_long',field:'script'});
      assert.equal(validateNewAudioRequest({ ...body, voiceModel:'seed-1.5',script:'x'.repeat(5000) }).script?.length,5000);
    }
  }
});
