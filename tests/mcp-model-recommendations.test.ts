import assert from 'node:assert/strict';
import test from 'node:test';

import { listFalEngines } from '../frontend/src/config/falEngines';
import { getAgentModelDetails } from '../frontend/src/server/agent-api/model-details';
import { recommendAgentModels } from '../frontend/src/server/agent-api/model-recommendations';
import { resolveAgentGenerationModeExecutability } from '../frontend/src/server/agent-runtime/model-executability';
import {
  listAgentModels,
  listPublicAgentGenerationEngines,
  type AgentModelCatalogDeps,
} from '../frontend/src/server/agent-api/model-catalog';
import type { EngineCaps } from '../frontend/types/engines';

test.beforeEach(context=>context.mock.timers.enable({apis: ['Date'],now: new Date('2026-10-03T12:00:00Z')}));

function candidate(
  id: string,
  options: {
    latencyTier?: 'fast' | 'standard';
    base?: number;
    resolutions?: EngineCaps['resolutions'];
    modes?: EngineCaps['modes'];
    audio?: boolean;
    maxDurationSec?: number;
  } = {},
): EngineCaps {
  const modes = options.modes ?? ['t2v'];
  const resolutions = options.resolutions ?? ['1080p'];
  return {
    id,
    label: id,
    provider: 'test',
    status: 'live',
    latencyTier: options.latencyTier ?? 'standard',
    modes,
    maxDurationSec: options.maxDurationSec ?? 10,
    resolutions,
    aspectRatios: ['16:9'],
    fps: [24],
    audio: options.audio ?? false,
    upscale4k: resolutions.includes('4k'),
    extend: false,
    motionControls: false,
    keyframes: false,
    params: {},
    inputLimits: {},
    modeCaps: Object.fromEntries(modes.map((mode) => [mode, {
      modes: [mode],
      duration: { options: [5, options.maxDurationSec ?? 10], default: 5 },
      resolution: resolutions,
      aspectRatio: ['16:9'],
      fps: [24],
      audioToggle: options.audio ?? false,
    }])),
    pricing: options.base == null ? undefined : { unit: 'sec', base: options.base, currency: 'USD' },
    updatedAt: '2026-07-11T00:00:00.000Z',
    ttlSec: 300,
    availability: 'available',
  };
}

function deps(engines: EngineCaps[]): AgentModelCatalogDeps {
  return {
    async listEngines() {
      return engines;
    },
    surfaceByEngineId() {
      return 'video';
    },
  };
}

function realRegistryDeps(): AgentModelCatalogDeps {
  const entries = listFalEngines();
  return {
    async listEngines() {
      return entries.map((entry) => entry.engine);
    },
    surfaceByEngineId(id) {
      const entry = entries.find((candidate) => candidate.id === id);
      if (!entry) return null;
      return entry.category === 'image' ? 'image' : 'video';
    },
  };
}

test('Sora remains historical by exact choice and cannot generate or be recommended', async () => {
  const catalogDeps = realRegistryDeps();
  const discovery = await listAgentModels({}, catalogDeps);
  const executable = await listPublicAgentGenerationEngines(catalogDeps);
  for (const id of ['sora-2', 'sora-2-pro']) {
    assert.equal(discovery.some((model) => model.id === id), false, id);
    const exact = await listAgentModels({ id }, catalogDeps);
    assert.equal(exact.length, 1, id);
    assert.equal(exact[0].lifecycle, 'deep_legacy', id);
    assert.equal(exact[0].recommendedByDefault, false, id);
    assert.equal(exact[0].generationEnabled, false, id);
    assert.equal(executable.some((entry) => entry.engine.id === id), false, id);
    const recommendations = await recommendAgentModels({ id, preferredModelIds: [id] }, catalogDeps);
    assert.deepEqual(recommendations.recommendations, [], id);
    const details = await getAgentModelDetails(id, catalogDeps);
    assert.ok(details.promptingSources.some((source) => source.provider === 'OpenAI'), id);
  }
});

test('an explicit Pika preference cannot restore archived execution', async () => {
  for (const input of [{ preferredModelIds: ['pika-text-to-video'] }, { id: 'pika-text-to-video' }]) {
    const result = await recommendAgentModels({ ...input, mode: 't2v' }, realRegistryDeps());
    assert.equal(result.recommendations.some(item => item.model.id === 'pika-text-to-video'), false);
  }
});

test('explicit preference never restores legacy or archived models to recommendations', async () => {
  const catalogDeps = realRegistryDeps();
  const [legacy] = await listAgentModels({ id: 'wan-2-6' }, catalogDeps);
  assert.equal(legacy.lifecycle, 'legacy');
  assert.equal(legacy.generationEnabled, true);

  for (const id of ['wan-2-6', 'sora-2']) {
    const preferred = await recommendAgentModels({ preferredModelIds: [id] }, catalogDeps);
    assert.equal(preferred.recommendations.some((entry) => entry.model.id === id), false);
    const exact = await recommendAgentModels({ id, preferredModelIds: [id] }, catalogDeps);
    assert.deepEqual(exact.recommendations, []);
  }
});

test('current editorial references lead broad matches while Pika stays historical', async () => {
  const catalogDeps = deps([candidate('pika-text-to-video'),candidate('minimax-h3'),candidate('seedance-2-5'),candidate('wan-3'),candidate('kling-o3-pro')]);
  const broad = await recommendAgentModels({surface: 'video'},catalogDeps);
  assert.deepEqual(new Set(broad.recommendations.map(entry=>entry.model.id)),new Set(['seedance-2-5','wan-3','kling-o3-pro']));
  assert.ok(broad.recommendations.every(entry=>entry.editorialGuidance?.level==='reference'));
  assert.ok(broad.recommendations.every(entry=>entry.reasons.some(reason=>/editorial/i.test(reason))));
  const discoverable = await listAgentModels({id: 'pika-text-to-video'},catalogDeps);
  assert.equal(discoverable[0]?.id,'pika-text-to-video');
  const explicit = await recommendAgentModels({preferredModelIds: ['pika-text-to-video']},catalogDeps);
  assert.equal(explicit.recommendations.some(item=>item.model.id==='pika-text-to-video'),false);
  assert.equal(discoverable[0]?.generationEnabled,false);
  const details = await getAgentModelDetails('pika-text-to-video',catalogDeps);
  assert.equal(details.editorialGuidance?.level,'on_request');
});

test('explicit executable choice outranks editorial and soft priorities while exclusions and hard caps win', async () => {
  const catalogDeps = deps([candidate('seedance-2-5',{latencyTier: 'fast',modes: ['t2v','ref2v']}),candidate('explicit-choice-fixture')]);
  const preferred = await recommendAgentModels({preferredModelIds: ['explicit-choice-fixture'],priorities: ['speed']},catalogDeps);
  assert.equal(preferred.recommendations[0]?.model.id,'explicit-choice-fixture');
  const incompatible = await recommendAgentModels({mode: 'ref2v',referenceImages: true,preferredModelIds: ['explicit-choice-fixture']},catalogDeps);
  assert.deepEqual(incompatible.recommendations.map(entry=>entry.model.id),['seedance-2-5']);
  const excluded = await recommendAgentModels({preferredModelIds: ['explicit-choice-fixture'],excludedModelIds: ['explicit-choice-fixture']},catalogDeps);
  assert.deepEqual(excluded.recommendations.map(entry=>entry.model.id),['seedance-2-5']);
  const unavailable = await recommendAgentModels({},deps([{...candidate('seedance-2-5'),availability: 'unavailable'},candidate('minimax-h3')]));
  assert.deepEqual(unavailable.recommendations.map(entry=>entry.model.id),['minimax-h3']);
});

test('editorial reference preference never outweighs requested capabilities or automatically reviews new versions', async () => {
  const catalogDeps = deps([candidate('seedance-2-5',{modes: ['t2v']}),candidate('minimax-h3',{modes: ['ref2v']}),candidate('seedance-new',{modes: ['ref2v']})]);
  const result = await recommendAgentModels({mode: 'ref2v',referenceImages: true},catalogDeps);
  assert.deepEqual(result.recommendations.map(entry=>entry.model.id),['minimax-h3','seedance-new']);
  assert.equal(result.recommendations[1].editorialGuidance?.reviewStatus,'unreviewed');
  const specific = await recommendAgentModels({priorities: ['speed']},deps([candidate('seedance-2-5'),candidate('minimax-h3',{latencyTier: 'fast'})]));
  assert.equal(specific.recommendations[0]?.model.id,'minimax-h3');
});

test('Nano Banana 3 leads compatible image recommendations and Nano Banana 2 stays executable by ID', async context => {
  context.mock.timers.setTime(new Date('2026-12-09T12:00:00Z').getTime());
  const catalogDeps = realRegistryDeps();
  for (const mode of ['t2i', 'i2i'] as const) {
    const { recommendations } = await recommendAgentModels({ surface: 'image', mode }, catalogDeps);
    assert.equal(recommendations[0]?.model.id, 'nano-banana-3');
    assert.ok(!recommendations.some(({ model }) => model.id === 'nano-banana-2'));
  }
  const eligible = await listPublicAgentGenerationEngines(catalogDeps);
  assert.ok(eligible.some(({ engine }) => engine.id === 'nano-banana-2'));

  const [older] = await listAgentModels({ id: 'nano-banana-2' }, catalogDeps);
  assert.equal(older.lifecycle, 'legacy');
  assert.equal(older.generationEnabled, true);
  assert.deepEqual(older.successor, { id: 'nano-banana-3', slug: 'nano-banana-3' });
  assert.equal(older.recommendedByDefault, false);
});

test('an overdue editorial review stops boosting a reference while on-request models remain explicit', async context => {
  context.mock.timers.setTime(new Date('2027-01-02T00:00:00Z').getTime());
  const result=await recommendAgentModels({},deps([candidate('wan-3'),candidate('alpha'),candidate('pika-text-to-video')]));
  assert.deepEqual(result.recommendations.map(entry=>entry.model.id),['alpha','wan-3']);
  assert.equal(result.recommendations[1].editorialGuidance?.reviewStatus,'review_due');
  assert.ok(result.recommendations[1].tradeoffs.some(reason=>/does not boost/i.test(reason)));
});

test('H3 Max recommendations derive executable creation, reference and source operations from the shared runtime', async () => {
  const catalogDeps: AgentModelCatalogDeps = {
    ...realRegistryDeps(),
    isModeExecutable: (engine, mode) => resolveAgentGenerationModeExecutability(engine, mode, {
      bytePlusEnabled: false,
      bytePlusApiKey: '',
      falApiKey: 'test-credential-no-network',
      providerEnv: {},
    }).executable,
  };
  const details = await getAgentModelDetails('minimax-h3-max', catalogDeps);
  assert.equal(details.lifecycle, 'current');
  assert.deepEqual(details.modes.map((mode) => mode.mode), ['t2v', 'i2v', 'ref2v', 'v2v']);
  const sourceOperations = details.modes.find((mode) => mode.mode === 'v2v')?.operations;
  assert.deepEqual(sourceOperations?.map(({ operation, durationPolicy }) => ({ operation, durationPolicy })), [
    { operation: 'h3-recast', durationPolicy: 'source_video' },
    { operation: 'h3-relight', durationPolicy: 'source_video' },
  ]);
  assert.deepEqual(details.modes.flatMap((mode) => mode.operations?.map(({ operation }) => operation) ?? []),
    ['h3-recast', 'h3-relight'], 'deferred H3 Extend, Insert and Reframe must not be advertised');
  assert.equal(details.modes[0].audio, 'always_generated');
  assert.deepEqual(details.modes[0].resolutions, ['480P', '768P', '1080P']);
  assert.ok(details.modes[0].settings.some((setting) => setting.key === 'promptExpansionMode'));
  assert.equal(details.guidance?.bestFor.includes('reference_guided'), true);
  assert.equal(details.links.examples, 'https://maxvideoai.com/examples/hailuo');
  const recommendation = await recommendAgentModels({ id: 'minimax-h3-max', useCase: 'product_video' }, catalogDeps);
  assert.equal(recommendation.recommendations[0]?.model.id, 'minimax-h3-max');
  assert.ok(recommendation.recommendations[0].reasons.some((reason) => reason.includes('Reviewed guidance')));
  assert.equal((await recommendAgentModels({ id: 'minimax-h3-max', mode: 'ref2v' }, catalogDeps)).recommendations[0]?.model.id, 'minimax-h3-max');
  const sourceRecommendation = await recommendAgentModels({ id: 'minimax-h3-max', mode: 'v2v' }, catalogDeps);
  assert.deepEqual(sourceRecommendation.recommendations.map(({ model }) => ({ id: model.id, modes: model.modes })),
    [{ id: 'minimax-h3-max', modes: ['v2v'] }]);
  for (const mode of ['extend', 'reframe'] as const) {
    assert.deepEqual((await recommendAgentModels({ id: 'minimax-h3-max', mode }, catalogDeps)).recommendations, [], mode);
  }
});

test('recommendations keep explicit capabilities as hard constraints and cap stable ties at three', async () => {
  const catalogDeps = deps([
    candidate('hidden-by-mode', { modes: ['t2v'] }),
    candidate('charlie', { modes: ['ref2v'], audio: true, maxDurationSec: 12 }),
    candidate('bravo', { modes: ['ref2v'], audio: true, maxDurationSec: 12 }),
    candidate('alpha', { modes: ['ref2v'], audio: true, maxDurationSec: 12 }),
    candidate('delta', { modes: ['ref2v'], audio: true, maxDurationSec: 12 }),
  ]);
  const input = {
    surface: 'video' as const,
    mode: 'ref2v' as const,
    audio: true,
    referenceImages: true,
    maxDurationSec: 10,
  };

  const first = await recommendAgentModels(input, catalogDeps);
  const second = await recommendAgentModels(input, catalogDeps);

  assert.deepEqual(first, second);
  assert.deepEqual(first.recommendations.map((entry) => entry.model.id), ['alpha', 'bravo', 'charlie']);
  assert.equal(first.recommendations.length, 3);
  assert.equal(first.recommendations.some((entry) => entry.model.id === 'hidden-by-mode'), false);
  assert.ok(first.recommendations[0].reasons.some((reason) => reason.includes('ref2v')));
});

test('real MiniMax H3 recommendations agree with current per-mode model details', async () => {
  const catalogDeps = realRegistryDeps();
  const details = await getAgentModelDetails('minimax-h3', catalogDeps);
  const t2vDetails = details.modes.find((entry) => entry.mode === 't2v');
  const i2vDetails = details.modes.find((entry) => entry.mode === 'i2v');
  assert.ok(t2vDetails);
  assert.ok(i2vDetails);
  assert.ok(t2vDetails.aspectRatios.includes('16:9'));
  assert.deepEqual(i2vDetails.aspectRatios, []);

  const incompatible = await recommendAgentModels(
    { id: 'minimax-h3', mode: 'i2v', aspectRatio: '16:9' },
    catalogDeps,
  );
  assert.deepEqual(incompatible.recommendations, []);
  assert.doesNotMatch(JSON.stringify(incompatible), /Supports the requested 16:9 aspect ratio/);

  const compatible = await recommendAgentModels(
    { id: 'minimax-h3', mode: 't2v', aspectRatio: '16:9' },
    catalogDeps,
  );
  assert.equal(compatible.recommendations[0].model.id, 'minimax-h3');
  assert.deepEqual(compatible.recommendations[0].model.modes, ['t2v']);
  assert.deepEqual(compatible.recommendations[0].model.aspectRatios, t2vDetails.aspectRatios);
  assert.ok(compatible.recommendations[0].reasons.some((reason) => reason.includes('16:9')));
});

test('compatible preferences lead while exclusions and incompatible preferences stay out', async () => {
  const catalogDeps = deps([
    candidate('alpha-fast', { latencyTier: 'fast' }),
    candidate('zulu-preferred'),
    candidate('not-compatible', { modes: ['i2v'] }),
  ]);
  const result = await recommendAgentModels(
    {
      mode: 't2v',
      priorities: ['speed'],
      preferredModelIds: ['zulu-preferred', 'not-compatible', 'does-not-exist'],
      excludedModelIds: ['alpha-fast'],
    },
    catalogDeps,
  );

  assert.deepEqual(result.recommendations.map((entry) => entry.model.id), ['zulu-preferred']);
  assert.ok(result.recommendations[0].reasons.some((reason) => /preferred/i.test(reason)));
  assert.equal(result.recommendations.some((entry) => entry.model.id === 'not-compatible'), false);
});

test('factual priorities and reviewed use cases provide deterministic ranking reasons', async () => {
  const catalogDeps = deps([
    candidate('fast', { latencyTier: 'fast' }),
    candidate('four-k', { resolutions: ['1080p', '4k'] }),
    candidate('audio', { audio: true }),
    candidate('reference', { modes: ['ref2v'] }),
    candidate('long', { maxDurationSec: 30 }),
    candidate('minimax-h3', { modes: ['ref2v'], audio: true, maxDurationSec: 15, resolutions: ['2K'] }),
  ]);

  const cases = [
    { input: { priorities: ['speed' as const] }, id: 'fast', reason: /fast latency/i },
    { input: { priorities: ['highest_resolution' as const] }, id: 'four-k', reason: /4K-class/i },
    { input: { priorities: ['native_audio' as const] }, id: 'minimax-h3', reason: /generated audio/i },
    { input: { priorities: ['reference_control' as const] }, id: 'minimax-h3', reason: /reference image/i },
    { input: { priorities: ['longer_clips' as const] }, id: 'long', reason: /longer clip/i },
    { input: { useCase: 'multi_shot' as const }, id: 'minimax-h3', reason: /multi_shot/i },
  ];

  for (const entry of cases) {
    const result = await recommendAgentModels(entry.input, catalogDeps);
    assert.equal(result.recommendations[0].model.id, entry.id);
    assert.ok(result.recommendations[0].reasons.some((reason) => entry.reason.test(reason)));
  }
});

test('recommendation reasons stay unique when requested capabilities are also priorities', async () => {
  const result = await recommendAgentModels(
    {
      surface: 'video',
      mode: 'ref2v',
      audio: true,
      referenceImages: true,
      priorities: ['native_audio', 'reference_control'],
    },
    deps([candidate('audio-reference', { modes: ['ref2v'], audio: true })]),
  );

  const reasons = result.recommendations[0]?.reasons ?? [];
  assert.equal(reasons.filter((reason) => reason === 'Supports generated audio.').length, 1);
  assert.equal(reasons.filter((reason) => reason === 'Accepts reference image input.').length, 1);
  assert.equal(new Set(reasons).size, reasons.length);
});

test('reviewed use-case matches favor editorial references before the discovery tie-breaker', async () => {
  const result = await recommendAgentModels(
    { surface: 'video', mode: 'ref2v', useCase: 'multi_shot', referenceImages: true },
    deps([
      candidate('minimax-h3', { modes: ['ref2v'], audio: true, maxDurationSec: 15 }),
      candidate('seedance-2-5', { modes: ['ref2v'], audio: true, maxDurationSec: 30 }),
    ]),
  );

  assert.deepEqual(result.recommendations.map((entry) => entry.model.id), [
    'seedance-2-5',
    'minimax-h3',
  ]);
});

test('an open shortlist keeps one representative per authored model family', async () => {
  const result = await recommendAgentModels(
    { surface: 'video', mode: 't2v' },
    deps([
      candidate('kling-3-pro'),
      candidate('kling-3-standard', { latencyTier: 'fast' }),
      candidate('zulu-a'),
      candidate('zulu-b'),
    ]),
  );

  assert.deepEqual(result.recommendations.map((entry) => entry.model.id), [
    'kling-3-pro',
    'zulu-a',
    'zulu-b',
  ]);
});

test('declared priority order can invert ranking between verified dimensions', async () => {
  const catalogDeps = deps([
    candidate('fast-hd', { latencyTier: 'fast', resolutions: ['1080p'] }),
    candidate('standard-four-k', { latencyTier: 'standard', resolutions: ['1080p', '4k'] }),
  ]);

  const speedFirst = await recommendAgentModels(
    { priorities: ['speed', 'highest_resolution'] },
    catalogDeps,
  );
  const resolutionFirst = await recommendAgentModels(
    { priorities: ['highest_resolution', 'speed'] },
    catalogDeps,
  );

  assert.equal(speedFirst.recommendations[0].model.id, 'fast-hd');
  assert.equal(resolutionFirst.recommendations[0].model.id, 'standard-four-k');
});

test('cost intent always routes to current project budgeting without static price ranking or tier labels', async () => {
  const firstDeps = deps([
    candidate('alpha', { base: 0.99 }),
    candidate('bravo', { base: 0.01 }),
    candidate('charlie', { base: 0.49 }),
  ]);
  const secondDeps = deps([
    candidate('alpha', { base: 0.01 }),
    candidate('bravo', { base: 0.99 }),
    candidate('charlie', { base: 0.49 }),
  ]);
  const input = { priorities: ['lower_cost' as const], budgetCeilingCents: 5_000 };

  const first = await recommendAgentModels(input, firstDeps);
  const second = await recommendAgentModels(input, secondDeps);

  assert.deepEqual(first, second);
  assert.equal(first.nextAction, 'calculate_project_budget');
  assert.ok(first.recommendations.every((entry) => entry.nextAction === 'calculate_project_budget'));
  assert.match(first.message ?? '', /calculate current comparable scenarios/i);
  assert.doesNotMatch(JSON.stringify(first), /0\.01|0\.49|0\.99|economy|balanced|premium/i);
});

test('advice leaves the final model choice with the user before any quote preparation', async () => {
  const result = await recommendAgentModels(
    {
      useCase: 'cinematic_story',
      priorities: ['reference_control'],
    },
    deps([
      candidate('story-model', { modes: ['ref2v'] }),
      candidate('alternate-model', { modes: ['ref2v'] }),
    ]),
  );

  assert.equal(result.nextAction as string, 'discuss_and_choose');
  assert.ok(result.recommendations.every((entry) => (entry.nextAction as string) === 'discuss_and_choose'));
  assert.match(result.message ?? '', /user.*choose|choose.*user/i);
  assert.doesNotMatch(JSON.stringify(result), /prepare_generation/);
});

test('an incompatible request returns an explicit clarification next action', async () => {
  const result = await recommendAgentModels(
    { surface: 'video', mode: 'ref2v', referenceImages: true },
    deps([candidate('text-only')]),
  );

  assert.deepEqual(result, {
    recommendations: [],
    nextAction: 'clarify_requirements',
    message: 'No public model matches all requested capabilities. Relax or clarify one or more requirements.',
  });
});

test('recommendations cannot revive a declared mode that has no executable mode caps', async () => {
  const sora = {
    ...candidate('sora-2-pro'),
    modes: ['t2v', 'i2v', 'ref2v'] as EngineCaps['modes'],
    modeCaps: {
      t2v: {
        modes: ['t2v'] as const,
        duration: { options: [4, 8, 12], default: 4 },
        resolution: ['720p', '1080p'],
        aspectRatio: ['16:9', '9:16'],
      },
      i2v: {
        modes: ['i2v'] as const,
        duration: { options: [4, 8, 12], default: 4 },
        resolution: ['720p', '1080p'],
        aspectRatio: ['16:9', '9:16'],
      },
    },
  } satisfies EngineCaps;
  const result = await recommendAgentModels(
    { surface: 'video', mode: 'ref2v', referenceImages: true, preferredModelIds: ['sora-2-pro'] },
    deps([sora]),
  );
  assert.deepEqual(result.recommendations, []);
  assert.equal(result.nextAction, 'clarify_requirements');
});

test('recommendations exclude public models disabled in the connected environment', async () => {
  const enabled = candidate('enabled');
  const disabled = candidate('disabled');
  const catalogDeps: AgentModelCatalogDeps = {
    ...deps([disabled, enabled]),
    isEngineExecutable(engine) {
      return engine.id !== 'disabled';
    },
  };

  const result = await recommendAgentModels(
    { surface: 'video', mode: 't2v', preferredModelIds: ['disabled'] },
    catalogDeps,
  );

  assert.deepEqual(result.recommendations.map((entry) => entry.model.id), ['enabled']);
});


test('compatible open video requests recommend HappyWan, with explicit model and budget decisions preserved', async () => {
  const catalog = realRegistryDeps();
  for (const mode of ['t2v', 'i2v', 'ref2v', 'extend'] as const) {
    const result = await recommendAgentModels({ surface: 'video', mode, resolution: '720p' }, catalog);
    assert.equal(result.recommendations[0]?.model.id, 'happywan', mode);
    assert.equal(result.nextAction, 'discuss_and_choose');
  }
  const exact = await recommendAgentModels({ id: 'wan-3', mode: 't2v' }, catalog);
  assert.deepEqual(exact.recommendations.map(({ model }) => model.id), ['wan-3']);
  const prime = await recommendAgentModels({ preferredModelIds: ['happywan-prime'], mode: 't2v' }, catalog);
  assert.equal(prime.recommendations[0]?.model.id, 'happywan-prime');
  const fourK = await recommendAgentModels({ surface: 'video', mode: 't2v', resolution: '4k' }, catalog);
  assert.ok(fourK.recommendations.length);
  assert.ok(fourK.recommendations.every(({ model }) => !model.id.startsWith('happywan')));
  const priced = await recommendAgentModels({ mode: 't2v', priorities: ['lower_cost'] }, catalog);
  assert.equal(priced.nextAction, 'calculate_project_budget');
});

test('current open MCP recommendations follow the reviewed workspace order, preserving explicit priorities', async context => {
  context.mock.timers.setTime(new Date('2026-12-14T08:00:00Z').getTime());
  const catalog=realRegistryDeps();
  const ids=async (input:Parameters<typeof recommendAgentModels>[0])=>(await recommendAgentModels(input,catalog)).recommendations.map(r=>r.model.id);
  for (const mode of ['t2v', undefined] as const) {
    assert.deepEqual(await ids({surface:'video',mode}),['happywan','seedance-2-5','kling-v4']);
  }
  assert.deepEqual((await ids({surface:'image',mode:'t2i'})).slice(0,2),['nano-banana-3','seedream']);
  assert.deepEqual((await ids({surface:'video',mode:'t2v',excludedModelIds:['happywan']})).slice(0,2),['seedance-2-5','kling-v4']);
  assert.equal((await ids({surface:'video',mode:'t2v',preferredModelIds:['wan-3']}))[0],'wan-3');
  assert.equal((await ids({surface:'video',mode:'t2v',priorities:['highest_resolution']})).includes('happywan'),false);
  const unavailable={...catalog,isModeExecutable:(engine:EngineCaps,mode:string)=>engine.id!=='happywan'||mode!=='ref2v'};
  const refs=await recommendAgentModels({surface:'video',mode:'ref2v'},unavailable);
  assert.ok(!refs.recommendations.some(row=>row.model.id==='happywan'));
  assert.ok(refs.recommendations.every(row=>row.model.modes.includes('ref2v')));
  const specific=await recommendAgentModels({surface:'video',mode:'t2v',useCase:'multi_shot'},deps([candidate('minimax-h3'),candidate('wan-3')]));
  assert.equal(specific.recommendations[0].model.id,'minimax-h3','A reviewed task fit outranks a generic editorial label');
  context.mock.timers.setTime(new Date('2027-03-14T00:00:00Z').getTime());
  const expired=await recommendAgentModels({surface:'video',mode:'t2v'},deps([candidate('wan-3'),candidate('alpha')]));
  assert.equal(expired.recommendations[0].model.id,'alpha','Expired workspace and editorial reviews cannot boost a candidate');
});

test('presenter shots and changes to an existing clip keep the reviewed preference within the brief', async context => {
  context.mock.timers.setTime(Date.parse('2026-12-18T02:00:00Z'));
  const catalog = realRegistryDeps();
  const ids = async (input: Parameters<typeof recommendAgentModels>[0]) =>
    (await recommendAgentModels(input, catalog)).recommendations.map(({ model }) => model.id);
  const portrait = { surface: 'video', mode: 'ref2v', referenceImages: true, audio: true } as const;
  const modify = { surface: 'video', mode: 'v2v', useCase: 'source_edit' } as const;
  for (const useCase of ['character_scene', 'social_video', 'product_video'] as const) {
    assert.equal((await ids({ ...portrait, useCase }))[0], 'happywan', useCase);
  }
  assert.equal((await ids({ ...portrait, useCase: 'character_scene', maxDurationSec: 45 }))[0], 'happywan');
  assert.equal((await ids(modify))[0], 'happywan');
  assert.equal((await ids({ ...modify, audio: true }))[0], 'happywan');
  assert.equal((await ids({ ...modify, preferredModelIds: ['wan-3'] }))[0], 'wan-3');
  assert.equal((await ids({ ...modify, id: 'magi-2' }))[0], 'magi-2');
  assert.equal((await ids({ ...portrait, useCase: 'character_scene', preferredModelIds: ['seedance-2-5'] }))[0], 'seedance-2-5');
  assert.ok(!(await ids({ ...portrait, useCase: 'character_scene', excludedModelIds: ['happywan'] })).includes('happywan'));
  assert.equal((await ids({ ...portrait, useCase: 'multi_shot' }))[0], 'seedance-2-5');
  assert.ok(!(await ids({ ...modify, excludedModelIds: ['happywan'] })).includes('happywan'));
  assert.ok(!(await ids({ ...portrait, useCase: 'character_scene', maxDurationSec: 46 })).includes('happywan'));
  assert.ok(!(await ids({ ...modify, resolution: '4k' })).includes('happywan'));
  assert.equal((await recommendAgentModels({ ...modify, priorities: ['lower_cost'] }, catalog)).nextAction, 'calculate_project_budget');
  const details = await getAgentModelDetails('happywan', catalog);
  assert.match(JSON.stringify(details.guidance), /portrait/i);
  assert.match(JSON.stringify(details.guidance), /gesture/i);
  assert.match(JSON.stringify(details.guidance), /original/i);
});

test('a photo-guided edit keeps eligible alternatives and the explicitly requested model', async context => {
  context.mock.timers.setTime(Date.parse('2026-12-18T02:00:00Z'));
  const catalog = realRegistryDeps();
  const edit = { surface: 'video', mode: 'v2v', useCase: 'source_edit', referenceImages: true } as const;
  const ids = async (input: Parameters<typeof recommendAgentModels>[0]) =>
    (await recommendAgentModels(input, catalog)).recommendations.map(({ model }) => model.id);
  assert.equal((await ids(edit))[0], 'happywan');
  for (const id of ['kling-v4', 'magi-2', 'wan-3']) {
    assert.deepEqual(await ids({ ...edit, id }), [id]);
  }
  for (const id of ['gemini-omni-flash', 'flux-3']) assert.deepEqual(await ids({ ...edit, id }), []);
  assert.deepEqual(await ids({ ...edit, mode: undefined, id: 'kling-v4' }), ['kling-v4']);
  assert.deepEqual(await ids({ ...edit, mode: undefined, id: 'flux-3' }), []);
  const alternatives = await ids({ ...edit, excludedModelIds: ['happywan', 'happywan-prime'] });
  assert.ok(alternatives.length > 0);
  assert.ok(alternatives.every(id => !id.startsWith('happywan')));
  assert.deepEqual(await ids({ ...edit, id: 'kling-v4', mode: 't2v', useCase: undefined }), []);
});

test('a silent edit or no added photo keeps optional controls, not mandatory inputs', async context => {
  context.mock.timers.setTime(Date.parse('2026-12-18T02:00:00Z'));
  const catalog = realRegistryDeps();
  const edit = { surface: 'video', mode: 'v2v', useCase: 'source_edit' } as const;
  const matches = async (input: Parameters<typeof recommendAgentModels>[0]) =>
    (await recommendAgentModels(input, catalog)).recommendations;
  for (const constraints of [{ audio: false }, { referenceImages: false }, { audio: false, referenceImages: false }]) {
    const [first] = await matches({ ...edit, ...constraints });
    assert.equal(first?.model.id, 'happywan', JSON.stringify(constraints));
    assert.deepEqual(first.model.modes, ['v2v']);
    assert.equal(first.model.audio, true, 'capability remains available');
    assert.equal(first.model.referenceImages, true, 'extra guides remain available');
    if (constraints.audio === false) assert.match(first.reasons.join(' '), /settings[.]audio=false/);
    if (constraints.referenceImages === false) assert.match(first.reasons.join(' '), /no image.*required/i);
  }
  assert.deepEqual(await matches({ ...edit, audio: false, id: 'kling-v4' }), []);
  assert.deepEqual(await matches({ ...edit, referenceImages: false, id: 'minimax-h3-max' }), []);
  assert.deepEqual(await matches({ mode: 'i2v', referenceImages: false, id: 'happywan' }), []);
  assert.deepEqual(await matches({ mode: 'ref2v', referenceImages: false, id: 'kling-o3-pro' }), []);
  assert.equal((await matches({ mode: 'ref2v', referenceImages: false, id: 'happywan' }))[0]?.model.id, 'happywan');
  assert.equal((await matches({ ...edit, id: 'magi-2', audio: false, referenceImages: false }))[0]?.model.id, 'magi-2');
  assert.equal((await matches({ ...edit, id: 'luma-ray-3-2', audio: false }))[0]?.model.id, 'luma-ray-3-2');
  assert.ok(!(await matches({ ...edit, audio: false, resolution: '4k' })).some(({ model }) => model.id === 'happywan'));
  assert.ok(!(await matches({ ...edit, audio: false, excludedModelIds: ['happywan'] })).some(({ model }) => model.id === 'happywan'));
  assert.deepEqual(await listAgentModels({ mode: 'v2v', id: 'happywan', audio: false }, catalog), []);
  assert.deepEqual(await listAgentModels({ mode: 'v2v', id: 'happywan', referenceImages: false }, catalog), []);
});

test('video source edits check the edit mode even when the host only supplies the use case', async context => {
  context.mock.timers.setTime(Date.parse('2026-12-18T02:00:00Z'));
  const catalog = realRegistryDeps();
  const brief = { surface: 'video', useCase: 'source_edit', referenceImages: false, audio: false } as const;
  const { recommendations } = await recommendAgentModels(brief, catalog);
  assert.equal(recommendations[0]?.model.id, 'happywan');
  assert.ok(recommendations.every(({ model }) => model.modes.length === 1 && model.modes[0] === 'v2v'));
  assert.deepEqual((await recommendAgentModels({ ...brief, id: 'flux-3' }, catalog)).recommendations, []);
  const next = await recommendAgentModels({ ...brief, mode: 'extend', id: 'happywan' }, catalog);
  assert.deepEqual(next.recommendations[0]?.model.modes, ['extend']);
  const image = await recommendAgentModels({ surface: 'image', useCase: 'source_edit', mode: 'i2i' }, catalog);
  assert.ok(image.recommendations.length && image.recommendations.every(({ model }) => model.surface === 'image'));
});

test('inherited framing and source timing do not confer selectable reframing or a shorter source minimum', async context => {
  context.mock.timers.setTime(Date.parse('2026-12-18T02:00:00Z'));
  const catalog = realRegistryDeps();
  const edit = { surface: 'video', useCase: 'source_edit', id: 'happywan' } as const;
  const fits = async (input: Partial<Parameters<typeof recommendAgentModels>[0]>) =>
    (await recommendAgentModels({ ...edit, ...input }, catalog)).recommendations;
  assert.deepEqual(await fits({ maxDurationSec: 1.99 }), []);
  assert.deepEqual(await fits({ maxDurationSec: 45.01 }), []);
  for (const maxDurationSec of [2, 4.132, 45]) {
    assert.equal((await fits({ maxDurationSec }))[0]?.model.id, 'happywan');
  }
  assert.deepEqual(await fits({ aspectRatio: '9:16' }), []);
  assert.deepEqual(await fits({ id: 'gemini-omni-flash', aspectRatio: '9:16' }), []);
  assert.equal((await fits({ id: 'wan-3', aspectRatio: '9:16' }))[0]?.model.id, 'wan-3');
  const facts = await getAgentModelDetails('happywan', catalog);
  const editFacts = facts.modes.find(({ mode }) => mode === 'v2v')!;
  assert.equal(editFacts.inheritsSourceFraming, true);
  assert.ok(!editFacts.settings.some(({ key }) => key === 'aspectRatio'));
  assert.ok(facts.modes.every(m => m.mode === 'v2v' || !m.inheritsSourceFraming));
  const result = await recommendAgentModels({ ...edit, aspectRatio: '9:16', maxDurationSec: 45 }, catalog);
  assert.match(result.message, /source.*aspectRatio.*refram/i);
});

test('one executable mode must satisfy the full brief when a capability can be switched off', async () => {
  const split = candidate('split-sound', { modes: ['t2v', 'i2v'], audio: true, resolutions: ['720p', '1080p'] });
  const catalog = deps([{
    ...split,
    modeCaps: {
      t2v: { ...split.modeCaps!.t2v!, audioToggle: true, resolution: ['720p'] },
      i2v: { ...split.modeCaps!.i2v!, audioToggle: false, resolution: ['1080p'] },
    },
  }]);
  assert.deepEqual((await recommendAgentModels({ audio: false, resolution: '1080p' }, catalog)).recommendations, []);
  assert.deepEqual((await recommendAgentModels({ audio: false, referenceImages: true }, catalog)).recommendations, []);
  const [first] = (await recommendAgentModels({ audio: false }, catalog)).recommendations;
  assert.deepEqual(first.model.modes, ['t2v']);
  assert.deepEqual(first.model.resolutions, ['720p']);
  const hidden = { ...catalog, isModeExecutable: (_engine: EngineCaps, mode: string) => mode !== 't2v' };
  assert.deepEqual((await recommendAgentModels({ audio: false }, hidden)).recommendations, []);
});

test('owner Modify preferences put compatible HappyWan ahead of Wan 3 while honoring an explicit choice', async context => {
  context.mock.timers.setTime(new Date('2026-12-08T12:00:00Z').getTime());
  const catalog = deps(['gemini-omni-flash', 'kling-o3-standard', 'kling-o3-pro', 'wan-3', 'wan-3-prime', 'luma-ray-3-2', 'happywan-prime', 'happywan']
    .map(id => candidate(id, { modes: ['v2v', 'extend'] })));
  const modify = await recommendAgentModels({ mode: 'v2v' }, catalog);
  assert.deepEqual(modify.recommendations.map(item => item.model.id), ['happywan', 'happywan-prime', 'wan-3']);
  assert.ok(modify.recommendations.every(item => item.tradeoffs.some(reason => /editing an existing clip/i.test(reason))));
  const explicit = await recommendAgentModels({ mode: 'v2v', preferredModelIds: ['wan-3'] }, catalog);
  assert.equal(explicit.recommendations[0]?.model.id, 'wan-3');
  const excluded = await recommendAgentModels({ mode: 'v2v', excludedModelIds: ['happywan'] }, catalog);
  assert.deepEqual(excluded.recommendations.slice(0, 2).map(item => item.model.id), ['happywan-prime', 'wan-3']);
  const extend = await recommendAgentModels({ mode: 'extend' }, catalog);
  assert.ok(extend.recommendations.every(item => !item.reasons.some(reason => /Owner's Modify/.test(reason))));
});

test('cinema and multi-shot briefs prefer Seedance 2.6 in the existing Seedance slot only', async t => {
  t.mock.timers.setTime(Date.parse('2026-12-19T12:00:00Z'));
  const catalog = realRegistryDeps();
  const ids = async (input: Parameters<typeof recommendAgentModels>[0], deps = catalog) =>
    (await recommendAgentModels(input, deps)).recommendations.map(r => r.model.id);
  const base = { surface: 'video', maxDurationSec: 30, resolution: '720p' } as const;
  const previous = 'seedance-2-5';
  const latest = 'seedance-2-6';
  for (const useCase of ['cinematic_story', 'multi_shot'] as const) {
    for (const mode of [undefined, 't2v', 'i2v', 'ref2v'] as const) {
      const brief = { ...base, useCase, mode, ...(mode === 'ref2v' ? { referenceImages: true } : {}) };
      const fallback = await ids({ ...brief, excludedModelIds: [latest] });
      assert.ok(fallback.includes(previous), useCase + '/' + mode);
      assert.deepEqual(await ids(brief), fallback.map(id => id === previous ? latest : id));
      assert.deepEqual(await ids({ ...brief, id: previous }), [previous]);
      assert.equal((await ids({ ...brief, preferredModelIds: [previous] }))[0], previous);
    }
  }
  const story = { ...base, mode: 'ref2v', useCase: 'cinematic_story', referenceImages: true } as const;
  assert.equal((await ids({ ...story, resolution: '4k' }))[0], latest);
  assert.equal((await ids({ ...story, resolution: '480p' }))[0], previous);
  assert.ok(!(await ids({ ...story, maxDurationSec: 31 })).includes(latest));
  const restricted = { ...catalog, isModeExecutable: (engine: EngineCaps, mode: string) =>
    engine.id !== latest || mode !== 'ref2v' };
  assert.deepEqual(await ids(story, restricted), await ids({ ...story, excludedModelIds: [latest] }));
  for (const pricing of [{ priorities: ['lower_cost'] as const }, { budgetCeilingCents: 500 }]) {
    const result = await recommendAgentModels({ ...story, ...pricing }, catalog);
    assert.equal(result.nextAction, 'calculate_project_budget');
    assert.deepEqual(result.recommendations.map(r => r.model.id), await ids({ ...story, ...pricing, excludedModelIds: [latest] }));
  }
  assert.equal((await ids({ ...story, preferredModelIds: ['wan-3'] }))[0], 'wan-3');
  assert.equal((await ids({ ...story, useCase: 'reference_guided' }))[0], previous);
  assert.equal((await ids({ ...story, useCase: undefined }))[0], 'happywan');
  assert.equal((await ids({ surface: 'video', mode: 'v2v', useCase: 'cinematic_story' }))[0], 'happywan');
  for (const date of ['2026-12-18', '2027-03-20']) {
    t.mock.timers.setTime(Date.parse(date + 'T12:00:00Z'));
    assert.deepEqual(await ids(story), await ids({ ...story, excludedModelIds: [latest] }));
  }
});
