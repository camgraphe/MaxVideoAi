import assert from 'node:assert/strict';
import test from 'node:test';
import { buildAudioCreationRequest, newAudioDraft, repairAudioCreationDraft, type AudioCreationIntent } from '../frontend/src/lib/audio-creation';
import { audioPriceRelation, audioQualityOptions, applyAudioDuration } from '../frontend/src/lib/audio-quality-options';
import { prepareAudioRun, assertExpectedAudioQuote } from '../frontend/src/server/audio/prepare-audio';
import { validateAudioGenerateRequest } from '../frontend/src/server/audio/audio-generate-validation';
import { listAudioCapabilities, isAudioRunCapabilityAvailable, projectAudioVariantSettings } from '../frontend/src/server/agent-api/audio-capabilities';
import { generateSongTrack, generateAmbienceTrack } from '../frontend/src/server/audio/providers/standalone';
import { generateSoundDesignTrack } from '../frontend/src/server/audio/providers/sound-design';
import { readQuotedSoundDesignModel } from '../frontend/src/server/audio/audio-generate-snapshots';
import { compareAudioQuote, compareSoundtrackQuote } from '../frontend/src/server/audio/compare-audio-quote';
import { quotePublicAudioPricingSnapshot } from '../frontend/src/lib/pricing-public-quote';
import { audioNarrationWarning } from '../frontend/src/lib/audio-narration-timing';

test('price comparisons use rounded customer cents in a common currency', () => {
  const quote = { totalCents: 15, currency: 'USD' };
  assert.equal(audioPriceRelation(quote, null), undefined);
  assert.equal(audioPriceRelation(quote, { ...quote }), 'same');
  assert.equal(audioPriceRelation(quote, { ...quote, totalCents: 5 }), 'lower');
  assert.equal(audioPriceRelation(quote, { ...quote, totalCents: 25 }), 'higher');
  assert.equal(audioPriceRelation(quote, { ...quote, currency: 'EUR' }), 'different-currency');
});

const dependency = {
  inspectVoiceSample: async () => 10,
  pricingPolicy: { loadOverrides: async () => ({ status: 'loaded' as const, rules: [], routingRules: [] }) },
};
const clip = { url: 'https://fixture.example/clip.wav' };
const capabilities = listAudioCapabilities({ FAL_KEY: 'test' });

function sample(intent: AudioCreationIntent) {
  return { ...newAudioDraft(intent), script: 'Trust me. '.repeat(100), prompt: 'A dark evening by the station', lyrics: '[Verse]\nStay here', language: 'english' };
}
for (const intent of ['voice','music','song','sfx','ambience'] as const) {
  test(intent + ' offers two real routes with canonical prices, stable drafts and distinct approval identities', async () => {
    const draft = sample(intent);
    const options = audioQualityOptions(intent, draft)!;
    assert.equal(options.choice, 'quality');
    const quotes = [];
    for (const tier of ['quality','eco'] as const) {
      const current = { ...draft, ...options[tier] };
      assert.equal(audioQualityOptions(intent, current)?.choice, tier);
      const body = buildAudioCreationRequest(intent, current, 'en');
      assert.deepEqual(buildAudioCreationRequest(intent, repairAudioCreationDraft(intent,current),'en'),body);
      const run = await prepareAudioRun(body,'test',dependency);
      assert.equal(run.pricingSnapshot.totalCents, quotePublicAudioPricingSnapshot({...run.normalized,durationSec:run.durationSec}).totalCents);
      if (intent !== 'music') assert.ok(isAudioRunCapabilityAvailable(capabilities,run.normalized));
      quotes.push(run);
    }
    const [main,eco] = quotes;
    assert.notEqual(main.inputKey,eco.inputKey);
    assert.ok(eco.pricingSnapshot.totalCents < main.pricingSnapshot.totalCents);
    assert.equal(eco.durationSec,main.durationSec);
    assert.throws(()=>assertExpectedAudioQuote({inputKey:main.inputKey,expiresAt:Date.now()+10000,totalCents:main.pricingSnapshot.totalCents,currency:'USD'}, {inputKey:eco.inputKey,pricing:eco.pricingSnapshot}));
  });
}

test('changing quality never changes a named voice or discards the original recording', () => {
  for (const voiceModel of ['eleven-v4','minimax-2.8-hd','seed-1.5'] as const) {
    const draft = { ...sample('voice'), voiceModel, ...(voiceModel==='seed-1.5'?{reference:{...clip,name:'My sample'}}:{}) };
    const plan = audioQualityOptions('voice',draft)!;
    const a=buildAudioCreationRequest('voice',draft,'en');
    const b=buildAudioCreationRequest('voice',{...draft,...plan.eco},'en');
    assert.equal(a.voiceSampleUrl,b.voiceSampleUrl);
    assert.equal(a.elevenVoiceId,b.elevenVoiceId);
    assert.equal(a.minimaxVoiceId,b.minimaxVoiceId);
    assert.notEqual(a.voiceModel,b.voiceModel);
    assert.equal(a.script,b.script);
  }
  for(const voiceModel of ['qwen3-1.7b','seed','minimax','seed-1.5'] as const)
    assert.equal(audioQualityOptions('voice',{...sample('voice'),voiceModel}),null,'keep an unpaired original voice');
});

test('same intent, same duration, including long music, short effects, and ambient limits', () => {
  const song = sample('music');
  assert.equal(applyAudioDuration('music',{...song,musicModel:'clip'},60).musicModel,'pro');
  assert.equal(applyAudioDuration('music',song,90).musicModel,'lyria-3.5');
  const short = {...sample('sfx'),soundModel:undefined};
  assert.equal(applyAudioDuration('sfx',short,20).soundModel,'stable-audio-3-small-sfx');
  const long = {...sample('ambience'),durationSec:180};
  assert.equal(audioQualityOptions('ambience',long)?.eco,null);
  assert.throws(()=>validateAudioGenerateRequest({pack:'ambience_only',soundModel:'stable-audio-3-small-sfx',prompt:long.prompt,durationSec:180}));
  assert.throws(()=>validateAudioGenerateRequest({pack:'song',soundModel:'ace-step',lyrics:'Test',prompt:long.prompt,durationSec:3}));
  assert.throws(()=>validateAudioGenerateRequest({pack:'song',soundModel:'stable-audio-3',lyrics:'Test',prompt:long.prompt,durationSec:30}));
});

test('new effects, ambience and songs send exactly the quoted route, length and words once',async()=>{
  for(const [pack,soundModel,durationSec] of [
    ['sfx_only','stable-audio-3',8],['sfx_only','stable-audio-3-small-sfx',20],['ambience_only','stable-audio-3-small-sfx',120],['song','ace-step',60],
  ] as const){
    const settings = {pack,soundModel,prompt:'Train, soft echo',durationSec,...(pack==='song'?{lyrics:'[Verse]\nMorning comes'}:{})};
    const run = await prepareAudioRun(settings,'test',dependency);
    const variant = capabilities.modes.find(mode=>mode.mode===pack)!.variants.find(item=>item.settings.soundModel===soundModel)!;
    assert.ok(variant.available && isAudioRunCapabilityAvailable(capabilities,run.normalized));
    const duration = projectAudioVariantSettings(pack,variant).find(setting=>setting.key==='durationSec')!;
    assert.equal(duration.min,pack==='song'?5:3);
    assert.equal(duration.max,pack==='song'?184:pack==='sfx_only'?30:120);
    const calls: unknown[]=[];
    const subscribe = async (id:string,input:Record<string,unknown>)=>{calls.push([id,input]);return {data:{audio:clip}}};
    if(pack==='song') await generateSongTrack({...settings,lyrics:settings.lyrics!},subscribe);
    else if(pack==='ambience_only') await generateAmbienceTrack(settings,subscribe);
    else await generateSoundDesignTrack({...settings,mood:'epic',intensity:'standard',model:readQuotedSoundDesignModel(run.pricingSnapshot)!},{subscribe});
    const model = variant.models[0].id;
    assert.deepEqual(calls,[[model,pack==='song'?{tags:settings.prompt,lyrics:settings.lyrics,duration:durationSec}:
      {prompt:settings.prompt,negative_prompt:'music, speech, singing',duration:durationSec,output_format:'wav'}]]);
  }
});

test('one quote can compare both levels without another sample read or a reusable second approval',async()=>{
  const draft = { ...sample('voice'),script:'See you soon!',voiceModel:'seed-1.5' as const, reference:{...clip,name:'My sample'} };
  const main = buildAudioCreationRequest('voice',draft,'en');
  const second = buildAudioCreationRequest('voice',{...draft,voiceModel:'qwen3-1.7b'},'en');
  const run = await prepareAudioRun(main,'test',dependency);
  const compared = (input:typeof second,env: NodeJS.ProcessEnv={FAL_KEY:'test'})=>compareAudioQuote(run,input,'test',dependency.pricingPolicy,env);
  const other = await prepareAudioRun(second,'test',dependency);
  assert.deepEqual(await compared(second),{currency:'USD',totalCents:other.pricingSnapshot.totalCents});
  assert.equal(await compared({...second,voiceSampleUrl:'https://fixture.example/other.wav'}),null);
  assert.equal(await compared({...second,script:'A different line'}),null);
  assert.equal(await compared(second,{}),null);
  assert.equal(await compared(main),null);
});

test('soundtrack comparisons reuse the validated video length and compare just the effects', async () => {
  let probes = 0;
  const deps = { ...dependency, inspectSourceVideo: async () => { probes++; return { durationSec: 8, width: 1280, height: 720 }; } };
  const env = { FAL_KEY: 'test' };
  const body = { pack: 'cinematic_voice', mood: 'dreamy', script: 'I can hear them.', voiceModel:'eleven-v4',
    sourceVideoUrl:'https://fixture.example/film.mp4', musicEnabled:true, musicModel:'lyria-3.5' } as const;
  const cheap = await prepareAudioRun(body,'test',deps);
  const stereo = await prepareAudioRun({...body,soundModel:'mirelo-2.1'},'test',deps);
  assert.notEqual(cheap.inputKey, stereo.inputKey);
  for (const [current,other] of [[cheap,stereo],[stereo,cheap]]) {
    assert.deepEqual(await compareSoundtrackQuote(current,dependency.pricingPolicy,env),
      { totalCents:other.pricingSnapshot.totalCents, currency:other.pricingSnapshot.currency });
    assert.equal(await compareSoundtrackQuote(current,dependency.pricingPolicy,{}),null);
  }
  assert.equal(probes,2,'one probe per explicit selection, none for display');
});

test('soundtrack timing shows only likely overruns on a valid clip and never repeats the script', () => {
  const text = 'Stay '.repeat(150);
  for (const duration of [null, undefined, NaN, 0, 2, 11]) assert.equal(audioNarrationWarning(text, duration), null);
  for (const line of [' ', 'Stay.', 'Stay '.repeat(20)]) assert.equal(audioNarrationWarning(line, 8), null);
  for (const [locale, price] of [['fr-FR', 'tout le texte'], ['es', 'todo el texto'], ['en', 'full script']]) {
    const warning = audioNarrationWarning(text, 8, locale)!;
    assert.match(warning, /60 s.*8 s/);
    assert.ok(warning.includes(price));
    assert.ok(!warning.includes('Stay'));
  }
});

test('Seed narration is priced for the complete line, independently of the picture and effects', async () => {
  const deps = { ...dependency, inspectSourceVideo: async () => ({ durationSec: 8, width: 1280, height: 720 }) };
  const body = {
    pack: 'cinematic_voice', mood: 'dreamy', sourceVideoUrl: 'https://fixture.example/film.mp4',
    musicEnabled: false, script: 'Stay '.repeat(150).trim(),
  } as const;
  for (const voiceModel of [undefined, 'seed', 'seed-1.5'] as const) {
    const request = { ...body, voiceModel, ...(voiceModel ? { voiceSampleUrl: clip.url } : {}) };
    const run = await prepareAudioRun(request, 'test', deps);
    const { pricingSnapshot: price, durationSec, inputKey } = run;
    assert.equal(durationSec, 8);
    assert.equal(price.base.seconds, 8);
    assert.equal(price.base.amountCents, 12);
    assert.equal(price.addons[0]?.amountCents, voiceModel === 'seed-1.5' ? 15 : 18.75);
    assert.equal(price.totalCents, voiceModel === 'seed-1.5' ? 85 : 95);
    assert.equal(quotePublicAudioPricingSnapshot({ ...run.normalized, durationSec }).totalCents, price.totalCents);
    assert.equal(quotePublicAudioPricingSnapshot({ ...request, durationSec }).totalCents, price.totalCents);
    assert.deepEqual(await compareSoundtrackQuote(run, dependency.pricingPolicy, { FAL_KEY: 'test' }), {
      currency: 'USD', totalCents: voiceModel === 'seed-1.5' ? 95 : 105,
    });
    const short = await prepareAudioRun({ ...request, script: 'Stay.' }, 'test', deps);
    assert.equal(short.pricingSnapshot.totalCents, 40);
    if (voiceModel !== 'seed-1.5') {
      const old = { inputKey, totalCents: 45, currency: 'USD', expiresAt: Date.now() + 60_000 };
      assert.throws(() => assertExpectedAudioQuote(old, { inputKey, pricing: price }), { code: 'audio_quote_stale' });
    }
  }
});
