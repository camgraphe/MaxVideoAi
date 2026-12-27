import assert from 'node:assert/strict';
import test from 'node:test';

import { listFalEngines } from '../frontend/src/config/falEngines';
import { AgentApiError } from '../frontend/src/server/agent-api/errors';
import { priceCanonicalGeneration, priceProjectBudgetLine } from '../frontend/src/server/agent-api/generation-pricing';
import { computeConfiguredPreflight } from '../frontend/src/server/engines';
import { klingV45CustomerTariffs } from '../frontend/config/kling-v4-5-preview-customer-tariffs';
import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing';
import {
  calculateAgentProjectBudget,
  type AgentProjectBudgetDependencies,
  type AgentProjectBudgetInput,
} from '../frontend/src/server/agent-api/project-budget';
import type { AgentPublicGenerationEngine } from '../frontend/src/server/agent-api/model-catalog';
import type { AgentPrincipal } from '../frontend/src/server/agent-api/principal';
import { calculateProjectBudgetInputSchema } from '../frontend/src/server/mcp/tools/calculate-project-budget';
import type { EngineCaps, EngineInputField, EngineModeUiCaps } from '../frontend/types/engines';

const principal: AgentPrincipal = {
  userId: 'budget-user', clientId: 'codex-client', emailVerified: true, authMethod: 'oauth',
};

type VideoBudgetMode = 't2v' | 'i2v' | 'ref2v' | 'fl2v' | 'v2v' | 'r2v' | 'extend' | 'a2v';

function engine(id: string, modes: readonly VideoBudgetMode[], durations: readonly number[]): AgentPublicGenerationEngine {
  const inputFields: EngineInputField[] = [
    { id: 'prompt', type: 'text', label: 'Prompt', requiredInModes: [...modes] },
    { id: 'duration', type: 'enum', label: 'Duration', values: durations.map(String), modes: [...modes] },
    { id: 'resolution', type: 'enum', label: 'Resolution', values: ['720p', '2K'], modes: [...modes] },
    { id: 'aspect_ratio', type: 'enum', label: 'Ratio', values: ['16:9', '9:16'], modes: [...modes] },
    { id: 'generate_audio', type: 'boolean', label: 'Audio', modes: [...modes] },
    { id: 'image_url', type: 'image', label: 'Source', modes: ['i2v'], requiredInModes: ['i2v'], minCount: 1, maxCount: 1 },
    { id: 'first_frame_url', type: 'image', label: 'First frame', modes: ['fl2v'], requiredInModes: ['fl2v'], minCount: 1, maxCount: 1 },
    { id: 'last_frame_url', type: 'image', label: 'Last frame', modes: ['fl2v'], requiredInModes: ['fl2v'], minCount: 1, maxCount: 1 },
    { id: 'reference_image_urls', type: 'image', label: 'References', modes: ['ref2v'], requiredInModes: ['ref2v'], minCount: 1, maxCount: 9 },
    { id: 'video_url', type: 'video', label: 'Source video', modes: ['v2v'], requiredInModes: ['v2v'], minCount: 1, maxCount: 1 },
    { id: 'video_urls', type: 'video', label: 'Reference videos', modes: ['r2v'], requiredInModes: ['r2v'], minCount: 1, maxCount: 3 },
    { id: 'extension_source_videos', type: 'video', label: 'Source clips', modes: ['extend'], requiredInModes: ['extend'], minCount: 1, maxCount: 3 },
    { id: 'audio_url', type: 'audio', label: 'Source audio', modes: ['a2v'], requiredInModes: ['a2v'], minCount: 1, maxCount: 1 },
  ];
  const caps: EngineCaps = {
    id, label: id, provider: 'test', status: 'live', latencyTier: 'standard', modes: [...modes],
    maxDurationSec: Math.max(...durations), resolutions: ['720p', '2K'], aspectRatios: ['16:9', '9:16'],
    fps: [24], audio: true, upscale4k: false, extend: false, motionControls: false, keyframes: false,
    params: {}, inputLimits: { promptMaxChars: 12_000 }, inputSchema: { required: inputFields, optional: [] },
    updatedAt: '2026-08-24T00:00:00.000Z', ttlSec: 600, availability: 'available',
  };
  const modeCaps = Object.fromEntries(modes.map((mode) => [mode, {
    modes: [mode], duration: { options: [...durations], default: durations[0] },
    resolution: ['720p', '2K'], aspectRatio: ['16:9', '9:16'], fps: [24], audioToggle: true,
  } satisfies EngineModeUiCaps]));
  return { engine: caps, surface: 'video', publicModes: [...modes], modeCaps };
}

const seedance = engine('seedance-2-5', ['t2v', 'i2v', 'ref2v', 'v2v', 'extend'], [5, 10]);
const h3 = engine('minimax-h3', ['t2v', 'i2v', 'ref2v'], [5, 10, 15]);
const omni = engine('gemini-omni-flash', ['t2v', 'i2v', 'ref2v'], [5, 10]);

function registryCapability(engineId: string): AgentPublicGenerationEngine {
  const entry = listFalEngines().find((candidate) => candidate.id === engineId);
  assert.ok(entry, `Missing registry engine ${engineId}`);
  const publicModes = entry.modes
    .map((mode) => mode.mode)
    .filter((mode): mode is AgentPublicGenerationEngine['publicModes'][number] =>
      ['t2v', 'i2v', 'ref2v', 'fl2v', 'v2v', 'r2v', 'extend', 'a2v', 't2i', 'i2i'].includes(mode));
  return {
    engine: entry.engine,
    surface: entry.category === 'image' ? 'image' : 'video',
    publicModes,
    modeCaps: Object.fromEntries(entry.modes.map((mode) => [mode.mode, mode.ui])),
  };
}

function makeDeps(overrides: Partial<AgentProjectBudgetDependencies> = {}) {
  const calls: Array<Record<string, unknown>> = [];
  return {
    calls,
    listPublicEngines: async () => [seedance, h3, omni],
    getMembershipStatus: async () => ({ pricing: { tier: 'member' } }),
    priceGeneration: async (request: { engineId: string }) => {
      calls.push(request as Record<string, unknown>);
      const priceCents = request.engineId === 'seedance-2-5' ? 120 : request.engineId === 'minimax-h3' ? 340 : 80;
      return { priceCents, currency: 'USD', membershipTier: 'member', pricingSnapshot: { totalCents: priceCents, currency: 'USD', membershipTier: 'member' } };
    },
    computeCatalogRevision: () => 'mcp-catalog-v2:test',
    ...overrides,
  } as AgentProjectBudgetDependencies & { calls: Array<Record<string, unknown>> };
}

function line(overrides: Record<string, unknown> = {}) {
  return {
    purpose: 'Hero shot', engineId: 'seedance-2-5', mode: 't2v' as const,
    settings: { durationSec: 10, resolution: '720p', aspectRatio: '16:9' }, clipCount: 1, attemptsPerClip: 1,
    ...overrides,
  };
}

function input(proposals: AgentProjectBudgetInput['proposals']): AgentProjectBudgetInput { return { proposals }; }

test('Kling 4.5 budgets add separately priced attempts and a full-resolution render in both modes', async () => {
  const candidate = registryCapability('kling-v4-5-preview');
  const deps = makeDeps({
    listPublicEngines: async () => [candidate],
    priceGeneration: (request, tier, model) => priceProjectBudgetLine(request, tier, model, {
      computeVideoPreflight: (params, options) => computeConfiguredPreflight(params, {
        ...options,
        computePublicSnapshot: context => computeCanonicalBillingSnapshot(context, {
          pricingPolicy: { loadOverrides: async () => ({ status: 'loaded', rules: [] }) },
          loadCustomerTariffState: async () => ({
            status: 'loaded', active: true, revision: 1, versionedCells: klingV45CustomerTariffs, databaseCells: [],
          }),
        }),
      }),
      estimateImage: async () => assert.fail('Unexpected image pricing'),
    }),
  });
  for (const referenceRoles of [[], ['first_frame'], ['first_frame', 'last_frame']]) {
    const shared = { engineId: candidate.engine.id, mode: referenceRoles.length ? 'i2v' : 't2v', referenceRoles };
    const value = input([{ name: 'Three drafts and one full render', lines: [
      line({ ...shared, settings: { durationSec: 10, resolution: '480p' }, attemptsPerClip: 3 }),
      line({ ...shared, settings: { durationSec: 10, resolution: '1080p' } }),
    ] }]);
    assert.equal(calculateProjectBudgetInputSchema.safeParse(value).success, true);
    const result = await calculateAgentProjectBudget(value, principal, deps);
    assert.deepEqual(result.proposals[0]?.lines.map(item => item.unitPrice.amountCents), [99, 369]);
    assert.equal(result.proposals[0]?.total.amountCents, 666);
    assert.equal(result.quoteRequired, true);
  }
});

test('FLUX 3 Max project budgets preserve keyframe pairing and canonical prices in every mode', async () => {
  const candidate = registryCapability('flux-3-max');
  const calls: Array<Record<string, unknown>> = [];
  const deps = makeDeps({
    listPublicEngines: async () => [candidate],
    priceGeneration: async (request) => {
      calls.push(request as unknown as Record<string, unknown>);
      assert.ok(request.mode === 't2v' || request.mode === 'i2v' || request.mode === 'fl2v' || request.mode === 'ref2v');
      const pricing = await computeCanonicalBillingSnapshot({
        engine: candidate.engine, mode: request.mode,
        durationSec: Number(request.settings.durationSec), resolution: String(request.settings.resolution),
        addons: { audio: request.settings.audio === true },
      }, {
        loadCustomerTariffState: async () => ({ status: 'loaded', active: false, revision: 0, databaseCells: [], versionedCells: [] }),
        pricingPolicy: { loadOverrides: async () => ({ status: 'loaded', rules: [], routingRules: [] }) },
      });
      return { priceCents: pricing.totalCents, currency: 'USD', membershipTier: 'member', pricingSnapshot: pricing };
    },
  });
  for (const [durationSec, resolution, cents] of [[5, '720p', 111], [5, '1080p', 189], [10, '720p', 221], [10, '1080p', 377]] as const) {
    for (const mode of ['t2v', 'i2v', 'fl2v', 'ref2v'] as const) {
      const referenceRoles = mode === 't2v' ? [] : mode === 'i2v' ? ['source'] : mode === 'fl2v' ? ['first_frame', 'last_frame'] : ['reference', 'reference', 'reference'];
      // Nonchronological input order is valid; positions remain paired with references.
      for (const keyframeIndexes of mode === 'ref2v' ? ['0,60,120', '120,0,60'] : [undefined]) {
        const settings = { durationSec, resolution, aspectRatio: '16:9', audio: true,
          ...(keyframeIndexes === undefined ? {} : { keyframeIndexes }) };
        const value = input([{ name: 'Exact frame plan', lines: [line({ engineId: candidate.engine.id, mode, settings, referenceRoles })] }]);
        assert.equal(calculateProjectBudgetInputSchema.safeParse(value).success, true);
        const result = await calculateAgentProjectBudget(value, principal, deps);
        assert.deepEqual(result.proposals[0]?.lines[0]?.settings, settings);
        assert.deepEqual(calls.at(-1)?.settings, settings);
        assert.equal(result.proposals[0]?.lines[0]?.referenceCount, referenceRoles.length);
        assert.equal(result.proposals[0]?.lines[0]?.unitPrice.amountCents, cents);
        assert.equal(result.quoteRequired, true);
      }
    }
  }
});

test('FLUX 3 Max project budgets reject invalid keyframe positions before pricing with an actionable field', async () => {
  const deps = makeDeps({ listPublicEngines: async () => [registryCapability('flux-3-max')] });
  for (const keyframeIndexes of [undefined, '', '0,120', '0,60,60', '0,60,121', '-1,60,120', '0,60.5,120', 120, [0, 60, 120], '0'.repeat(129)]) {
    const settings = { durationSec: 5, resolution: '720p', aspectRatio: '16:9', audio: true,
      ...(keyframeIndexes === undefined ? {} : { keyframeIndexes }) };
    await assertLineError(calculateAgentProjectBudget(input([{
      name: 'Invalid frame plan', lines: [line({ engineId: 'flux-3-max', mode: 'ref2v', settings,
        referenceRoles: ['reference', 'reference', 'reference'] })],
    }]), principal, deps), 'PARAMETER_INVALID', { proposalIndex: 0, lineIndex: 0, field: 'keyframeIndexes' });
  }
  assert.equal(deps.calls.length, 0);
});

test('keyframe positions remain unsupported for other budget modes and models', async () => {
  const deps = makeDeps({ listPublicEngines: async () => [registryCapability('flux-3-max'), seedance] });
  for (const [engineId, mode] of [['flux-3-max', 't2v'], ['flux-3-max', 'i2v'], ['seedance-2-5', 'ref2v']] as const) {
    await assertLineError(calculateAgentProjectBudget(input([{
      name: 'Wrong control', lines: [line({ engineId, mode,
        settings: { durationSec: 5, resolution: '720p', aspectRatio: '16:9', keyframeIndexes: '0' },
        referenceRoles: mode === 'i2v' ? ['source'] : mode === 'ref2v' ? ['reference'] : [] })],
    }]), principal, deps), 'PARAMETER_INVALID', { proposalIndex: 0, lineIndex: 0, field: 'keyframeIndexes' });
  }
  assert.equal(deps.calls.length, 0);
});

test('budget schema accepts omitted or null keyframe positions and bounds explicit text', () => {
  for (const keyframeIndexes of [undefined, null, '0,60,120']) {
    const value = { proposals: [{ name: 'Frame plan', lines: [line({ settings: {
      durationSec: 5, resolution: '720p', ...(keyframeIndexes === undefined ? {} : { keyframeIndexes }),
    } })] }] };
    assert.equal(calculateProjectBudgetInputSchema.safeParse(value).success, true);
  }
  for (const keyframeIndexes of [120, [0, 60, 120], '0'.repeat(129)]) {
    assert.equal(calculateProjectBudgetInputSchema.safeParse({ proposals: [{ name: 'Wrong type', lines: [line({
      settings: { durationSec: 5, resolution: '720p', keyframeIndexes },
    })] }] }).success, false);
  }
});

test('H3 Max reference project estimates request owned assets before pricing an exact customer quote', async () => {
  const deps = makeDeps({ listPublicEngines: async () => [registryCapability('minimax-h3-max')] });
  await assert.rejects(calculateAgentProjectBudget(input([{
    name: 'Reference scene', lines: [line({
      engineId: 'minimax-h3-max', mode: 'ref2v', referenceRoles: ['reference'],
      settings: { durationSec: 5, resolution: '768P', aspectRatio: '16:9' },
    })],
  }]), principal, deps), (error) => {
    assert.ok(error instanceof AgentApiError);
    assert.equal(error.code, 'REFERENCE_REQUIRED');
    assert.match(error.message, /actual owned media.*prepare_generation/);
    return true;
  });
  assert.equal(deps.calls.length, 0);
});

test('Wan media-dependent project budgets require actual assets instead of omitting input duration', async () => {
  for (const engineId of ['wan-3', 'wan-3-prime']) {
    for (const mode of ['ref2v', 'v2v', 'extend']) {
      const deps = makeDeps({ listPublicEngines: async () => [registryCapability(engineId)] });
      await assert.rejects(calculateAgentProjectBudget(input([{
        name: 'Media-based scene', lines: [line({
          engineId, mode, referenceRoles: [mode === 'ref2v' ? 'reference' : 'source'],
          settings: { durationSec: 5, resolution: '720p', aspectRatio: '16:9' },
        })],
      }]), principal, deps), (error) => {
        assert.ok(error instanceof AgentApiError);
        assert.equal(error.code, 'REFERENCE_REQUIRED');
        assert.match(error.message, /input video duration.*prepare_generation/);
        return true;
      });
      assert.equal(deps.calls.length, 0);
    }
  }
});

async function assertError(work: Promise<unknown>, code: AgentApiError['code']): Promise<void> {
  await assert.rejects(work, (error: unknown) => {
    assert.ok(error instanceof AgentApiError);
    assert.equal(error.code, code);
    return true;
  });
}

async function assertLineError(
  work: Promise<unknown>,
  code: AgentApiError['code'],
  location: { proposalIndex: number; lineIndex: number; field: string },
): Promise<void> {
  await assert.rejects(work, (error: unknown) => {
    assert.ok(error instanceof AgentApiError);
    assert.equal(error.code, code);
    assert.deepEqual(error.nextAction, { type: 'edit_project_line', ...location });
    return true;
  });
}

test('Kling 4.5 budgets reject missing opening frames and conflicting framing before pricing', async () => {
  const engineId = 'kling-v4-5-preview';
  const deps = makeDeps({ listPublicEngines: async () => [registryCapability(engineId)] });
  const price = (referenceRoles: string[], extra = {}) => calculateAgentProjectBudget(input([{
    name: 'Image opening', lines: [line({ engineId, mode: 'i2v', referenceRoles,
      settings: { durationSec: 10, resolution: '480p', ...extra } })],
  }]), principal, deps);
  const location = { proposalIndex: 0, lineIndex: 0, field: 'references' };
  await assertLineError(price(['last_frame']), 'REFERENCE_REQUIRED', location);
  await assertLineError(price(['source', 'first_frame']), 'REFERENCE_INVALID', location);
  await assertLineError(price(['first_frame'], { aspectRatio: '16:9' }), 'PARAMETER_INVALID', { ...location, field: 'aspectRatio' });
  assert.equal(deps.calls.length, 0);
});

test('Kling V4 declarative references require owned media before project pricing', async () => {
  for (const [mode, referenceRoles] of [
    ['i2v', ['source']],
    ['ref2v', ['reference']],
    ['ref2v', ['first_frame']],
    ['v2v', ['source']],
  ] as const) {
    const deps = makeDeps({ listPublicEngines: async () => [registryCapability('kling-v4')] });
    await assert.rejects(calculateAgentProjectBudget(input([{
      name: 'Reference film', lines: [line({
        engineId: 'kling-v4', mode, referenceRoles: [...referenceRoles],
        settings: { durationSec: 14, resolution: '720p', ...(mode === 'ref2v' ? { aspectRatio: '16:9' } : {}) },
      })],
    }]), principal, deps), (error: unknown) => {
      assert.ok(error instanceof AgentApiError);
      assert.equal(error.code, 'REFERENCE_REQUIRED');
      assert.match(error.message, /actual owned media.*prepare_generation/);
      assert.deepEqual(error.nextAction, {
        type: 'edit_project_line', proposalIndex: 0, lineIndex: 0, field: 'references',
      });
      return true;
    });
    assert.equal(deps.calls.length, 0, `${mode} must stop before pricing placeholder references`);
  }
});

test('Kling V4 reference errors locate the failing line without returning a partial budget', async () => {
  const deps = makeDeps({ listPublicEngines: async () => [seedance, registryCapability('kling-v4')] });
  await assertLineError(calculateAgentProjectBudget(input([
    { name: 'Alternative', lines: [line()] },
    { name: 'Film', lines: [line(), line({
      engineId: 'kling-v4', mode: 'ref2v', referenceRoles: ['reference'],
      settings: { durationSec: 14, resolution: '720p', aspectRatio: '16:9' },
    })] },
  ]), principal, deps), 'REFERENCE_REQUIRED', { proposalIndex: 1, lineIndex: 1, field: 'references' });
  assert.equal(deps.calls.length, 2);
  assert.ok(deps.calls.every((request) => request.engineId === 'seedance-2-5'));
});

test('Kling V4 reference-free project estimates retain canonical capability validation', async () => {
  for (const mode of ['t2v', 'ref2v'] as const) {
    const deps = makeDeps({ listPublicEngines: async () => [registryCapability('kling-v4')] });
    const result = await calculateAgentProjectBudget(input([{
      name: 'Text film', lines: [line({
        engineId: 'kling-v4', mode,
        settings: { durationSec: 14, resolution: '720p', aspectRatio: '16:9' },
      })],
    }]), principal, deps);
    assert.equal(result.proposals[0]?.total.amountCents, 80, 'synthetic injected unit price');
    assert.equal(deps.calls.length, 1);
    assert.deepEqual(deps.calls[0]?.references, []);
  }
  const deps = makeDeps({ listPublicEngines: async () => [registryCapability('kling-v4')] });
  await assertLineError(calculateAgentProjectBudget(input([{
    name: 'Invalid role', lines: [line({ engineId: 'kling-v4', mode: 'ref2v', referenceRoles: ['mask'] })],
  }]), principal, deps), 'REFERENCE_INVALID', { proposalIndex: 0, lineIndex: 0, field: 'references' });
  assert.equal(deps.calls.length, 0);
});

test('prices a 60-second single-model video project as a named proposal', async () => {
  const deps = makeDeps();
  const result = await calculateAgentProjectBudget(input([{ name: 'Consistent product film', lines: [line({ clipCount: 6 })] }]), principal, deps);
  assert.equal(result.proposals.length, 1);
  assert.equal(result.proposals[0]?.name, 'Consistent product film');
  assert.equal(result.proposals[0]?.intendedOutputDurationSec, 60);
  assert.equal(result.proposals[0]?.total.amountCents, 720);
  assert.equal(Object.hasOwn(result, 'total'), false);
  assert.equal(Object.hasOwn(result, 'intendedOutputDurationSec'), false);
  assert.equal(result.currency, 'USD');
  assert.equal(result.pricingScope, 'connected_environment');
  assert.equal(result.quoteRequired, true);
  assert.equal(result.nextAction, 'discuss_and_refine');
  assert.equal(deps.calls.length, 1);
});

test('keeps alternative proposal totals separate instead of summing them as one project', async () => {
  const result = await calculateAgentProjectBudget(input([
    { name: 'Seedance direction', lines: [line({ clipCount: 6 })] },
    { name: 'Omni direction', lines: [line({ engineId: 'gemini-omni-flash', clipCount: 6 })] },
  ]), principal, makeDeps());

  assert.deepEqual(result.proposals.map((proposal) => ({
    name: proposal.name,
    totalCents: proposal.total.amountCents,
    durationSec: proposal.intendedOutputDurationSec,
  })), [
    { name: 'Seedance direction', totalCents: 720, durationSec: 60 },
    { name: 'Omni direction', totalCents: 480, durationSec: 60 },
  ]);
  assert.equal(Object.hasOwn(result, 'total'), false);
  assert.equal(Object.hasOwn(result, 'intendedOutputDurationSec'), false);
});

test('budgets H3 i2v lines with source-derived framing', async () => {
  const deps = makeDeps({ listPublicEngines: async () => [registryCapability('minimax-h3')] });
  const result = await calculateAgentProjectBudget(input([{
    name: 'H3 source framing', lines: [line({ engineId: 'minimax-h3', mode: 'i2v',
      settings: { durationSec: 5, resolution: '2K' }, referenceRoles: ['source'] })],
  }]), principal, deps);
  assert.equal(result.proposals[0]?.total.amountCents, 340);
  assert.deepEqual(deps.calls[0]?.settings, { durationSec: 5, resolution: '2K' });
});

test('Seedance source-role budgets require owned framing and timing before pricing', async () => {
  for (const mode of ['i2v', 'v2v', 'extend'] as const) {
    for (const aspectRatio of [undefined, '16:9']) {
      const deps = makeDeps({ listPublicEngines: async () => [registryCapability('seedance-2-5')] });
      await assert.rejects(calculateAgentProjectBudget(input([{
        name: 'Source workflow', lines: [line({ mode, referenceRoles: ['source'],
          settings: { durationSec: 4, resolution: '480p', ...(aspectRatio ? { aspectRatio } : {}), audio: true } })],
      }]), principal, deps), error => {
        assert.ok(error instanceof AgentApiError);
        assert.equal(error.code, 'REFERENCE_REQUIRED');
        assert.match(error.message, /verified source.*prepare_generation/);
        assert.deepEqual(error.nextAction, { type: 'edit_project_line', proposalIndex: 0, lineIndex: 0, field: 'references' });
        return true;
      });
      assert.equal(deps.calls.length, 0);
    }
  }
});

test('generic ModelArk reference budgets do not invent a source video kind', async () => {
  const candidate = registryCapability('seedance-2-5');
  let billingInputType: unknown;
  const result = await calculateAgentProjectBudget(input([{
    name: 'Unspecified reference media', lines: [line({ mode: 'ref2v', referenceRoles: ['reference'],
      settings: { durationSec: 4, resolution: '480p', aspectRatio: '16:9', audio: true } })],
  }]), principal, { listPublicEngines: async () => [candidate],
    getMembershipStatus: async () => ({ pricing: { tier: 'member' } }),
    computeCatalogRevision: () => 'mcp-catalog-v2:reference-media',
    priceGeneration: async (request, membershipTier) => {
      const pricing = await priceCanonicalGeneration(request, membershipTier);
      billingInputType = (pricing.pricingSnapshot.meta as Record<string, unknown>).byteplus_billing_input_type;
      return pricing;
    },
  });
  assert.equal(billingInputType, 'no_video_input');
  assert.equal(result.proposals[0]?.lines[0]?.mode, 'ref2v');
  assert.equal(result.proposals[0]?.lines[0]?.referenceCount, 1);
});

test('budgets first/last-frame and ordered reference-video workflows exposed by the MCP', async () => {
  const candidates = [registryCapability('veo-3-1'), registryCapability('wan-2-6')];
  const value = input([
    {
      name: 'First and last frame plan',
      lines: [line({
        engineId: 'veo-3-1',
        mode: 'fl2v',
        settings: { durationSec: 8, resolution: '1080p', aspectRatio: '16:9', audio: true },
        referenceRoles: ['first_frame', 'last_frame'],
      })],
    },
    {
      name: 'Reference video plan',
      lines: [line({
        engineId: 'wan-2-6',
        mode: 'r2v',
        settings: { durationSec: 5, resolution: '1080p', aspectRatio: '16:9' },
        referenceRoles: ['reference', 'reference'],
      })],
    },
  ]);

  assert.equal(calculateProjectBudgetInputSchema.safeParse(value).success, true);
  const pricedModes: string[] = [];
  const result = await calculateAgentProjectBudget(value, principal, {
    listPublicEngines: async () => candidates,
    getMembershipStatus: async () => ({ pricing: { tier: 'member' } }),
    computeCatalogRevision: () => 'mcp-catalog-v2:framed-video-budget',
    priceGeneration: async (request) => {
      pricedModes.push(request.mode);
      return {
        priceCents: 100,
        currency: 'USD',
        membershipTier: 'member',
        pricingSnapshot: { totalCents: 100, currency: 'USD', membershipTier: 'member' },
      };
    },
  });

  assert.deepEqual(pricedModes, ['fl2v', 'r2v']);
  assert.deepEqual(result.proposals.map((proposal) => proposal.total.amountCents), [100, 100]);
});

test('returns an exact safe line location when a project capability is invalid', async () => {
  const proposals = [
    { name: 'Valid alternative', lines: [line()] },
    {
      name: 'Alternative to edit',
      lines: [
        line({ purpose: 'Valid opening' }),
        line({ purpose: 'Invalid hero', settings: { durationSec: 7, resolution: '720p', aspectRatio: '16:9' } }),
      ],
    },
  ];
  await assertLineError(
    calculateAgentProjectBudget(input(proposals), principal, makeDeps()),
    'PARAMETER_INVALID',
    { proposalIndex: 1, lineIndex: 1, field: 'durationSec' },
  );
  await assertLineError(
    calculateAgentProjectBudget(input([{
      name: 'Reference line',
      lines: [line({ mode: 'i2v', referenceRoles: [] })],
    }]), principal, makeDeps()),
    'REFERENCE_REQUIRED',
    { proposalIndex: 0, lineIndex: 0, field: 'references' },
  );
  await assertLineError(
    calculateAgentProjectBudget(input([{
      name: 'Resolution line',
      lines: [line({ settings: { durationSec: 10, resolution: '4K', aspectRatio: '16:9' } })],
    }]), principal, makeDeps()),
    'PARAMETER_INVALID',
    { proposalIndex: 0, lineIndex: 0, field: 'resolution' },
  );
  await assertLineError(
    calculateAgentProjectBudget(input([{
      name: 'Missing framing line',
      lines: [line({ settings: { durationSec: 10, resolution: '720p' } })],
    }]), principal, makeDeps()),
    'PARAMETER_INVALID',
    { proposalIndex: 0, lineIndex: 0, field: 'aspectRatio' },
  );
  await assertLineError(
    calculateAgentProjectBudget(input([{
      name: 'Audio line',
      lines: [line({ settings: { durationSec: 10, resolution: '720p', aspectRatio: '16:9', audio: 'yes' } })],
    }]), principal, makeDeps()),
    'PARAMETER_INVALID',
    { proposalIndex: 0, lineIndex: 0, field: 'audio' },
  );
});

test('preserves named mixed-model proposals, line order, and creative attempt allowances', async () => {
  const deps = makeDeps();
  const result = await calculateAgentProjectBudget(input([{
    name: 'Mixed production plan',
    lines: [
      line({ purpose: 'Opening', engineId: 'seedance-2-5', clipCount: 2, attemptsPerClip: 3 }),
      line({ purpose: 'Reference hero', engineId: 'minimax-h3', mode: 'ref2v', settings: { durationSec: 10, resolution: '2K', aspectRatio: '16:9' }, referenceRoles: ['reference', 'reference', 'reference', 'reference', 'reference', 'reference'] }),
      line({ purpose: 'Cutaway', engineId: 'gemini-omni-flash', settings: { durationSec: 5, resolution: '720p', aspectRatio: '9:16', audio: true } }),
    ],
  }]), principal, deps);
  const proposal = result.proposals[0]!;
  assert.deepEqual(proposal.lines.map((item) => item.purpose), ['Opening', 'Reference hero', 'Cutaway']);
  assert.equal(proposal.lines[0]?.baseProduction.amountCents, 240);
  assert.equal(proposal.lines[0]?.creativeAttempts.amountCents, 480);
  assert.equal(proposal.lines[0]?.total.amountCents, 720);
  assert.equal(proposal.lines[1]?.total.amountCents, 340);
  assert.equal(proposal.lines[2]?.total.amountCents, 80);
  assert.equal(proposal.total.amountCents, 1_140);
  assert.equal((deps.calls[1]?.references as unknown[]).length, 6);
  assert.equal(deps.calls[1]?.prompt, 'Project pricing scenario');
});

test('project budgets accept the full canonical reference envelope when the model does', async () => {
  const candidate = registryCapability('seedance-2-5');
  const references = Array.from({ length: 17 }, () => 'reference' as const);
  const value = input([{
    name: 'Reference-rich Seedance plan',
    lines: [line({
      engineId: 'seedance-2-5',
      mode: 'ref2v',
      settings: { durationSec: 4, resolution: '480p', aspectRatio: '16:9', audio: true },
      referenceRoles: references,
    })],
  }]);
  assert.equal(calculateProjectBudgetInputSchema.safeParse(value).success, true);

  const result = await calculateAgentProjectBudget(value, principal, {
    listPublicEngines: async () => [candidate],
    getMembershipStatus: async () => ({ pricing: { tier: 'member' } }),
    priceGeneration: async () => ({
      priceCents: 100,
      currency: 'USD',
      membershipTier: 'member',
      pricingSnapshot: { totalCents: 100, currency: 'USD', membershipTier: 'member' },
    }),
    computeCatalogRevision: () => 'mcp-catalog-v2:reference-envelope',
  });
  assert.equal(result.proposals[0]?.lines[0]?.referenceCount, 17);
});

test('project budget prices LTX A2V from the explicitly declared source-audio duration', async () => {
  const candidate = registryCapability('ltx-2-5-fast');
  let capturedTrustedMediaPricingFacts: Record<string, unknown> | undefined;
  const value = input([{
    name: 'LTX audio-led plan',
    lines: [line({
      engineId: 'ltx-2-5-fast',
      mode: 'a2v',
      settings: { durationSec: 9, resolution: '1080p', aspectRatio: 'auto' },
      referenceRoles: ['source'],
    })],
  }]);

  const result = await calculateAgentProjectBudget(value, principal, {
    listPublicEngines: async () => [candidate],
    getMembershipStatus: async () => ({ pricing: { tier: 'member' } }),
    computeCatalogRevision: () => 'mcp-catalog-v2:ltx-a2v',
    priceGeneration: (request, membershipTier) => priceCanonicalGeneration(
      request,
      membershipTier,
      {
        computeVideoPreflight: async (_payload, options) => {
          capturedTrustedMediaPricingFacts = options?.trustedMediaPricingFacts;
          return {
            ok: true,
            total: 153,
            currency: 'USD',
            pricing: { totalCents: 153, currency: 'USD', membershipTier: 'member' },
          };
        },
        estimateImage: async () => { throw new Error('unused'); },
      },
    ),
  });

  assert.equal(capturedTrustedMediaPricingFacts?.inputAudioDurationSec, 9);
  assert.equal(result.proposals[0]?.lines[0]?.unitPrice.amountCents, 153);
});

test('project budget prices a prelaunch line with the exact catalog-resolved engine', async () => {
  const candidate = registryCapability('wan-3');
  let resolvedPricingEngineId: string | undefined;
  const value = input([{
    name: 'Wan 3 canary budget',
    lines: [line({
      engineId: 'wan-3',
      mode: 't2v',
      settings: { durationSec: 5, resolution: '720p', aspectRatio: '16:9', audio: true },
    })],
  }]);

  const result = await calculateAgentProjectBudget(value, principal, {
    listPublicEngines: async () => [candidate],
    getMembershipStatus: async () => ({ pricing: { tier: 'member' } }),
    computeCatalogRevision: () => 'mcp-catalog-v2:wan-3-canary',
    priceGeneration: (request, membershipTier, resolvedCandidate) => priceCanonicalGeneration(
      request,
      membershipTier,
      {
        computeVideoPreflight: async (_payload, options) => {
          resolvedPricingEngineId = options?.resolvedEngine?.id;
          return {
            ok: true,
            total: 175,
            currency: 'USD',
            pricing: { totalCents: 175, currency: 'USD', membershipTier: 'member' },
          };
        },
        estimateImage: async () => { throw new Error('unused'); },
      },
      { resolvedEngine: resolvedCandidate?.engine },
    ),
  });

  assert.equal(resolvedPricingEngineId, 'wan-3');
  assert.equal(result.proposals[0]?.total.amountCents, 175);
});

test('the still-only scenario is confined to modes that offer the role and never accepts asset IDs or duration claims', async () => {
  const request = input([{ name: 'Wrong mode', lines: [line({ mode: 'ref2v', referenceRoles: ['reference_image'] })] }]);
  assert.equal(calculateProjectBudgetInputSchema.safeParse(request).success, true);
  const deps = makeDeps();
  await assertError(calculateAgentProjectBudget(request, principal, deps), 'REFERENCE_INVALID');
  for (const invalid of [{ inputVideoDurationSec: 0 }, { assetId: 'made-up' }, { referenceRoles: ['reference_video'] }]) {
    const bad = input([{ name: 'No guessed inputs', lines: [line({ ...invalid })] }]);
    assert.equal(calculateProjectBudgetInputSchema.safeParse(bad).success, false);
  }
  assert.equal(deps.calls.length, 0);
});

test('fails closed for invalid catalog, capability, reference, quantity, pricing, and overflow conditions', async () => {
  await assertError(calculateAgentProjectBudget(input([{ name: 'Missing', lines: [line({ engineId: 'hidden-model' })] }]), principal, makeDeps()), 'ENGINE_UNAVAILABLE');
  await assertError(calculateAgentProjectBudget(input([{ name: 'Mode', lines: [line({ mode: 'i2v', referenceRoles: [] })] }]), principal, makeDeps()), 'REFERENCE_REQUIRED');
  await assertError(calculateAgentProjectBudget(input([{ name: 'Invalid reference', lines: [line({ mode: 't2v', referenceRoles: ['reference'] })] }]), principal, makeDeps()), 'REFERENCE_INVALID');
  await assertError(calculateAgentProjectBudget(input([{ name: 'Invalid setting', lines: [line({ settings: { durationSec: 7, resolution: '720p', aspectRatio: '16:9' } })] }]), principal, makeDeps()), 'PARAMETER_INVALID');
  await assertError(calculateAgentProjectBudget(input([{ name: 'Count', lines: [line({ clipCount: 0 })] }]), principal, makeDeps()), 'PARAMETER_INVALID');
  await assertError(calculateAgentProjectBudget(input([{ name: 'Unsafe count', lines: [line({ clipCount: Number.MAX_SAFE_INTEGER + 1 })] }]), principal, makeDeps()), 'PARAMETER_INVALID');
  await assertError(calculateAgentProjectBudget(input([{ name: 'Attempts below range', lines: [line({ attemptsPerClip: 0 })] }]), principal, makeDeps()), 'PARAMETER_INVALID');
  await assertError(calculateAgentProjectBudget(input(Array.from({ length: 5 }, (_, index) => ({ name: `P${index}`, lines: [line()] }))), principal, makeDeps()), 'PARAMETER_INVALID');
  assert.equal((await calculateAgentProjectBudget(input([{ name: 'Lines', lines: Array.from({ length: 14 }, () => line()) }]), principal, makeDeps())).proposals[0]?.lines.length, 14);
  await assertError(calculateAgentProjectBudget(input([{ name: 'Lines', lines: Array.from({ length: 15 }, () => line()) }]), principal, makeDeps()), 'PARAMETER_INVALID');
  await assertError(calculateAgentProjectBudget(input([{ name: 'References', lines: [line({ mode: 'ref2v', referenceRoles: Array.from({ length: 51 }, () => 'reference') })] }]), principal, makeDeps()), 'REFERENCE_INVALID');
  await assertError(calculateAgentProjectBudget(input([{ name: 'Attempts', lines: [line({ clipCount: 100, attemptsPerClip: 10 })] }]), principal, makeDeps()), 'PARAMETER_INVALID');
  let currencyCalls = 0;
  await assertError(calculateAgentProjectBudget(input([{ name: 'Currency', lines: [line(), line({ engineId: 'minimax-h3', settings: { durationSec: 10, resolution: '2K', aspectRatio: '16:9' } })] }]), principal, makeDeps({ priceGeneration: async () => {
    currencyCalls += 1;
    const currency = currencyCalls === 1 ? 'USD' : 'EUR';
    return { priceCents: 1, currency, membershipTier: 'member', pricingSnapshot: { totalCents: 1, currency, membershipTier: 'member' } };
  } })), 'INTERNAL_ERROR');
  await assertError(calculateAgentProjectBudget(input([{ name: 'Mismatch', lines: [line()] }]), principal, makeDeps({ priceGeneration: async () => ({ priceCents: 2, currency: 'USD', membershipTier: 'member', pricingSnapshot: { totalCents: 1, currency: 'USD', membershipTier: 'member' } }) })), 'INTERNAL_ERROR');
  await assertError(calculateAgentProjectBudget(input([{ name: 'Overflow', lines: [line({ clipCount: 2 })] }]), principal, makeDeps({ priceGeneration: async () => ({ priceCents: Number.MAX_SAFE_INTEGER, currency: 'USD', membershipTier: 'member', pricingSnapshot: { totalCents: Number.MAX_SAFE_INTEGER, currency: 'USD', membershipTier: 'member' } }) })), 'INTERNAL_ERROR');
});

test('fixed sound accepts the matching intent only. Optional controls remain priced explicitly', async()=>{
  for (const [engineId,fixed] of [['kling-v4',true],['luma-ray-3-2',false],['happywan',null]] as const) {
    const deps=makeDeps({listPublicEngines:async()=>[registryCapability(engineId)]});
    const make=(audio:boolean)=>input([{name:'Scene',lines:[line({engineId,mode:'t2v',
      settings:{durationSec:5,resolution:'720p',aspectRatio:'16:9',audio}})]}]);
    for (const audio of [true,false]) {
      const request=make(audio);
      if (fixed!=null && audio!==fixed) {
        const before=deps.calls.length;
        await assert.rejects(calculateAgentProjectBudget(request,principal,deps),(err:unknown)=>{
          assert.ok(err instanceof AgentApiError);
          assert.equal(err.nextAction?.field,'audio');
          assert.match(err.message,/Ask before changing/);
          return true;
        });
        assert.equal(deps.calls.length,before);
      } else {
        const result=await calculateAgentProjectBudget(request,principal,deps);
        assert.equal(result.proposals[0].lines[0].settings.audio,fixed==null?audio:undefined);
      }
      assert.equal(request.proposals[0].lines[0].settings.audio,audio);
    }
  }
});

test('generically declared HappyWan guides require clarification and keep the other lines intact', async()=>{
  const deps=makeDeps({listPublicEngines:async()=>[registryCapability('happywan')]});
  const make=(role:string)=>input([{name:'Scene',lines:[line({engineId:'happywan',mode:'ref2v',referenceRoles:[role,role]})]}]);
  await assert.rejects(calculateAgentProjectBudget(make('reference'),principal,deps),(err:unknown)=>{
    assert.ok(err instanceof AgentApiError);
    assert.equal(err.code,'REFERENCE_REQUIRED');
    assert.match(err.message,/reference_image.*reference_image.*ask/);
    assert.equal(err.nextAction?.field,'references');
    return true;
  });
  assert.equal(deps.calls.length,0);
  const result=await calculateAgentProjectBudget(make('reference_image'),principal,deps);
  assert.equal(result.proposals[0].lines[0].referenceAssumption,'images_only');
  assert.equal(result.proposals[0].lines[0].referenceCount,2);
});
