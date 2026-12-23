import assert from 'node:assert/strict';
import test from 'node:test';
import { AgentApiError } from '../frontend/src/server/agent-api/errors';
import {
  prepareStudioQuoteRevision,
  studioQuoteRevision,
  studioRevisionAlternatives,
} from '../frontend/src/server/studio/conversation-quote-revision';
import { normalizeAudioGenerationRequest } from '../frontend/src/server/agent-api/audio-normalization';
import { getAudioPackConfig } from '../frontend/src/lib/audio-generation';
import { normalizeGenerationRequest } from '../frontend/src/server/agent-api/generation-normalization';

test('Studio can revise a reference voice without changing the owner, adding a gender or retaining an invalid format', () => {
  const source = {assetId:'ma_'+'a'.repeat(32),label:'Audio 1',kind:'audio' as const,requestId:'original'};
  const ref = {role:'voice_sample',asset:{type:'asset',assetId:source.assetId,kind:'audio'}};
  const draft = {reply:'Please review.',image:null};
  for (const seedAudioOutputFormat of ['pcm','ogg_opus','wav']) {
    const original = normalizeAudioGenerationRequest({surface:'audio',schemaVersion:1,mode:'voice_only',
      engineId:getAudioPackConfig('voice_only').engineId,prompt:'',settings:{voiceModel:'seed',script:'Over here.',
        voiceGender:'female',voiceDelivery:'intimate',seedAudioOutputFormat,seedAudioSampleRate:24000},
      references:[ref],outputCount:1});
    const {action} = studioQuoteRevision(original,draft,'Seed Audio 1.5',[source],'fr');
    assert.ok(action?.action === 'audio.prepare');
    const settings = Object.fromEntries((action.settings ?? []).map(({name,value}) => [name,value]));
    assert.equal(settings.voiceModel,'seed-1.5');
    assert.equal(settings.voiceGender,undefined);
    assert.equal(settings.voiceDelivery,'intimate');
    const next = normalizeAudioGenerationRequest({...original,settings,references:action.references});
    assert.deepEqual(next.references,[ref]);
    assert.equal(next.settings.seedAudioOutputFormat,seedAudioOutputFormat==='pcm'?'mp3':seedAudioOutputFormat);
    assert.equal(next.settings.seedAudioSampleRate,seedAudioOutputFormat==='ogg_opus'?48000:24000);
    assert.equal(studioQuoteRevision(original,draft,'Eleven v4',[source],'fr').action,null);
    assert.equal(original.settings.seedAudioOutputFormat,seedAudioOutputFormat);
    assert.equal(original.settings.seedAudioSampleRate,24000);
  }
});

test('Studio offers only the first compatible portrait edit model and applies the ordinary edit preference to a product clip', async () => {
  const source = {
    assetId: 'ma_' + 'b'.repeat(32),
    label: 'Video 1',
    kind: 'video' as const,
    requestId: 'original',
  };
  const ref = { type: 'asset' as const, kind: source.kind, assetId: source.assetId };
  const media = {
    action: 'video.prepare' as const,
    reply: 'Review the quote.',
    modelId: 'seedance-2-5',
    mode: 'v2v' as const,
    source: ref,
    aspectRatio: null,
    prompt: 'Preserve my face and replace the coat.',
  };
  const draft = { reply: media.reply, image: null, media };
  const request = normalizeGenerationRequest({
    schemaVersion: 1,
    surface: 'video',
    engineId: media.modelId,
    mode: media.mode,
    prompt: media.prompt,
    settings: { resolution: '480p', durationSec: 8, audio: true },
    references: [{ kind: 'asset', assetId: source.assetId, role: 'source' }],
    outputCount: 1,
  });
  const offered = studioRevisionAlternatives(request, draft, [source], 'fr');
  assert.deepEqual(
    offered.map((item) => item.label),
    ['Wan 3', 'Wan 3 Prime', 'Kling 3.0 Omni Pro', 'Kling 3.0 Omni Standard', 'Luma Ray 3.2', 'Seedance 2.5'],
  );
  const kling = offered.find(item => item.action.modelId === 'kling-o3-pro')?.action;
  assert.equal(kling?.action === 'video.prepare' && kling.operation, 'kling-edit');
  assert.equal(studioQuoteRevision(request, draft, 'luma-ray-3-2', [source], 'fr').action?.modelId, 'luma-ray-3-2');
  for (const model of ['Wan 3', 'Wan 3 Prime', 'Kling 3.0 Omni Pro', 'Kling 3.0 Omni Standard', 'Luma Ray 3.2']) {
    const checked: string[] = [];
    const wanted = offered.find((item) => item.label === model)!;
    const reply = await prepareStudioQuoteRevision(
      { ...studioQuoteRevision(request, draft, 'Seedream 5.0 Flash', [source], 'fr'), alternatives: offered },
      'fr',
      async () => {
        throw Error('Suggesting a fallback must never prepare a different model.');
      },
      async (action) => {
        checked.push(action.modelId!);
        return action.modelId === wanted.action.modelId
          ? undefined
          : new AgentApiError('MODE_UNSUPPORTED', 'This mode is unavailable.');
      },
    );
    assert.ok(reply.reply.endsWith(model + ' ?'));
    assert.equal(checked.at(-1), wanted.action.modelId);
  }
  assert.deepEqual(
    studioRevisionAlternatives(
      { ...request, prompt: 'Show the dial of a watch at sunset.' },
      draft,
      [source],
      'en',
    ).map((item) => item.label),
    ['Wan 3', 'Wan 3 Prime', 'Kling 3.0 Omni Pro', 'Kling 3.0 Omni Standard', 'Luma Ray 3.2', 'Seedance 2.5'],
  );
});
