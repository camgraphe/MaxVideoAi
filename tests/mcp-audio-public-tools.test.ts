import assert from 'node:assert/strict';
import test from 'node:test';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

import { audioConfirmationFailure } from '../frontend/src/server/generations/agent-generation-policy';
import type { McpDistributionProfile } from '../frontend/src/server/mcp/distribution-profile';
import type { AgentPrincipal } from '../frontend/src/server/agent-api/principal';
import {
  createMaxVideoAiMcpServer,
  type MaxVideoAiMcpServices,
} from '../frontend/src/server/mcp/server';

const principal: AgentPrincipal = {
  userId: 'audio-owner',
  clientId: 'audio-client',
  emailVerified: true,
  authMethod: 'oauth',
};

function services(calls: string[]): MaxVideoAiMcpServices {
  return {
    async getAccountStatus() { return {} as never; },
    async listModels() { return []; },
    async getModelDetails() { return {} as never; },
    async recommendModels() { return { recommendations: [], nextAction: 'clarify_requirements' }; },
    async calculateProjectBudget() { return {} as never; },
    async prepareGeneration() { return {} as never; },
    async confirmGeneration() { return {} as never; },
    async getGenerationStatus() { return {} as never; },
    async listRecentGenerations() { return { items: [], nextCursor: null }; },
    async createTopupLink() { return {} as never; },
    async listAudioCapabilities() {
      calls.push('list_audio_capabilities');
      return { schemaVersion: 1, surface: 'audio', modes: [], revision: 'audio-revision' } as never;
    },
    async prepareAudioGeneration(input, receivedPrincipal) {
      calls.push(`prepare_audio_generation:${receivedPrincipal.userId}:${receivedPrincipal.clientId}:${input.mode}`);
      return { quoteId: '00000000-0000-4000-8000-000000000001' } as never;
    },
    async confirmAudioGeneration(input, receivedPrincipal) {
      calls.push(`confirm_audio_generation:${receivedPrincipal.userId}:${receivedPrincipal.clientId}:${input.quoteId}`);
      return { jobId: 'audio-job', surface: 'audio', status: 'accepted' } as never;
    },
  };
}

async function connected(
  audioGeneration: boolean | undefined,
  paidGeneration = true,
  distributionProfile: McpDistributionProfile = 'direct',
  overrides: Partial<MaxVideoAiMcpServices> = {},
) {
  const calls: string[] = [];
  const server = createMaxVideoAiMcpServer(principal, { ...services(calls), ...overrides }, {
    paidGeneration,
    referenceUploads: false,
    audioGeneration,
    distributionProfile,
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: 'audio-public-tools', version: '1.0.0' });
  await client.connect(clientTransport);
  return { calls, client, server };
}

test('Audio publication withdrawal and paid-generation gates independently control three strict tools', async (t) => {
  const disabled = await connected(false);
  t.after(async () => { await disabled.client.close(); await disabled.server.close(); });
  const disabledNames = (await disabled.client.listTools()).tools.map((tool) => tool.name);
  assert.equal(disabledNames.some((name) => name.includes('audio_generation') || name === 'list_audio_capabilities'), false);

  const unpaid = await connected(true, false);
  t.after(async () => { await unpaid.client.close(); await unpaid.server.close(); });
  const unpaidNames = (await unpaid.client.listTools()).tools.map((tool) => tool.name);
  assert.equal(unpaidNames.some((name) => name.includes('audio_generation') || name === 'list_audio_capabilities'), false);

  const enabled = await connected(true);
  t.after(async () => { await enabled.client.close(); await enabled.server.close(); });
  const tools = new Map((await enabled.client.listTools()).tools.map((tool) => [tool.name, tool]));
  assert.deepEqual(
    ['list_audio_capabilities', 'prepare_audio_generation', 'confirm_audio_generation']
      .filter((name) => tools.has(name)),
    ['list_audio_capabilities', 'prepare_audio_generation', 'confirm_audio_generation'],
  );
  assert.deepEqual(tools.get('list_audio_capabilities')?.annotations, {
    readOnlyHint: true, destructiveHint: false, openWorldHint: false,
  });
  assert.deepEqual(tools.get('prepare_audio_generation')?.annotations, {
    readOnlyHint: false, destructiveHint: false, openWorldHint: false,
  });
  assert.deepEqual(tools.get('confirm_audio_generation')?.annotations, {
    readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: true,
  });
  for (const name of ['list_audio_capabilities', 'prepare_audio_generation', 'confirm_audio_generation']) {
    assert.equal(tools.get(name)?.inputSchema.additionalProperties, false);
  }
});

test('the production defaults publish Audio guidance for both MCP profiles', async (t) => {
  for (const profile of ['direct', 'openai-directory'] as const) {
    await t.test(profile, async (t) => {
      const session = await connected(undefined, true, profile);
      t.after(async () => { await session.client.close(); await session.server.close(); });
      const tools = new Map((await session.client.listTools()).tools.map(tool => [tool.name, tool]));
      for (const name of ['list_audio_capabilities', 'prepare_audio_generation', 'confirm_audio_generation']) {
        assert.ok(tools.has(name), `Production discovery must include ${name}`);
      }
      assert.match(tools.get('list_audio_capabilities')?.description ?? '', /Economy can cost the same.*scriptGuide/);
      const guidance = tools.get('prepare_audio_generation')?.description ?? '';
      assert.match(guidance, /video-backed mode with an owned source_video/i);
      assert.match(guidance, /musicEnabled=false/i);
      assert.match(guidance, /exportAudioFile=true/i);
      assert.match(guidance, /dialogue and singing/i);
      assert.match(guidance, /music and voice-over are separate layers/i);
      assert.match(guidance, /Show any narrationWarning with the price.*Shorten only on request, then quote again/);
      assert.match(guidance, /explicit approval/i);
      assert.ok(Buffer.byteLength(guidance) <= 2_000);
      const settings = (tools.get('prepare_audio_generation')!.inputSchema.properties?.settings as {
        properties: {
          voiceModel: { enum: string[] }; voiceBitrateKbps: { enum: number[] }; musicBpm: { enum: number[] };
          seedAudioSampleRate: { enum: number[] }; seedAudioPitch: {minimum:number;maximum:number};
        };
      });
      assert.ok(settings.properties.voiceModel.enum.includes('eleven-v4'));
      assert.deepEqual(settings.properties.voiceBitrateKbps.enum,[32,64,96,128,192,256]);
      assert.deepEqual(settings.properties.musicBpm.enum,[70,90,110,130,150]);
      assert.deepEqual(settings.properties.seedAudioSampleRate.enum,[8000,16000,24000,32000,44100,48000]);
      assert.equal(settings.properties.seedAudioPitch.minimum,-12);
      assert.equal(settings.properties.seedAudioPitch.maximum,12);
      assert.deepEqual(session.calls, [], 'publishing tools cannot prepare, charge or generate');
    });
  }
});

test('Audio tools pass only schema-validated inputs and the exact OAuth principal', async (t) => {
  const session = await connected(true);
  t.after(async () => { await session.client.close(); await session.server.close(); });

  const capability = await session.client.callTool({ name: 'list_audio_capabilities', arguments: {} });
  const prepared = await session.client.callTool({
    name: 'prepare_audio_generation',
    arguments: {
      schemaVersion: 1,
      surface: 'audio',
      engineId: 'audio-music',
      mode: 'music_only',
      prompt: 'A calm instrumental score',
      settings: { durationSec: 30, musicModel: 'clip' },
      references: [],
      outputCount: 1,
    },
  });
  const confirmed = await session.client.callTool({
    name: 'confirm_audio_generation',
    arguments: { quoteId: '00000000-0000-4000-8000-000000000001', confirmed: true },
  });
  const invalid = await session.client.callTool({
    name: 'confirm_audio_generation',
    arguments: { quoteId: '00000000-0000-4000-8000-000000000001', confirmed: true, retry: true },
  });

  assert.notEqual(capability.isError, true);
  assert.notEqual(prepared.isError, true);
  assert.notEqual(confirmed.isError, true);
  assert.equal(invalid.isError, true);
  assert.deepEqual(session.calls, [
    'list_audio_capabilities',
    'prepare_audio_generation:audio-owner:audio-client:music_only',
    'confirm_audio_generation:audio-owner:audio-client:00000000-0000-4000-8000-000000000001',
  ]);
});

test('voice narration alone can reach preparation in French and English without a second prompt', async t => {
  const {listMcpAudioCapabilities} = await import('../frontend/src/server/agent-api/audio-capabilities');
  const {normalizeAudioGenerationRequest, hashCanonicalAudioRequest} = await import('../frontend/src/server/agent-api/audio-normalization');
  const catalog = listMcpAudioCapabilities({FAL_KEY:'fixture', MCP_AUDIO_EXECUTION_MODE:'site', MCP_AUDIO_EXTENDED_ENABLED:'true'});
  for (const profile of ['direct','openai-directory'] as const) {
    const seen: string[] = [];
    const {client,server} = await connected(true, true, profile, {
      listAudioCapabilities: async () => catalog,
      readOwnedVoiceSettings: async (account, id) => {
        assert.equal(account.userId,principal.userId);
        if (id === 'named-narration') return {settings:{voiceModel:'eleven-v4',elevenVoiceId:'CwhRBWXzGAHq8TQ4Fs17',
          language:'english',voiceBitrateKbps:192},references:[],identity:'preset'};
        assert.equal(id,'first-take');
        return {settings:{voiceModel:'qwen3-1.7b',language:'english'},references:[
          {role:'voice_sample',asset:{type:'asset',kind:'audio',assetId:'owned'}}], identity:'original_sample'};
      },
      prepareAudioGeneration: async input => {
        const summary = normalizeAudioGenerationRequest({schemaVersion:1, references:[], outputCount:1, ...input});
        seen.push(summary.prompt);
        return {
          quoteId:'test', expiresAt:'2026-12-18T10:00:00Z', confirmationRequired:true, topupRequired:false,
          requestHash:hashCanonicalAudioRequest(summary), balance:{beforeCents:100, afterCents:95},
          price:{amountCents:5,currency:'USD'}, summary, fundingMode:'wallet',
        } as never;
      },
    });
    t.after(async () => {await client.close();await server.close();});
    const tool = (await client.listTools()).tools.find(entry => entry.name === 'prepare_audio_generation')!;
    assert.ok(!tool.inputSchema.required?.includes('prompt'), profile);
    const raw = await client.callTool({name:'list_audio_capabilities', arguments:{}});
    assert.notEqual(raw.isError, true);
    assert.equal(raw.structuredContent!.revision, catalog.revision, 'MCP guidance cannot invalidate an active quote');
    for (const mode of ['voice_only','cinematic_voice'] as const) {
      const byName = await client.callTool({name:'list_audio_capabilities',arguments:{mode,voiceJobId:'named-narration'}});
      assert.notEqual(byName.isError,true);
      const reused = byName.structuredContent!.reuse as {settings: Record<string,unknown>};
      assert.deepEqual(reused.settings,{voiceModel:'eleven-v4',elevenVoiceId:'CwhRBWXzGAHq8TQ4Fs17',language:'english',
        ...(mode === 'voice_only' ? {voiceBitrateKbps:192} : {})});
      const { engineId } = catalog.modes.find(entry => entry.mode === mode)!;
      const request = normalizeAudioGenerationRequest({schemaVersion:1,surface:'audio',mode,engineId,outputCount:1,
        prompt:'Footsteps under the narration',settings:{...reused.settings,script:'Welcome aboard.',
          ...(mode === 'cinematic_voice' ? {mood:'dreamy',musicEnabled:false} : {})},
        references:mode === 'voice_only' ? [] : [{role:'source_video',asset:{kind:'video',type:'asset',assetId:'owned'}}]});
      assert.equal(request.settings.elevenVoiceId, 'CwhRBWXzGAHq8TQ4Fs17');
    }
    const filtered = await client.callTool({name:'list_audio_capabilities',
      arguments:{mode:'voice_only',withVoiceSample:true,voiceJobId:'first-take'}});
    assert.notEqual(filtered.isError,true);
    const selected = filtered.structuredContent!.modes as typeof catalog.modes;
    assert.equal(selected.length,1);
    assert.deepEqual(selected[0].variants.map(v=>v.settings.voiceModel),['seed-1.5','qwen3-1.7b','seed']);
    for (const variant of selected[0].variants) {
      const { settingsGuide, sampleGuide, scriptGuide } = variant as typeof variant & {
        scriptGuide?: { maxPromptChars: number; scriptCharsAtDefaults: number; scriptCharsWithSampleAtDefaults: number };
        settingsGuide:{optional:string[]}; sampleGuide:{omit:string[]};
      };
      if (variant.settings.voiceModel === 'seed') {
        assert.equal(scriptGuide?.maxPromptChars, 2048);
        assert.ok(scriptGuide.scriptCharsWithSampleAtDefaults < scriptGuide.scriptCharsAtDefaults);
      } else assert.equal(scriptGuide, undefined);
      assert.ok(!settingsGuide.optional.some(key => ['voiceGender','qwenVoice','seedAudioVoice'].includes(key)));
      if (variant.settings.voiceModel === 'seed-1.5') {
        assert.ok(sampleGuide.omit.includes('voiceGender'));
        assert.ok(settingsGuide.optional.includes('voiceDelivery') && settingsGuide.optional.includes('voiceProfile'));
      }
    }
    assert.equal((filtered.structuredContent!.reuse as {identity:string}).identity,'original_sample');
    // A caller asking for the same speaker does not need to guess how the first take was made.
    const resumed = await client.callTool({name:'list_audio_capabilities',
      arguments:{mode:'voice_only',voiceJobId:'first-take'}});
    assert.notEqual(resumed.isError,true);
    assert.deepEqual(resumed.structuredContent!.modes, selected);
    assert.deepEqual(resumed.structuredContent!.reuse, filtered.structuredContent!.reuse);
    assert.equal(filtered.structuredContent!.revision,catalog.revision);
    assert.ok(!('suggestions' in selected[0]),'reusing a speaker must not propose a substitution');
    const choices = await client.callTool({name:'list_audio_capabilities',arguments:{mode:'voice_only',withVoiceSample:true}});
    const samples = (choices.structuredContent!.modes as Array<{suggestions:unknown}>)[0].suggestions;
    assert.deepEqual(samples,[{ use:'voice_sample',recommended:{voiceModel:'seed-1.5'},economy:{voiceModel:'qwen3-1.7b'} }]);
    assert.deepEqual(seen,[]);
    const modes = raw.structuredContent!.modes as Array<typeof catalog.modes[number]>;
    const voice = modes.find(entry => entry.mode === 'voice_only')!;
    assert.equal(voice.prompt.required, false);
    assert.deepEqual((voice as any).suggestions[0],{use:'voice_preset',recommended:{voiceModel:'eleven-v4'},economy:{voiceModel:'eleven-v4-turbo'}});
    assert.equal(voice.variants[0].settings.voiceModel,'eleven-v4');
    const music = modes.find(entry=>entry.mode==='music_only')!;
    assert.equal((music as any).suggestions[0].recommended.musicModel,'lyria-3.5');
    assert.ok(!(music as any).suggestions.some(choice=>choice.economy),'exclude Vertex when only fal is enabled');
    assert.equal(modes.find(entry=>entry.mode==='song')!.variants[0].settings.soundModel,'minimax-music-3');
    const eleven = voice.variants.find(entry => entry.settings.voiceModel === 'eleven-v4')!;
    const genderVariants = voice.variants.filter(v => (v as any).settingsGuide.optional.includes('voiceGender'));
    assert.deepEqual(genderVariants.map(v => v.settings.voiceModel),['seed-1.5']);
    const guide = (eleven as any).settingsGuide;
    assert.deepEqual(guide.required,['script']);
    assert.ok(guide.optional.includes('elevenVoiceId') && guide.optional.includes('language'));
    assert.ok(!guide.optional.includes('voiceGender') && !guide.optional.includes('durationSec'));
    for (const variant of modes.find(entry=>entry.mode==='music_only')!.variants) {
      const fields = (variant as any).settingsGuide;
      assert.deepEqual(fields.required, ['mood']);
      assert.deepEqual(fields.requiredWithoutSource, ['durationSec']);
    }
    const prepare = (args:object) => client.callTool({name:'prepare_audio_generation',arguments:{surface:'audio', ...args}});
    for (const [language,script] of [['french','Regarde où passent les deux crochets.'], ['english','Watch where the two hooks go.']]) {
      const brief = {mode:voice.mode,engineId:voice.engineId,settings:{...eleven.settings,language,script}};
      const implicit = await prepare(brief);
      const explicit = await prepare({...brief,prompt:''});
      assert.equal(implicit.isError, undefined, JSON.stringify(implicit.content));
      assert.equal(implicit.structuredContent!.requestHash, explicit.structuredContent!.requestHash);
      assert.equal((implicit.structuredContent!.summary as any).settings.script, script);
    }
    for (const mode of modes.filter(entry => entry.prompt.required)) {
      const failure = await prepare({mode:mode.mode,engineId:mode.engineId});
      assert.equal(failure.isError, true, mode.mode);
      assert.equal((failure.structuredContent?.error as any)?.nextAction?.field, 'prompt', mode.mode);
    }
    assert.deepEqual(seen, ['','','',''], 'missing required sound prompts must not reach the service');
  }
});

for (const profile of ['direct', 'openai-directory'] as const) {
  test(profile + ' Audio confirmation delivers the safe voice failure in structured and text responses', async t => {
    const message = audioConfirmationFailure({
      providerFailure: { failureCode: 'voice_request_rejected' }, script: 'PRIVATE',
    }, 'refunded_wallet');
    const { client, server } = await connected(true, true, profile, {
      async confirmAudioGeneration() {
        return { jobId: 'aud_test', surface: 'audio', status: 'failed', progress: 0, message,
          priceCents: 30, currency: 'USD', paymentStatus: 'refunded_wallet', retryAfterSeconds: null };
      },
    });
    t.after(async () => { await client.close(); await server.close(); });
    const result = await client.callTool({ name: 'confirm_audio_generation',
      arguments: { quoteId: '00000000-0000-4000-8000-000000000001', confirmed: true } });
    assert.notEqual(result.isError, true);
    assert.deepEqual(JSON.parse((result.content as Array<{ text: string }>)[0].text), result.structuredContent);
    assert.match(JSON.stringify(result.structuredContent), /voice request was rejected.*returned to your wallet.*explicit user approval/);
    assert.doesNotMatch(JSON.stringify(result), /PRIVATE|moderation/);
  });
}
