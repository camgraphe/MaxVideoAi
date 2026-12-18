import assert from 'node:assert/strict';
import test from 'node:test';

import { isStudioConversationVideoModeCertified } from '../frontend/app/(core)/(workspace)/app/studio/_shared/_lib/models/workspace-model-certification';
import { coerceFormState, buildComposerModeToggles, getModeCaps } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-engine-helpers';
import { summarizeWorkspaceInputSchema } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-input-schema';
import { resolveWorkspaceWorkflow } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-workflow-projection';
import { buildWorkspacePreflightRequest } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-preflight-request';
import type { ReferenceAsset } from '../frontend/app/(core)/(workspace)/app/_lib/workspace-assets';
import { studioMediaIntentSchema } from '../frontend/lib/studio/conversation-media-contract';
import { listFalEngines } from '../frontend/src/config/falEngines';
import { happyWanCustomerTariffs } from '../frontend/config/happywan-customer-tariffs';
import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing';
import type { TransactionQueryExecutor } from '../frontend/lib/db';
import { computeConfiguredPreflight } from '../frontend/src/server/engines';
import { validateCanonicalGenerationCapabilities } from '../frontend/src/server/agent-api/generation-capability-validation';
import { normalizeGenerationRequest } from '../frontend/src/server/agent-api/generation-normalization';
import { priceCanonicalGeneration, priceCanonicalGenerationWithBilling, priceProjectBudgetLine, type GenerationPricingDependencies } from '../frontend/src/server/agent-api/generation-pricing';
import { resolveGenerationReferencesForActor } from '../frontend/src/server/agent-api/resolve-generation-references';
import { getAgentModelDetails } from '../frontend/src/server/agent-api/model-details';
import { listPublicAgentGenerationEngines, type AgentModelCatalogDeps } from '../frontend/src/server/agent-api/model-catalog';
import { operationReservationDuration } from '../frontend/src/server/agent-api/operation-reservation-duration';
import { buildPaidVideoRequestBody } from '../frontend/src/server/agent-api/paid-video-request-body';
import { createPrepareGenerationForActorService, type PrepareGenerationDependencies } from '../frontend/src/server/agent-api/prepare-generation';
import { calculateAgentProjectBudget } from '../frontend/src/server/agent-api/project-budget';
import { computeGenerationCatalogRevision } from '../frontend/src/server/agent-api/catalog-revision';
import type { AgentPrincipal } from '../frontend/src/server/agent-api/principal';
import type { CanonicalGenerationRequest } from '../frontend/src/server/agent-api/generation-types';
import type { ResolvedReference } from '../frontend/src/server/agent-api/reference-types';
import { resolveAgentGenerationModeExecutability, resolveAgentGenerationRequestExecutability } from '../frontend/src/server/agent-runtime/model-executability';
import { prepareGenerationInputSchema } from '../frontend/src/server/mcp/tools/prepare-generation';
import { buildPromptAssistanceContext } from '../frontend/src/server/prompt-assistance/context';
import type { PromptAssistanceRequest } from '../frontend/src/lib/prompt-assistance/contract';
import { studioVisualCapabilityDetails } from '../frontend/src/server/studio/conversation-capabilities';
import { validateStudioMediaRequest, type StudioMediaFactories } from '../frontend/src/server/studio/conversation-media-generation';
import { createStudioVideoGenerationService } from '../frontend/src/server/studio/image-generation-service';
import type { PricingSnapshot } from '../frontend/types/engines';

const engineIds = ['happywan', 'happywan-prime'] as const;
const modes = ['t2v', 'i2v', 'ref2v', 'v2v', 'extend'] as const;
const assetId = (index: number) => `ma_${index.toString(16).padStart(32, '0')}`;
const actor = { userId: 'happywan-surface-owner', authMethod: 'studio-session' as const, clientId: null, projectId: 'happywan-project' };
const mcpActor: AgentPrincipal = { userId: actor.userId, authMethod: 'oauth', clientId: 'test-mcp-client', emailVerified: true };
const mockPricing = { totalCents: 500, currency: 'USD', membershipTier: 'member' } as PricingSnapshot;
const membership = { tier: 'member' as const, source: 'app_receipts_rolling_30d' as const,
  spent30Cents: 0, thresholdCents: 0, discountPercent: 0 };
const tariffFixture = {
  pricingPolicy: { loadOverrides: async () => ({ status: 'loaded' as const, rules: [], routingRules: [] }) },
  loadCustomerTariffState: async () => ({
    status: 'loaded' as const, active: true, revision: 1, versionedCells: happyWanCustomerTariffs, databaseCells: [],
  }),
};

const activeTariffDependencies: GenerationPricingDependencies = {
  estimateImage: async () => { throw new Error('Unexpected image pricing'); },
  computeVideoPreflight: (input, options) => computeConfiguredPreflight(input, {
    ...options, computePublicSnapshot: values => computeCanonicalBillingSnapshot(values, tariffFixture),
  }),
};
const priceWithActiveTariff: PrepareGenerationDependencies['priceGeneration'] = (request, tier, context) =>
  priceCanonicalGeneration(request, tier, activeTariffDependencies, context);

const fullReferenceSet = [
  ...Array.from({ length: 50 }, () => 'image' as const),
  ...Array.from({ length: 10 }, () => 'video' as const),
  ...Array.from({ length: 10 }, () => 'audio' as const),
];

test('MCP preparation accepts the complete HappyWan reference set and bounds larger requests', () => {
  const references = fullReferenceSet.map((_, slot) => ({ kind: 'asset' as const, assetId: assetId(slot), role: 'reference' as const, slot }));
  const input = {
    engineId: 'happywan', surface: 'video', mode: 'ref2v',
    prompt: 'Follow these subjects and audio cues.',
    settings: { resolution: '1080p', durationSec: 8, aspectRatio: '21:9' },
  };
  assert.equal(prepareGenerationInputSchema.safeParse({ ...input, references }).success, true);
  assert.equal(prepareGenerationInputSchema.safeParse({
    ...input, references: [...references, { ...references[0], assetId: assetId(70), slot: 70 }],
  }).success, false);
});

test('Studio preparation accepts the complete HappyWan reference set', () => {
  const references = fullReferenceSet.map((kind, slot) => ({ ref: { type: 'asset', kind, assetId: assetId(slot) }, role: 'reference', slot }));
  const result = studioMediaIntentSchema.safeParse({
    action: 'video.prepare', reply: 'Review the clip.', modelId: 'happywan-prime',
    prompt: 'Follow these subjects and audio cues.', source: null, mode: 'ref2v', references,
  });
  assert.ok(result.success, result.success ? undefined : JSON.stringify(result.error.issues[0]));
});

test('Studio qualifies both variants for the five HappyWan operations', () => {
  for (const id of engineIds) {
    for (const mode of modes) assert.equal(isStudioConversationVideoModeCertified(id, mode), true, `${id}:${mode}`);
    for (const mode of ['fl2v', 'r2v', 'a2v', 'retake', 'reframe']) {
      assert.equal(isStudioConversationVideoModeCertified(id, mode), false, `${id}:${mode}`);
    }
  }
});

const catalogEntries = listFalEngines();
const falEnvironment = { bytePlusEnabled: false, bytePlusApiKey: undefined, falApiKey: 'fixture-credential', providerEnv: {} };
const catalogDeps: AgentModelCatalogDeps = {
  listEngines: async () => catalogEntries.map(entry => entry.engine),
  surfaceByEngineId: id => catalogEntries.some(entry => entry.id === id && entry.category === 'video') ? 'video' : null,
  isModeExecutable: (engine, mode) => resolveAgentGenerationModeExecutability(engine, mode, falEnvironment).executable,
};

function reference(index: number, mediaKind: ResolvedReference['mediaKind'], role: ResolvedReference['role'], durationSec?: number): ResolvedReference {
  const format = mediaKind === 'image' ? ['png', 'image/png'] : mediaKind === 'video' ? ['mp4', 'video/mp4'] : ['mp3', 'audio/mpeg'];
  return { assetId: assetId(index), role, mediaKind, storageUrl: `https://assets.example.com/${index}.${format[0]}`, mimeType: format[1],
    originalName: `reference.${format[0]}`, sizeBytes: 12345,
    width: mediaKind === 'audio' ? null : 1280, height: mediaKind === 'audio' ? null : 720, durationSec: durationSec ?? null,
    ...(mediaKind === 'video' ? { fps: 24 } : {}) };
}

function canonical(engineId: string, mode: typeof modes[number], originals: readonly ResolvedReference[] = []) {
  const request = normalizeGenerationRequest({
    surface: 'video', engineId, mode, prompt: 'Follow this direction.',
    settings: { resolution: '1080p', audio: false, ...(mode !== 'v2v' ? { durationSec: 8 } : {}),
      ...(['t2v', 'i2v', 'ref2v'].includes(mode) ? { aspectRatio: '21:9' } : {}) },
    references: originals.map(({ assetId, role }) => ({ kind: 'asset', assetId, role })),
  });
  const resolvedReferences = request.references.map(canonicalReference => {
    assert.equal(canonicalReference.kind, 'asset');
    const original = originals.find(ref => ref.assetId === canonicalReference.assetId && ref.role === canonicalReference.role);
    assert.ok(original);
    return { ...original, ...(canonicalReference.slot === undefined ? {} : { slot: canonicalReference.slot }) };
  });
  return { request, resolvedReferences };
}

test('MCP and Studio discover the same executable HappyWan modes and source policies', async () => {
  const catalog = await listPublicAgentGenerationEngines(catalogDeps);
  const video = createStudioVideoGenerationService(actor, { enabled: true, prepareDependencies: { listPublicEngines: async () => catalog } });
  const studio = await video.catalog();
  for (const id of engineIds) {
    const candidate = studio.find(entry => entry.engine.id === id);
    assert.ok(candidate, id);
    assert.deepEqual(candidate.publicModes, [...modes]);
    const mcp = await getAgentModelDetails(id, catalogDeps);
    assert.deepEqual(mcp.modes.map(mode => mode.mode), [...modes]);
    const details = studioVisualCapabilityDetails(candidate);
    assert.equal(details.surface, 'video');
    if (details.surface !== 'video') throw new Error('Expected Studio video capabilities.');
    const durationOptions = Array.from({ length: 44 }, (_, index) => index + 2);
    const resolutions = ['480p', '720p', '1080p'];
    for (const mode of modes) {
      const create = getModeCaps(candidate.engine, mode);
      const publicMode = mcp.modes.find(entry => entry.mode === mode);
      const studioMode = details.modes.find(entry => entry.mode === mode);
      assert.ok(create && publicMode && studioMode, `${id}/${mode}`);
      assert.deepEqual(create.resolution, resolutions);
      assert.equal(create.audioToggle, true);
      assert.deepEqual(create.duration, mode === 'v2v' ? undefined : { options: durationOptions, default: 5 });
      for (const surfaceMode of [publicMode, studioMode]) {
        assert.deepEqual(surfaceMode.resolutions, resolutions);
        assert.equal(surfaceMode.audio, 'optional');
        assert.equal(surfaceMode.durationPolicy, mode === 'v2v' ? 'source_video' : 'requested');
        assert.deepEqual(surfaceMode.duration?.options, mode === 'v2v' ? undefined : durationOptions);
        assert.deepEqual(surfaceMode.aspectRatios, create.aspectRatio ?? []);
      }
    }
    const edit = mcp.modes.find(mode => mode.mode === 'v2v');
    assert.equal(edit?.durationPolicy, 'source_video');
    assert.equal(edit?.duration, null);
    assert.equal(edit?.settings.some(setting => setting.key === 'durationSec' || setting.key === 'aspectRatio'), false);
    const extend = mcp.modes.find(mode => mode.mode === 'extend');
    assert.equal(extend?.extensionOutput, 'continuation');
    assert.deepEqual(extend?.duration?.options, Array.from({ length: 44 }, (_, index) => index + 2));
    assert.deepEqual(extend?.references.filter(ref => ref.type === 'video').map(ref => [ref.roles, ref.max, ref.durationSec?.combinedMax]), [
      [['source'], 1, 45], [['reference'], 9, 45],
    ]);
    assert.equal(extend?.settings.some(setting => setting.key === 'aspectRatio'), false);
    assert.deepEqual(mcp.modes.find(mode => mode.mode === 't2v')?.resolutions, ['480p', '720p', '1080p']);
    assert.equal(details.maxReferences, 70);
    const studioRefs = details.modes.find(mode => mode.mode === 'ref2v')?.references;
    assert.deepEqual(studioRefs?.map(field => [field.type, field.max]), [['image', 50], ['video', 10], ['audio', 10]]);
  }
});

test('MCP canonical validation accepts first-only, last-only, both frames and full multimodal sets', async () => {
  const catalog = await listPublicAgentGenerationEngines(catalogDeps);
  for (const id of engineIds) {
    const candidate = catalog.find(entry => entry.engine.id === id);
    assert.ok(candidate, id);
    const first = reference(1, 'image', 'first_frame');
    const last = reference(2, 'image', 'last_frame');
    for (const [mode, originals] of [
      ['t2v', []], ['i2v', [first]], ['i2v', [last]], ['i2v', [first, last]],
      ['ref2v', fullReferenceSet.map((kind, index) => reference(index, kind, 'reference', kind === 'image' ? undefined : 2))],
      ['ref2v', [reference(3, 'audio', 'reference', 3)]],
    ] as const) {
      const { request, resolvedReferences } = canonical(id, mode, originals);
      validateCanonicalGenerationCapabilities(request, candidate);
      validateCanonicalGenerationCapabilities(request, candidate, { resolvedReferences });
      const body = buildPaidVideoRequestBody({ request, engine: candidate.engine, resolvedReferences, quoteId: 'fixture-quote', canonicalPricing: mockPricing });
      assert.equal((body.inputs as unknown[]).length, originals.length);
      assert.equal(body.aspectRatio, '21:9');
      assert.equal(body.audio, false);
      if (mode === 'i2v') {
        assert.equal(body.imageUrl, originals.includes(first) ? first.storageUrl : undefined);
        assert.equal(body.endImageUrl, originals.includes(last) ? last.storageUrl : undefined);
      }
    }
    for (const mode of ['i2v', 'ref2v'] as const) {
      assert.throws(() => validateCanonicalGenerationCapabilities(canonical(id, mode).request, candidate), { kind: 'reference_required' });
    }
    const withUnownedFrame = canonical(id, 'i2v', [last]).request;
    withUnownedFrame.references = [{ kind: 'https', url: last.storageUrl, role: 'last_frame', mediaKind: 'image' }];
    assert.throws(() => validateCanonicalGenerationCapabilities(withUnownedFrame, candidate), { kind: 'reference_invalid' });
  }
});

test('Exact HappyWan Modify and Extend pricing and dispatch preserve trusted duration and ordered source guides', async () => {
  const catalog = await listPublicAgentGenerationEngines(catalogDeps);
  const source = reference(3, 'video', 'source', 6.25);
  const guides = [reference(5, 'video', 'reference', 2.5), reference(4, 'video', 'reference', 3.25),
    reference(6, 'image', 'reference'), reference(7, 'audio', 'reference', 7)];
  for (const id of engineIds) {
    const candidate = catalog.find(entry => entry.engine.id === id);
    assert.ok(candidate, id);
    for (const mode of ['v2v', 'extend'] as const) {
      const { request, resolvedReferences } = canonical(id, mode, [source, ...guides]);
      validateCanonicalGenerationCapabilities(request, candidate);
      validateCanonicalGenerationCapabilities(request, candidate, { resolvedReferences });
      const body = buildPaidVideoRequestBody({ request, engine: candidate.engine, resolvedReferences, quoteId: 'fixture-quote', canonicalPricing: mockPricing });
      assert.deepEqual((body.inputs as { url: string; slotId: string }[]).map(({ url, slotId }) => [url, slotId]), [
        [source.storageUrl, 'video_url'], [guides[2].storageUrl, 'reference_image_urls'],
        [guides[0].storageUrl, 'reference_video_urls'], [guides[1].storageUrl, 'reference_video_urls'], [guides[3].storageUrl, 'reference_audio_urls'],
      ]);
      assert.equal(body.durationSec, mode === 'extend' ? 8 : undefined);
      assert.equal(body.aspectRatio, undefined);
      await priceCanonicalGeneration(request, 'member', {
        estimateImage: async () => { throw new Error('Unexpected image pricing'); },
        computeVideoPreflight: async (input, options) => {
          assert.equal(input.durationSec, mode === 'extend' ? 8 : 6.25);
          assert.equal(options?.trustedMediaPricingFacts?.inputVideoDurationSec, 12);
          assert.equal(options?.trustedMediaPricingFacts?.inheritedDurationSec, mode === 'v2v' ? 6.25 : undefined);
          return { ok: true, total: 500, currency: 'USD', pricing: mockPricing };
        },
      }, { resolvedEngine: candidate.engine, resolvedReferences });
      await priceCanonicalGenerationWithBilling(request, 'member', { resolvedEngine: candidate.engine, resolvedReferences }, async context => {
        assert.equal(context.durationSec, mode === 'extend' ? 8 : 6.25);
        assert.equal(context.inputVideoDurationSec, 12);
        assert.equal(context.inheritedDurationSec, mode === 'v2v' ? 6.25 : undefined);
        return mockPricing;
      });
      const submittedTiming = { meta: { output_duration_sec: 6.25 } };
      assert.equal(operationReservationDuration(request, {}, submittedTiming), mode === 'v2v' ? 6 : undefined);
      assert.throws(() => validateCanonicalGenerationCapabilities(canonical(id, mode).request, candidate), { kind: 'reference_required' });
      if (mode === 'v2v') {
        assert.throws(() => validateCanonicalGenerationCapabilities({
          ...request, settings: { ...request.settings, durationSec: 6 },
        }, candidate, { resolvedReferences }), { field: 'durationSec' });
      }
    }
  }
});

test('HappyWan resolves fresh video and audio timing from owned originals and counts repeated input positions', async () => {
  const candidate = (await listPublicAgentGenerationEngines(catalogDeps)).find(entry => entry.engine.id === 'happywan');
  assert.ok(candidate);
  const source = reference(3, 'video', 'source', 6.25);
  const audio = reference(7, 'audio', 'reference', 7);
  const { request } = canonical('happywan', 'v2v', [source, { ...source, role: 'reference' }, audio]);
  const observed: string[] = [];
  const resolvedReferences = await resolveGenerationReferencesForActor(request, actor, {
    resolveOwnedReferenceAsset: async (_, id) => {
      const original = id === source.assetId ? source : audio;
      return { ...original, durationSec: 4 };
    },
    happyWanMedia: {
      video: async (url, userId) => {
        assert.equal(userId, actor.userId);
        observed.push(url);
        return { width: 1280, height: 720, durationSec: 24.5, fps: 24 };
      },
      audio: async (url, userId) => {
        assert.equal(userId, actor.userId);
        observed.push(url);
        return 2.25;
      },
    },
  });
  assert.deepEqual(observed.sort(), [source.storageUrl, audio.storageUrl]);
  assert.deepEqual(resolvedReferences.map(ref => ref.durationSec), [24.5, 24.5, 2.25]);
  assert.throws(() => validateCanonicalGenerationCapabilities(request, candidate, { resolvedReferences }), {
    kind: 'reference_invalid', referenceFailure: 'combined_duration_exceeded',
  });
});

test('MCP prepared quote, Studio estimate and locked repricing use the same active HappyWan tariff', async () => {
  const catalog = await listPublicAgentGenerationEngines(catalogDeps);
  const source = reference(2, 'video', 'source', 6.25);
  const additional = reference(3, 'video', 'reference', 2.5);
  const image = reference(4, 'image', 'last_frame');
  const audio = reference(5, 'audio', 'reference', 2.5);
  const executor = { query: async () => { throw new Error('The local quote fixture must never execute SQL.'); } } as TransactionQueryExecutor;
  for (const [mode, originals, output, inputVideo, cents] of [
    ['t2v', [], 8, 0, 359],
    ['i2v', [image], 8, 0, 359],
    ['ref2v', [additional, audio], 8, 2.5, 426],
    ['v2v', [source, additional], 6.25, 8.75, 516],
    ['extend', [source, additional], 8, 8.75, 594],
  ] as const) {
    const { request, resolvedReferences } = canonical('happywan-prime', mode, originals);
    let captured: { request: CanonicalGenerationRequest; canonicalPricing: PricingSnapshot } | undefined;
    const prepareDependencies: Partial<PrepareGenerationDependencies> = {
      paidGenerationEnabled: () => true, getAccountRestriction: async () => null,
      requireReferenceRights: async () => undefined, resolveMembershipPricing: async () => membership,
      listPublicEngines: async () => catalog, resolveGenerationReferences: async () => resolvedReferences,
      resolveRequestExecutability: (current, candidate, references) =>
        resolveAgentGenerationRequestExecutability(current, candidate.engine, references, falEnvironment),
      priceGeneration: priceWithActiveTariff,
      getWalletSummary: async () => ({ balanceCents: 5_000, hasCompletedTopUp: true, pendingCents: 0, currency: 'USD' }),
      withTransaction: callback => callback(executor),
      checkSpendingLimits: async () => ({ allowed: true, acceptedTodayCents: 0, projectedTodayCents: cents,
        limits: { perGenerationCents: null, dailyCents: null, webApprovalAboveCents: null } }),
      insertPreparedQuote: async input => {
        captured = { request: input.request, canonicalPricing: input.pricingSnapshot.canonicalPricing as PricingSnapshot };
        return {
          ...input, quoteId: '123e4567-e89b-42d3-a456-426614174000',
          createdAt: new Date('2026-12-07T17:00:00Z'), expiresAt: new Date('2026-12-07T17:10:00Z'),
          state: 'prepared', jobId: null,
        } as Awaited<ReturnType<PrepareGenerationDependencies['insertPreparedQuote']>>;
      },
    };
    const prepare = createPrepareGenerationForActorService('https://maxvideoai.com/account/connections',
      { clientIp: null, userAgent: null }, prepareDependencies);
    const quote = await prepare(request, mcpActor);
    assert.equal(quote.price.amountCents, cents, mode);
    assert.equal(quote.confirmationRequired, true);
    assert.equal(quote.outputDurationSec, mode === 'v2v' ? output : undefined);
    assert.ok(captured);
    assert.equal(captured.request.settings.durationSec, mode === 'v2v' ? undefined : output);
    assert.equal(captured.canonicalPricing.meta?.output_duration_sec, output);
    assert.equal(captured.canonicalPricing.meta?.input_video_duration_sec, inputVideo);
    assert.equal(captured.canonicalPricing.meta?.customerTariffCellId, `happywan-prime-${mode}-1080p-20261207`);
    const studio = createStudioVideoGenerationService(actor, { enabled: true, prepareDependencies });
    const studioEstimate = await studio.estimate(request, async () => resolvedReferences);
    assert.equal(studioEstimate.price.amountCents, cents, mode);
    assert.equal(studioEstimate.outputDurationSec, output);
    assert.equal(studioEstimate.quoteRequired, true);
    const candidate = catalog.find(entry => entry.engine.id === request.engineId);
    assert.ok(candidate);
    const locked = await priceCanonicalGenerationWithBilling(request, 'member', { resolvedEngine: candidate.engine, resolvedReferences },
      context => computeCanonicalBillingSnapshot(context, tariffFixture));
    assert.deepEqual(JSON.parse(JSON.stringify(locked.pricingSnapshot)), captured.canonicalPricing);
  }
});

test('HappyWan project budget prices text and frame requests and defers media-dependent rows to preparation', async () => {
  const catalog = await listPublicAgentGenerationEngines(catalogDeps);
  const dependencies = {
    listPublicEngines: async () => catalog,
    getMembershipStatus: async () => ({ pricing: membership }),
    computeCatalogRevision: computeGenerationCatalogRevision,
    priceGeneration: async (request: CanonicalGenerationRequest) => {
      const candidate = catalog.find(entry => entry.engine.id === request.engineId);
      assert.ok(candidate);
      return priceWithActiveTariff(request, 'member', { resolvedEngine: candidate.engine });
    },
  };
  const line = { purpose: 'Product shot', engineId: 'happywan', mode: 't2v' as const, clipCount: 2, attemptsPerClip: 3,
    settings: { durationSec: 8, resolution: '720p', aspectRatio: '21:9' } };
  for (const mode of ['t2v', 'i2v'] as const) {
    const budget = await calculateAgentProjectBudget({ proposals: [{ name: 'Shoot', lines: [{
      ...line, mode, ...(mode === 'i2v' ? { referenceRoles: ['last_frame'] as const } : {}),
    }] }] }, mcpActor, dependencies);
    assert.equal(budget.proposals[0].lines[0].unitPrice.amountCents, 128);
    assert.equal(budget.proposals[0].total.amountCents, 768);
    assert.equal(budget.quoteRequired, true);
  }
  for (const mode of ['ref2v', 'v2v', 'extend'] as const) {
    await assert.rejects(calculateAgentProjectBudget({ proposals: [{ name: 'Shoot', lines: [{ ...line, mode }] }] }, mcpActor, {
      ...dependencies, priceGeneration: async () => { throw new Error('Role-only media pricing must not run.'); },
    }), { code: 'REFERENCE_REQUIRED' });
  }
});

test('image-only HappyWan presenter estimates match owned photo pricing without importing or quoting', async () => {
  const catalog = await listPublicAgentGenerationEngines(catalogDeps);
  const priced: CanonicalGenerationRequest[] = [];
  const dependencies = {
    listPublicEngines: async () => catalog,
    getMembershipStatus: async () => ({ pricing: membership }),
    computeCatalogRevision: computeGenerationCatalogRevision,
    priceGeneration: async (request: CanonicalGenerationRequest) => {
      priced.push(request);
      const candidate = catalog.find(entry => entry.engine.id === request.engineId);
      assert.ok(candidate);
      return priceProjectBudgetLine(request, 'member', candidate, activeTariffDependencies);
    },
  };
  const makeLine = (durationSec: number, images: number, clipCount = 1) => ({
    engineId: 'happywan', mode: 'ref2v' as const, purpose: 'Presenter speaking to camera',
    settings: { durationSec, resolution: '720p', aspectRatio: '16:9', audio: true },
    referenceRoles: Array.from({ length: images }, () => 'reference_image' as const),
    clipCount, attemptsPerClip: 1,
  });
  const lines = [makeLine(39, 2), makeLine(42, 6), makeLine(45, 1), makeLine(30, 1, 2)];
  const result = await calculateAgentProjectBudget({
    proposals: lines.map((line, i) => ({ name: 'Take ' + i, lines: [line] })),
  }, mcpActor, dependencies);
  assert.deepEqual(result.proposals.map(p => p.total.amountCents), [624, 672, 720, 960]);
  assert.deepEqual(result.proposals.map(p => p.intendedOutputDurationSec), [39, 42, 45, 60]);
  assert.deepEqual(result.proposals.map(p => p.lines[0].referenceCount), [2, 6, 1, 1]);
  assert.ok(result.proposals.every(p => p.lines[0].referenceAssumption === 'images_only'));
  assert.equal(result.quoteRequired, true);
  assert.equal(result.nextAction, 'discuss_and_refine');
  assert.doesNotMatch(JSON.stringify(result), /project-pricing|https:|assetId|quoteId/);
  for (const engineId of engineIds) {
    const line = { ...makeLine(45, 50), engineId };
    const estimate = await calculateAgentProjectBudget({ proposals: [{ name: 'Full set', lines: [line] }] }, mcpActor, dependencies);
    const resolvedReferences = line.referenceRoles.map((_, slot) => ({ ...reference(slot, 'image', 'reference'), slot }));
    const actual = await priceWithActiveTariff({
      ...priced.at(-1)!,
      references: resolvedReferences.map(({ assetId, role, slot }) => ({ kind: 'asset' as const, assetId, role, slot })),
    }, 'member', { resolvedEngine: catalog.find(entry => entry.engine.id === engineId)!.engine, resolvedReferences });
    assert.equal(estimate.proposals[0].total.amountCents, actual.priceCents);
  }
  await assert.rejects(priceWithActiveTariff(priced[0], 'member', { resolvedEngine: catalog.find(entry => entry.engine.id === 'happywan')!.engine }),
    /verified metadata/, 'Budget placeholders can never be priced as an executable quote');
  const minutes = await calculateAgentProjectBudget({proposals:[
    {name:'Three minutes',lines:[makeLine(45,1,4)]},
    {name:'Trois minutes trente',lines:[makeLine(45,1,4), makeLine(30,1)]},
    {name:'Three and a half minutes',lines:[makeLine(42,1,5)]},
    {name:'Four minutes',lines:[makeLine(30,1,8)]},
  ]},mcpActor,dependencies);
  assert.deepEqual(minutes.proposals.map(p=>[p.intendedOutputDurationSec,p.total.amountCents]),
    [[180,2880],[210,3360],[210,3360],[240,3840]]);
  const pricedBefore = priced.length;
  for (const [mode, referenceRoles, code] of [
    ['ref2v', [], 'REFERENCE_REQUIRED'],
    ['ref2v', ['reference'], 'REFERENCE_REQUIRED'],
    ['ref2v', ['reference_image', 'reference'], 'REFERENCE_INVALID'],
    ['ref2v', ['reference_image', 'source'], 'REFERENCE_INVALID'],
    ['ref2v', makeLine(6, 51).referenceRoles, 'REFERENCE_INVALID'],
    ['t2v', ['reference_image'], 'REFERENCE_INVALID'],
    ['i2v', ['reference_image'], 'REFERENCE_INVALID'],
    ['v2v', ['reference_image'], 'REFERENCE_REQUIRED'],
    ['extend', ['reference_image'], 'REFERENCE_REQUIRED'],
  ] as const) {
    await assert.rejects(calculateAgentProjectBudget({ proposals: [{ name: 'Reject', lines: [{
      ...makeLine(6, 1), mode, referenceRoles,
    }] }] }, mcpActor, dependencies), { code });
  }
  await assert.rejects(calculateAgentProjectBudget({
    proposals: [{ name: 'Too long', lines: [makeLine(46, 1)] }],
  }, mcpActor, dependencies), { code: 'PARAMETER_INVALID', message:/one clip.*total duration.*clipCount/i });
  assert.equal(priced.length, pricedBefore);
});

test('Studio materializes HappyWan Modify with source timing and Extend with a continuation', async () => {
  const catalog = await listPublicAgentGenerationEngines(catalogDeps);
  const video = createStudioVideoGenerationService(actor, { enabled: true, prepareDependencies: { listPublicEngines: async () => catalog } });
  const factories = { video: () => video } as StudioMediaFactories;
  const source = reference(2, 'video', 'source', 6.25);
  const guide = reference(3, 'video', 'reference', 2.5);
  const inputs = [source, guide].map(original => ({ type: 'asset' as const, kind: 'video' as const, assetId: original.assetId }));
  const input = { requestId: 'abcdef00-1234-4a56-a456-426614174000', message: 'Refine the camera movement.', references: [], attachments: inputs };
  for (const mode of ['v2v', 'extend'] as const) {
    const action = studioMediaIntentSchema.parse({
      action: 'video.prepare', reply: 'Review the clip.', modelId: 'happywan-prime',
      prompt: input.message, source: null, mode, references: [
        { ref: inputs[0], role: 'source' }, { ref: inputs[1], role: 'reference' },
      ], settings: [{ name: 'resolution', value: '480p' }, ...(mode === 'extend' ? [{ name: 'durationSec', value: 45 }] : [])],
    });
    const preparation = await validateStudioMediaRequest(actor, action, input, factories, true, {
      resolveMedia: async (_, ref) => {
        const original = ref.type === 'asset' && ref.assetId === source.assetId ? source : guide;
        return { kind: 'video', url: original.storageUrl, mime: original.mimeType, width: 1280, height: 720,
          sizeBytes: original.sizeBytes, durationSec: original.durationSec, originalName: original.originalName } as never;
      },
      happyWanMedia: { video: async url => ({ width: 1280, height: 720, fps: 24, durationSec: url === source.storageUrl ? 6.25 : 2.5 }) },
    });
    const request = await preparation.materialize();
    assert.equal(request.settings.durationSec, mode === 'extend' ? 45 : undefined);
    assert.equal(request.settings.aspectRatio, undefined);
    assert.equal(preparation.extensionOutput, mode === 'extend' ? 'continuation' : undefined);
  }
});

test('Workspace Milo retains HappyWan guide slots and describes inherited Modify timing', async () => {
  const slots = { image: 0, video: 0, audio: 0 };
  const drafts = fullReferenceSet.map((kind, index) => ({
    fieldId: `reference_${kind}_urls`, slot: slots[kind]++, label: `Guide ${index + 1}`,
    ref: { type: 'asset' as const, kind, assetId: assetId(index) },
  }));
  const base: PromptAssistanceRequest = { locale: 'en', draftRevision: 0, requestId: 'abcdef00-1234-4a56-a456-426614174000',
    sessionId: 'abcdef00-1234-4a56-a456-426614174001', message: 'Refine the motion.', draft: {
      surface: 'video', engineId: 'happywan', mode: 'ref2v', target: 'prompt', text: 'Keep the motion steady.',
      settings: { resolution: '1080p', durationSec: 8, aspectRatio: '21:9', audio: true }, references: drafts,
    } };
  const deps = { catalog: catalogDeps, resolveMedia: async (_: string, ref: { kind: string }) =>
    ({ kind: ref.kind, url: 'https://assets.example.com/reference', width: 1280, height: 720, durationSec: ref.kind === 'image' ? null : 6.25 }) as never };
  const guides = await buildPromptAssistanceContext(actor.userId, base, deps);
  assert.equal(guides.references.length, 70);
  assert.equal(guides.settings.aspectRatio, '21:9');
  const source = { fieldId: 'video_url', slot: 0, label: 'Source video', ref: drafts[50].ref };
  const modify = await buildPromptAssistanceContext(actor.userId, {
    ...base, draft: { ...base.draft, engineId: 'happywan-prime', mode: 'v2v', references: [source] },
  }, deps);
  assert.equal(modify.model.id, 'happywan-prime');
  assert.equal(modify.settings.durationPolicy, 'source_video');
  assert.equal(modify.settings.durationSec, 6.25);
  assert.equal(modify.settings.aspectRatio, 'source');
  const extend = await buildPromptAssistanceContext(actor.userId, {
    ...base, draft: { ...base.draft, mode: 'extend', references: [source] },
  }, deps);
  assert.equal(extend.settings.durationSec, 8);
  assert.equal(extend.settings.aspectRatio, undefined);
});

test('Workspace Create and source actions expose the compatible HappyWan inputs and request fields', () => {
  const readyAsset = (kind: ReferenceAsset['kind']): ReferenceAsset => ({
    id: 'selection', assetId: assetId(1), kind, url: `https://assets.example.com/clip.${kind === 'video' ? 'mp4' : 'png'}`,
    status: 'ready', name: 'Original', ...(kind === 'video' ? { durationSec: 5.25 } : {}),
  });
  for (const id of engineIds) {
    const engine = catalogEntries.find(entry => entry.id === id)?.engine;
    assert.ok(engine);
    const modeToggles = buildComposerModeToggles({ selectedEngine: engine, audioWorkflowLocked: false, uiLocale: 'en',
      workflowCopy: { generateVideo: 'Create', removeAudioToUnlock: '', audioUnsupported: '', audioLocked: '', audioLockedFallback: '' } });
    assert.ok(modeToggles?.some(toggle => toggle.mode === 'v2v'));
    assert.ok(modeToggles?.some(toggle => toggle.mode === 'extend'));
    const form = coerceFormState(engine, 't2v', null);
    for (const [inputAssets, expectedMode] of [
      [{}, 't2v'], [{ start_image_url: [readyAsset('image')] }, 'i2v'], [{ end_image_url: [readyAsset('image')] }, 'i2v'],
      [{ reference_video_urls: [readyAsset('video')] }, 'ref2v'],
    ] as const) {
      const workflow = resolveWorkspaceWorkflow({ engine, form, inputAssets: { ...inputAssets }, klingElements: [] });
      assert.equal(workflow.submissionMode, expectedMode);
      const fields = summarizeWorkspaceInputSchema({ selectedEngine: engine, ...workflow, uiLocale: 'en' }).assetFields;
      assert.deepEqual(fields.map(({ field }) => field.id), ['start_image_url', 'end_image_url', 'reference_image_urls', 'reference_video_urls', 'reference_audio_urls']);
    }
    for (const mode of ['v2v', 'extend'] as const) {
      const inputAssets = { video_url: [readyAsset('video')], reference_video_urls: [readyAsset('video')] };
      const sourceForm = { ...coerceFormState(engine, mode, form), ...(mode === 'extend' ? { durationSec: 45, durationOption: 45 } : {}) };
      const workflow = resolveWorkspaceWorkflow({ engine, form: sourceForm, inputAssets, klingElements: [] });
      assert.equal(workflow.submissionMode, mode);
      const fields = summarizeWorkspaceInputSchema({ selectedEngine: engine, ...workflow, uiLocale: 'en' }).assetFields;
      assert.deepEqual(fields.map(({ field, required }) => [field.id, required]), [
        ['video_url', true], ['reference_image_urls', false], ['reference_video_urls', false], ['reference_audio_urls', false],
      ]);
      const preflight = buildWorkspacePreflightRequest({ form: sourceForm, selectedEngine: engine, submissionMode: mode,
        effectiveDurationSec: mode === 'v2v' ? 5.25 : 45, supportsAudioToggle: true, voiceControlEnabled: false, inputAssets, memberTier: 'Member' });
      assert.equal(preflight.durationSec, mode === 'v2v' ? undefined : 45);
      assert.equal(preflight.durationOption, mode === 'v2v' ? undefined : 45);
      assert.equal(preflight.aspectRatio, undefined);
      assert.deepEqual(preflight.inputs?.map(item => item.slotId), ['video_url', 'reference_video_urls']);
    }
  }
});
