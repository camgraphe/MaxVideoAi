import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAudioVendorCostFacts, getAudioPackConfig } from '../frontend/src/lib/audio-generation';
import { buildAudioCreationRequest, newAudioDraft, repairAudioCreationDraft } from '../frontend/src/lib/audio-creation';
import { audioQualityOptions } from '../frontend/src/lib/audio-quality-options';
import { validateAudioGenerateRequest } from '../frontend/src/server/audio/audio-generate-validation';
import { assertAudioProviderConfigured, audioQuoteInputKey } from '../frontend/src/server/audio/prepare-audio';
import { listAudioCapabilities, listMcpAudioCapabilities, isAudioRunCapabilityAvailable } from '../frontend/src/server/agent-api/audio-capabilities';
import { normalizeAudioGenerationRequest } from '../frontend/src/server/agent-api/audio-normalization';
import { generateMusicTrack } from '../frontend/src/server/audio/providers/music';

const env = { GOOGLE_LYRIA_API_KEY:'offline-fixture', MCP_AUDIO_EXTENDED_ENABLED:'true', MCP_AUDIO_EXECUTION_MODE:'site' } as NodeJS.ProcessEnv;
const settings = { durationSec:60, musicModel:'lyria-4' as const, musicBpm:90, mood:'intimate' as const, intensity:'subtle' as const };
const prompt = 'Soft upright bass, sparse piano.';
const body = { pack:'music_only' as const, prompt, ...settings };

test('Lyria 4 is configurable independently, restricted to instrumentals and absent without dedicated credentials',()=>{
  const normalized = validateAudioGenerateRequest(body);
  const old = validateAudioGenerateRequest({...body,musicModel:'lyria-3.5'});
  assert.equal(normalized.musicModel,'lyria-4');
  assert.notEqual(audioQuoteInputKey('owner',old,60),audioQuoteInputKey('owner',normalized,60));
  assert.throws(()=>validateAudioGenerateRequest({...body,pack:'cinematic',musicEnabled:true,sourceVideoUrl:'owned-source-video'}));
  assert.throws(()=>validateAudioGenerateRequest({...body,pack:'song',lyrics:'No'}));
  const noDirect = { ...env, FAL_KEY:'fixture', GEMINI_API_KEY:'unrelated', GOOGLE_LYRIA_API_KEY:'  ' };
  assert.throws(()=>assertAudioProviderConfigured(normalized,noDirect),/unavailable/);
  assert.doesNotThrow(()=>assertAudioProviderConfigured(normalized,env));
  assert.throws(()=>assertAudioProviderConfigured(old,env));
  for (const list of [listAudioCapabilities,listMcpAudioCapabilities]) {
    const off = list(noDirect), on = list(env);
    assert.ok(!JSON.stringify(off).includes('lyria-4'));
    assert.equal(isAudioRunCapabilityAvailable(off,normalized),false);
    assert.equal(isAudioRunCapabilityAvailable(on,normalized),true);
    assert.equal(isAudioRunCapabilityAvailable(on,old),false);
    assert.ok(!JSON.stringify(on).includes('offline-fixture'));
    assert.notEqual(on.revision,off.revision);
  }
  const request = normalizeAudioGenerationRequest({schemaVersion:1,surface:'audio',engineId:getAudioPackConfig('music_only').engineId,
    mode:body.pack,prompt,settings,references:[],outputCount:1});
  assert.equal(request.settings.musicModel,'lyria-4');
  const facts = buildAudioVendorCostFacts(body);
  assert.equal(facts.components[0].model,'lyria-4');
  assert.equal(facts.components[0].amountCents,10);
});

test('one direct Interactions call uses the selected Lyria 4 contract, without supplying references, storing conversations or falling back',async()=>{
  let calls = 0;
  let unexpectedlyInvoked = 0;
  const input = {...settings,prompt,standalone:true};
  const guard = async ():Promise<never>=>{ unexpectedlyInvoked++; throw Error('Wrong model'); };
  const shared = { subscribe:guard,generateGoogleVertexLyria3TrackFn:guard };
  const result = await generateMusicTrack(input,{...shared,gemini:{env,fetchFn:async (url,init)=>{
    calls++;
    assert.equal(String(url),'https://generativelanguage.googleapis.com/v1beta/interactions');
    const headers = new Headers(init?.headers);
    assert.equal(headers.get('Api-Revision'),'2026-05-20');
    assert.equal(headers.get('x-goog-api-key'),'offline-fixture');
    const request = JSON.parse(String(init?.body));
    assert.deepEqual(Object.keys(request).sort(),['input','model','store']);
    assert.equal(request.store,false);
    assert.equal(request.model,'lyria-4');
    assert.match(request.input,/90 BPM/);
    assert.match(request.input,/60 seconds/);
    assert.match(request.input,/Instrumental only/);
    assert.ok(request.input.includes(prompt));
    return Response.json({status:'completed',id:'local-response',model:'lyria-4',
      steps:[{type:'model_output',content:[{type:'audio',mime_type:'audio/mpeg',data:'AA=='}]}]});
  }}});
  assert.equal(calls,1);
  assert.equal(result.url,'data:audio/mpeg;base64,AA==');
  assert.equal(result.model,'lyria-4');
  assert.equal(result.requestId,'local-response');
  await assert.rejects(generateMusicTrack(input,{...shared,gemini:{env,fetchFn:async()=>{
    calls++;return new Response('private response body',{status:429});
  }}}),err=>String(err).includes('429')&&!String(err).includes('private response')&&!String(err).includes('offline-fixture'));
  assert.equal(calls,2);
  assert.equal(unexpectedlyInvoked,0);
});

test('short Lyria 4 instrumentals request an opening phrase for the actual edit length',async()=>{
  const result = await generateMusicTrack({ ...settings, durationSec:30, prompt, standalone:true }, { gemini:{env,fetchFn:async (_url,init)=>{
    const brief = JSON.parse(String(init?.body)).input;
    assert.match(brief,/Target duration around 45 seconds/);
    assert.match(brief,/first 30 seconds/);
    assert.doesNotMatch(brief,/Target duration around 30 seconds/);
    return Response.json({status:'completed',model:'lyria-4',
      steps:[{type:'model_output',content:[{type:'audio',mime_type:'audio/mpeg',data:'AA=='}]}]});
  }}});
  assert.equal(result.model,'lyria-4');
});

test('a configured music console remembers the requested quality model even after Economy, without changing historical drafts',()=>{
  const fresh = newAudioDraft('music','lyria-4');
  assert.equal(fresh.musicModel,'lyria-4');
  const existing = newAudioDraft('music');
  assert.equal(existing.musicModel,'lyria-3.5');
  for(const initial of [fresh, existing]) {
    const draft = repairAudioCreationDraft('music',{...initial,durationSec:60,prompt});
    const options = audioQualityOptions('music',draft)!;
    assert.equal(options.choice,'quality');
    const cheaper = repairAudioCreationDraft('music',{...draft,...options.eco});
    const current = audioQualityOptions('music',cheaper)!;
    assert.equal(current.choice,'eco');
    assert.equal(cheaper.musicModel,'pro');
    assert.equal(buildAudioCreationRequest('music',{...cheaper,...current.quality},'en').musicModel,initial.musicModel);
  }
});

test('admin comparisons preserve the legacy row numbers and only list Lyria 4 when configured',async()=>{
  const { buildAdminAudioReferenceInputs } = await import('../frontend/server/pricing-admin/product-policy-scenarios');
  const before = buildAdminAudioReferenceInputs(184, {});
  const after = buildAdminAudioReferenceInputs(184, env);
  assert.deepEqual(after.filter(row=>row.input.musicModel !== 'lyria-4'), before);
  assert.equal(after.find(row => row.input.musicModel === 'lyria-4')?.id, 'audio:music_only:3');
  assert.equal(before.find(row=>row.id === 'audio:music_only:0')?.input.musicModel,'clip');
  assert.equal(before.find(row=>row.id === 'audio:voice_only:0')?.input.voiceModel,'seed');
  assert.equal(before.find(row=>row.id === 'audio:song:1')?.input.soundModel,'minimax-music-3');
  assert.equal(before.find(row=>row.id === 'audio:song:2')?.input.soundModel,'ace-step');
  assert.equal(buildAdminAudioReferenceInputs(3,{}).find(row=>row.id === 'audio:song:2')?.input.durationSec,5);
  for (const pack of ['sfx_only','ambience_only']) {
    const rows = before.filter(row=>row.input.pack===pack);
    assert.deepEqual(rows.map(row=>row.input.soundModel),[undefined,'stable-audio-3','stable-audio-3-small-sfx']);
    assert.equal(rows[2].input.durationSec, pack==='sfx_only'?30:120);
  }
});
