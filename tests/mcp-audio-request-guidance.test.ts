import assert from 'node:assert/strict';
import test from 'node:test';
import { getAudioPackConfig } from '../frontend/src/lib/audio-generation';
import { listMcpAudioCapabilities } from '../frontend/src/server/agent-api/audio-capabilities';
import { normalizeAudioGenerationRequest } from '../frontend/src/server/agent-api/audio-normalization';
import { prepareAudioGeneration } from '../frontend/src/server/agent-api/prepare-audio-generation';
import { AgentApiError } from '../frontend/src/server/agent-api/errors';
import { listAudioCapabilitiesOutputSchema } from '../frontend/src/server/mcp/output-schemas/audio-montage';

const source = { role: 'source_video' as const, asset: { type: 'asset' as const, assetId: 'owned-source', kind: 'video' as const } };
const request = { schemaVersion: 1 as const, surface: 'audio' as const, engineId: 'audio-cinematic', mode: 'cinematic' as const,
  prompt: 'Soft keyboard typing', references: [source], settings: { musicEnabled: false, exportAudioFile: true }, outputCount: 1 as const };

test('the serialized Audio catalogue supplies the mandatory mood needed to build a valid cinematic request', () => {
  const catalog = listAudioCapabilitiesOutputSchema.parse(listMcpAudioCapabilities({ FAL_KEY: 'fixture', MCP_AUDIO_EXECUTION_MODE: 'site', MCP_AUDIO_EXTENDED_ENABLED: 'true' }));
  const mode = catalog.modes.find(mode => mode.mode === 'cinematic')!;
  const mood = mode.mood as { required: boolean; values: string[] } | undefined;
  const settings = { ...request.settings, ...(mood?.required ? { mood: mood.values.find(value => value === 'documentary') } : {}) };
  assert.doesNotThrow(() => normalizeAudioGenerationRequest({ ...request, settings }));
  assert.equal(mood?.required, true);
  assert.equal((catalog.modes.find(mode => mode.mode === 'sfx_only')!.mood as { required: boolean }).required, false);
});

test('missing Audio mood identifies the correct field before media access, quote insertion or provider work', async () => {
  await assert.rejects(prepareAudioGeneration(request,
    { userId: 'owner', clientId: 'client', emailVerified: true, authMethod: 'oauth' },
    { paidGenerationEnabled: () => true, getAccountRestriction: async () => null } as never),
  error => error instanceof AgentApiError && error.code === 'PARAMETER_INVALID'
    && error.message === 'Audio mood is required.'
    && error.nextAction?.field === 'settings.mood'
    && error.nextAction?.type === 'revise_request');
});

test('Audio preparation identifies the exact correction without echoing private input', async () => {
  const voice = { mode: 'voice_only' as const, engineId: getAudioPackConfig('voice_only').engineId };
  const secret = 'PRIVATE_SPEECH https://private.invalid';
  const cases = [
    [{ ...request, references: [] }, 'references', /source_video/],
    [{ ...request, references: [source, source] }, 'references', /once/],
    [{ ...request, engineId: secret }, 'engineId', /list_audio_capabilities/],
    [{ ...request, ...voice, references: [], settings: {} }, 'settings.script', /script/],
    [{ ...request, ...voice, references: [], settings: { script: secret, durationSec: 8 } }, 'settings.durationSec', /narration/],
    [{ ...request, ...voice, references: [source], settings: { script: secret } }, 'references', /source_video/],
    [{ ...request, ...voice, references: [], settings: { script: secret, voiceGender: 'female' as const } }, 'settings.voiceGender', /variant/],
  ] as const;
  for (const [bad, field, guidance] of cases) {
    await assert.rejects(prepareAudioGeneration({ ...bad, references: [...bad.references] },
      { userId: 'owner', clientId: 'client', emailVerified: true, authMethod: 'oauth' },
      { paidGenerationEnabled: () => true, getAccountRestriction: async () => null,
        listCapabilities: () => assert.fail('Reject before reference resolution or any paid work') } as never),
    (error: unknown) => {
      assert.ok(error instanceof AgentApiError);
      assert.equal(error.code, 'PARAMETER_INVALID');
      assert.equal(error.nextAction?.field, field, error.message);
      assert.equal(error.nextAction?.type, 'revise_request');
      assert.match(error.message, guidance);
      assert.doesNotMatch(JSON.stringify([error.message,error.nextAction]), /PRIVATE_SPEECH|https:|owned-source/);
      return true;
    });
  }
});

test('music recovery groups missing choices without inventing a mood or changing the clip length',async()=>{
  for (const [settings,field,expected] of [
    [{},'settings.mood', /durationSec/],
    [{musicModel:'clip',durationSec:10},'settings.mood', /30 seconds/],
    [{mood:'epic',musicModel:'clip',durationSec:10},'settings.durationSec', /30 seconds/],
    [{mood:'epic'},'settings.durationSec', /whole seconds/],
  ] as const) {
    await assert.rejects(prepareAudioGeneration({...request, prompt:'PRIVATE_LONG_MUSIC_BRIEF', mode:'music_only',
      engineId:getAudioPackConfig('music_only').engineId, references:[], settings},
      {userId:'owner',clientId:'client',authMethod:'oauth',emailVerified:true},
      {paidGenerationEnabled:()=>true,getAccountRestriction:async()=>null} as never),error=>{
      assert.ok(error instanceof AgentApiError);
      assert.equal(error.code,'PARAMETER_INVALID');
      assert.equal(error.nextAction?.field,field);
      const response=JSON.stringify([error.message,error.nextAction]);
      assert.match(response,expected);
      assert.doesNotMatch(response,/PRIVATE_LONG|quoteId/);
      if(field==='settings.mood')assert.match(response,/epic/);
      return true;
    });
  }
});
