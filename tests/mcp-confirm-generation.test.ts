import { listPublicAgentGenerationEngines } from '../frontend/src/server/agent-api/model-catalog';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';

import { listFalEngines } from '../frontend/src/config/falEngines';
import type { TransactionQueryExecutor } from '../frontend/src/lib/db';
import {
  computeGenerationCatalogRevision,
} from '../frontend/src/server/agent-api/catalog-revision';
import {
  confirmGeneration,
  confirmGenerationForActor,
  type ConfirmGenerationDependencies,
} from '../frontend/src/server/agent-api/confirm-generation';
import { AgentApiError } from '../frontend/src/server/agent-api/errors';
import { buildGenerationPricingSnapshot, prepareGenerationForActor } from '../frontend/src/server/agent-api/prepare-generation';
import type { GenerationActor } from '../frontend/src/server/agent-api/generation-actor';
import {
  hashCanonicalGenerationRequest,
} from '../frontend/src/server/agent-api/generation-normalization';
import type { CanonicalGenerationRequest } from '../frontend/src/server/agent-api/generation-types';
import {
  priceCanonicalGeneration,
  priceCanonicalGenerationInExecutor,
} from '../frontend/src/server/agent-api/generation-pricing';
import type { AgentPublicGenerationEngine } from '../frontend/src/server/agent-api/model-catalog';
import type { AgentPrincipal } from '../frontend/src/server/agent-api/principal';
import type { ResolvedReference } from '../frontend/src/server/agent-api/reference-types';
import {
  submitReservedPaidGeneration,
  type PaidGenerationExecution,
} from '../frontend/src/server/agent-api/paid-generation-execution';
import type { McpGenerationQuote } from '../frontend/src/server/agent-api/quote-repository';
import type { AgentGenerationStatus } from '../frontend/src/server/generations/generation-status';
import {
  createMaxVideoAiMcpServer,
  type MaxVideoAiMcpServices,
} from '../frontend/src/server/mcp/server';
import type { EngineCaps, EngineModeUiCaps } from '../frontend/types/engines';

const QUOTE_ID = '123e4567-e89b-42d3-a456-426614174000';
const USER_ID = 'user-confirm';
const CLIENT_ID = 'codex-client';
const NOW = new Date('2026-07-16T12:00:00.000Z');
const EXPIRES_AT = new Date('2026-07-16T12:10:00.000Z');

const principal: AgentPrincipal = {
  userId: USER_ID,
  clientId: CLIENT_ID,
  emailVerified: true,
  authMethod: 'oauth',
};

const videoRequest: CanonicalGenerationRequest = {
  schemaVersion: 1,
  surface: 'video',
  engineId: 'seedance-2-0-mini',
  mode: 't2v',
  prompt: 'A private cinematic paper city',
  settings: {
    durationSec: 5,
    resolution: '720p',
    aspectRatio: '16:9',
    audio: true,
  },
  references: [],
  outputCount: 1,
};

const imageRequest: CanonicalGenerationRequest = {
  schemaVersion: 1,
  surface: 'image',
  engineId: 'flux-pro',
  mode: 't2i',
  prompt: 'A private paper city keyframe',
  settings: {
    resolution: '1024x1024',
    aspectRatio: '1:1',
    quality: 'high',
  },
  references: [],
  outputCount: 1,
};

test('confirmation rejects an older payable quote with an unsupported reference host before reserving credits', async () => {
  const request: CanonicalGenerationRequest = { ...videoRequest, mode: 'i2v', references: [
    { kind: 'https', mediaKind: 'image', role: 'source', url: 'https://cloud.inference.sh/private.png' },
  ] };
  const { dependencies, captures } = baseDependencies(request);
  await assert.rejects(confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
    (error: unknown) => error instanceof AgentApiError && error.code === 'REFERENCE_INVALID');
  assert.equal(captures.events.includes('reserve_video'), false);
  assert.equal(captures.events.includes('claim_quote'), false);
  assert.equal(captures.providerCalls, 0);
});

test('confirmation rejects an older Veo quote with the same frame before reserving credits', async () => {
  const entry = listFalEngines().find((engine) => engine.id === 'veo-3-1-fast');
  assert.ok(entry);
  const candidate: AgentPublicGenerationEngine = {
    engine: entry.engine, surface: 'video', publicModes: ['fl2v'],
    modeCaps: { fl2v: entry.modes.find((mode) => mode.mode === 'fl2v')!.ui },
  };
  const first: ResolvedReference = {
    assetId: 'shared-frame', role: 'first_frame', mediaKind: 'image',
    storageUrl: 'https://cdn.maxvideoai.com/private/frame.png',
    mimeType: 'image/png', width: 1920, height: 1080, durationSec: null,
  };
  const resolved: ResolvedReference[] = [first, { ...first, role: 'last_frame' }];
  const request: CanonicalGenerationRequest = {
    ...videoRequest, engineId: entry.id, mode: 'fl2v',
    settings: { ...videoRequest.settings, durationSec: 4, audio: false },
    references: resolved.map(({ assetId, role }) => ({ kind: 'asset', assetId, role })),
  };
  const catalogRevision = computeGenerationCatalogRevision([candidate]);
  const quote = quoteFor(request, { catalogRevision });
  const stored = { ...quote, pricingSnapshot: buildGenerationPricingSnapshot({
    priceCents: quote.priceCents, currency: 'USD',
    membershipTier: 'member', pricingSnapshot: canonicalPricing(quote.priceCents),
  }, request, catalogRevision, membership, resolved) };
  const { dependencies, captures } = baseDependencies(request, {
    lockOwnedQuote: async () => ({ quote: stored, databaseNow: NOW }),
    listPublicEngines: async () => [candidate],
    resolveGenerationReferences: async () => resolved,
  });

  await assert.rejects(confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
    (error: unknown) => error instanceof AgentApiError
      && error.code === 'REFERENCE_INVALID' && /different image.*last.frame/i.test(error.message));
  for (const event of ['pricing', 'spending', 'reserve_video', 'claim_quote']) {
    assert.equal(captures.events.includes(event), false, event);
  }
  assert.equal(captures.providerCalls, 0);
});

test('confirmation pricing preserves the prepared ModelArk extension video-input tier', async () => {
  const entry = listFalEngines().find((candidate) => candidate.id === 'seedance-2-5');
  assert.ok(entry);
  const candidate: AgentPublicGenerationEngine = {
    engine: entry.engine,
    surface: 'video',
    publicModes: ['t2v', 'i2v', 'ref2v', 'v2v', 'extend'],
    modeCaps: Object.fromEntries(entry.modes.map((mode) => [mode.mode, mode.ui])),
  };
  const request: CanonicalGenerationRequest = {
    schemaVersion: 1,
    surface: 'video',
    engineId: 'seedance-2-5',
    mode: 'extend',
    prompt: 'Extend the source video.',
    settings: { durationSec: 4, resolution: '480p', aspectRatio: '16:9', audio: true },
    references: [{
      kind: 'asset',
      assetId: 'owned-extend-source',
      role: 'source',
    }],
    outputCount: 1,
  };
  const resolvedReferences = [{ assetId: 'owned-extend-source', role: 'source' as const, mediaKind: 'video' as const,
    storageUrl: 'https://media.example.test/source.mp4', durationSec: 4, width: 1280, height: 720, mimeType: 'video/mp4' }];
  const prepared = await priceCanonicalGeneration(request, 'member', undefined, { resolvedReferences, resolvedEngine: entry.engine });
  const confirmed = await priceCanonicalGenerationInExecutor(request, 'member', {
    candidate,
    executor: { async query() { return []; } } as TransactionQueryExecutor,
    resolvedReferences,
  });
  assert.equal(
    (prepared.pricingSnapshot.meta as Record<string, unknown>).byteplus_billing_input_type,
    'video_input',
  );
  assert.equal(
    (confirmed.pricingSnapshot.meta as Record<string, unknown>).byteplus_billing_input_type,
    'video_input',
  );
  assert.equal(confirmed.priceCents, prepared.priceCents);
  assert.equal(confirmed.currency, prepared.currency);
});

test('confirmation pricing distinguishes ref2v video, image, and DB-verified video references', async () => {
  const entry = listFalEngines().find((candidate) => candidate.id === 'seedance-2-5');
  assert.ok(entry);
  const candidate: AgentPublicGenerationEngine = {
    engine: entry.engine,
    surface: 'video',
    publicModes: ['t2v', 'i2v', 'ref2v', 'v2v', 'extend'],
    modeCaps: Object.fromEntries(entry.modes.map((mode) => [mode.mode, mode.ui])),
  };
  const baseRequest: CanonicalGenerationRequest = {
    schemaVersion: 1,
    surface: 'video',
    engineId: 'seedance-2-5',
    mode: 'ref2v',
    prompt: 'Follow the reference motion.',
    settings: { durationSec: 4, resolution: '480p', aspectRatio: '16:9', audio: true },
    references: [],
    outputCount: 1,
  };
  const cases = [
    {
      label: 'https video',
      references: [{
        kind: 'https' as const,
        url: 'https://cdn.example.com/reference.mp4',
        role: 'reference' as const,
        mediaKind: 'video' as const,
      }],
      resolvedReferences: [],
      expected: 'video_input',
    },
    {
      label: 'https image',
      references: [{
        kind: 'https' as const,
        url: 'https://cdn.example.com/reference.png',
        role: 'reference' as const,
        mediaKind: 'image' as const,
      }],
      resolvedReferences: [],
      expected: 'no_video_input',
    },
    {
      label: 'resolved asset video',
      references: [{ kind: 'asset' as const, assetId: 'video-asset', role: 'reference' as const }],
      resolvedReferences: [{
        assetId: 'video-asset',
        role: 'reference' as const,
        mediaKind: 'video' as const,
        storageUrl: 'https://assets.example.com/reference.mp4',
        width: 1920,
        height: 1080,
        mimeType: 'video/mp4',
        durationSec: 4,
      }],
      expected: 'video_input',
    },
  ];

  for (const scenario of cases) {
    const request = { ...baseRequest, references: scenario.references };
    const prepared = await priceCanonicalGeneration(
      request,
      'member',
      undefined,
      { resolvedReferences: scenario.resolvedReferences },
    );
    const confirmed = await priceCanonicalGenerationInExecutor(request, 'member', {
      candidate,
      executor: { async query() { return []; } } as TransactionQueryExecutor,
      resolvedReferences: scenario.resolvedReferences,
    });
    for (const pricing of [prepared, confirmed]) {
      assert.equal(
        (pricing.pricingSnapshot.meta as Record<string, unknown>).byteplus_billing_input_type,
        scenario.expected,
        scenario.label,
      );
    }
    assert.equal(confirmed.priceCents, prepared.priceCents, scenario.label);
  }
});

test('confirmation passes DB-verified ref2v video media into transactional pricing', async () => {
  const entry = listFalEngines().find((candidate) => candidate.id === 'seedance-2-5');
  assert.ok(entry);
  const candidate: AgentPublicGenerationEngine = {
    engine: entry.engine,
    surface: 'video',
    publicModes: ['t2v', 'i2v', 'ref2v', 'v2v', 'extend'],
    modeCaps: Object.fromEntries(entry.modes.map((mode) => [mode.mode, mode.ui])),
  };
  const request: CanonicalGenerationRequest = {
    schemaVersion: 1,
    surface: 'video',
    engineId: 'seedance-2-5',
    mode: 'ref2v',
    prompt: 'Follow the private reference motion.',
    settings: { durationSec: 4, resolution: '480p', aspectRatio: '16:9', audio: true },
    references: [{ kind: 'asset', assetId: 'video-asset', role: 'reference' }],
    outputCount: 1,
  };
  const resolvedReferences = [{
    assetId: 'video-asset',
    role: 'reference' as const,
    mediaKind: 'video' as const,
    storageUrl: 'https://assets.example.com/reference.mp4',
    durationSec: 10,
    width: 1920,
    height: 1080,
    mimeType: 'video/mp4',
  }];
  const catalogRevision = computeGenerationCatalogRevision([candidate]);
  const stored = quoteFor(request, { catalogRevision });
  let billingInputType: unknown;
  const { dependencies } = baseDependencies(request, {
    lockOwnedQuote: async () => ({ quote: stored, databaseNow: NOW }),
    listPublicEngines: async () => [candidate],
    resolveGenerationReferences: async () => resolvedReferences,
    priceGeneration: async (canonicalRequest, tier, input) => {
      const pricing = await priceCanonicalGenerationInExecutor(canonicalRequest, tier, {
        executor: { async query() { return []; } } as TransactionQueryExecutor,
        candidate,
        resolvedReferences: input.resolvedReferences,
      });
      billingInputType = (pricing.pricingSnapshot.meta as Record<string, unknown>)
        .byteplus_billing_input_type;
      return pricing;
    },
  });

  await expectAgentError(
    confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
    'QUOTE_EXPIRED',
  );
  assert.equal(billingInputType, 'video_input');
});

for (const referenceEngineId of ['minimax-h3-max', 'wan-3', 'wan-3-prime']) {
test(`${referenceEngineId} confirmation expires a quote when verified reference cost facts change`, async () => {
  const entry = listFalEngines().find((candidate) => candidate.id === referenceEngineId);
  assert.ok(entry);
  const candidate: AgentPublicGenerationEngine = {
    engine: entry.engine, surface: 'video', publicModes: ['t2v', 'i2v', 'ref2v'],
    modeCaps: Object.fromEntries(entry.modes.map(({ mode, ui }) => [mode, ui])),
  };
  const request: CanonicalGenerationRequest = {
    schemaVersion: 1, surface: 'video', engineId: entry.id, mode: 'ref2v',
    prompt: 'Follow the supplied action.', settings: { durationSec: 5, resolution: referenceEngineId === 'minimax-h3-max' ? '768P' : '720p', aspectRatio: '16:9' },
    references: [{ kind: 'asset', assetId: 'reference-video', role: 'reference' }], outputCount: 1,
  };
  const original = {
    assetId: 'reference-video', role: 'reference' as const, mediaKind: 'video' as const,
    storageUrl: 'https://assets.example.com/reference.mp4', width: 1280, height: 720,
    durationSec: 4, mimeType: 'video/mp4', sizeBytes: 1024, originalName: 'reference.mp4',
  };
  const pricingExecutor = { query: async () => [] } as TransactionQueryExecutor;
  const prepared = await priceCanonicalGenerationInExecutor(request, 'member', {
    executor: pricingExecutor, candidate, resolvedReferences: [original],
  });
  const catalogRevision = computeGenerationCatalogRevision([candidate]);
  const stored = quoteFor(request, { catalogRevision, priceCents: prepared.priceCents });
  stored.pricingSnapshot = { ...stored.pricingSnapshot, catalogRevision, canonicalPricing: prepared.pricingSnapshot };
  for (const fresh of [{ ...original, durationSec: 2 }, { ...original, durationSec: null }]) {
    const { dependencies, captures } = baseDependencies(request, {
      listPublicEngines: async () => [candidate],
      lockOwnedQuote: async () => ({ quote: stored, databaseNow: NOW }),
      resolveGenerationReferences: async () => [fresh],
      priceGeneration: (canonical, tier, input) => priceCanonicalGenerationInExecutor(canonical, tier, {
        ...input, executor: pricingExecutor,
      }),
    });
    await expectAgentError(confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies), 'QUOTE_EXPIRED');
    assert.equal(captures.events.includes('reserve_video'), false);
    assert.equal(captures.providerCalls, 0);
  }
});
}

function capability(request: CanonicalGenerationRequest): AgentPublicGenerationEngine {
  const video = request.surface === 'video';
  const modeCaps: EngineModeUiCaps = {
    modes: [request.mode],
    ...(video ? { duration: { options: [5, 10], default: 5 }, fps: [24], audioToggle: true } : {}),
    resolution: video ? ['720p', '1080p'] : ['1024x1024'],
    aspectRatio: video ? ['16:9', '9:16'] : ['1:1'],
  };
  const engine: EngineCaps = {
    id: request.engineId,
    label: video ? 'Seedance 2.0 Mini' : 'Flux Pro',
    provider: 'test-provider',
    status: 'live',
    latencyTier: 'standard',
    modes: [request.mode],
    maxDurationSec: video ? 10 : 0,
    resolutions: (video ? ['720p', '1080p'] : ['1024x1024']) as EngineCaps['resolutions'],
    aspectRatios: (video ? ['16:9', '9:16'] : ['1:1']) as EngineCaps['aspectRatios'],
    fps: video ? [24] : [1],
    audio: video,
    upscale4k: false,
    extend: false,
    motionControls: false,
    keyframes: false,
    params: {},
    inputLimits: { promptMaxChars: 12_000 },
    inputSchema: {
      required: [{ id: 'prompt', type: 'text', label: 'Prompt' }],
      optional: [
        ...(video
          ? [
              { id: 'duration', type: 'enum', label: 'Duration', values: ['5', '10'] } as const,
              { id: 'resolution', type: 'enum', label: 'Resolution', values: ['720p', '1080p'] } as const,
              { id: 'aspect_ratio', type: 'enum', label: 'Ratio', values: ['16:9', '9:16'] } as const,
              { id: 'generate_audio', type: 'boolean', label: 'Audio' } as const,
            ]
          : [
              { id: 'resolution', type: 'enum', label: 'Resolution', values: ['1024x1024'] } as const,
              { id: 'aspect_ratio', type: 'enum', label: 'Ratio', values: ['1:1'] } as const,
              { id: 'quality', type: 'enum', label: 'Quality', values: ['high'] } as const,
            ]),
      ],
    },
    updatedAt: '2026-07-16T00:00:00.000Z',
    ttlSec: 600,
    availability: 'available',
    modeCaps: { [request.mode]: modeCaps },
  };
  return {
    engine,
    surface: request.surface,
    publicModes: [request.mode],
    modeCaps: { [request.mode]: modeCaps },
  };
}

const membership = {
  tier: 'member' as const,
  source: 'app_receipts_rolling_30d' as const,
  spent30Cents: 0,
  thresholdCents: 0,
  discountPercent: 0,
};

function canonicalPricing(priceCents: number, currency = 'USD') {
  return {
    totalCents: priceCents,
    currency,
    membershipTier: membership.tier,
    platformRevenueCents: 20,
    provenance: { source: 'canonical-test' },
  };
}

function quoteFor(
  request: CanonicalGenerationRequest = videoRequest,
  options: Partial<McpGenerationQuote> = {},
): McpGenerationQuote {
  const publicCapability = capability(request);
  const catalogRevision = computeGenerationCatalogRevision([publicCapability]);
  const priceCents = request.surface === 'video' ? 125 : 45;
  return {
    quoteId: QUOTE_ID,
    userId: USER_ID,
    oauthClientId: CLIENT_ID,
    request,
    requestHash: hashCanonicalGenerationRequest(request),
    catalogRevision,
    pricingSnapshot: {
      schemaVersion: 1,
      catalogRevision,
      surface: request.surface,
      engineId: request.engineId,
      membership,
      canonicalPricing: canonicalPricing(priceCents),
    },
    priceCents,
    currency: 'USD',
    fundingMode: 'wallet',
    trialFunding: null,
    state: 'prepared',
    jobId: null,
    expiresAt: EXPIRES_AT,
    claimedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...options,
  };
}

function safeStatus(request: CanonicalGenerationRequest, state = 'accepted'): AgentGenerationStatus {
  return {
    jobId: QUOTE_ID,
    surface: request.surface,
    status: state === 'completed' ? 'completed' : state === 'failed' ? 'failed' : 'accepted',
    progress: state === 'completed' ? 100 : 0,
    message: null,
    priceCents: request.surface === 'video' ? 125 : 45,
    currency: 'USD',
    paymentStatus: state === 'failed' ? 'refunded_wallet' : 'paid_wallet',
    result: null,
    retryAfterSeconds: state === 'accepted' ? 5 : null,
  };
}

function expectedRecovery(request: CanonicalGenerationRequest, state = 'accepted') {
  const raw = safeStatus(request, state);
  const { retryAfterSeconds: _retryAfterSeconds, ...safe } = raw;
  const path = request.surface === 'image' ? '/app/image' : '/app';
  return {
    ...safe,
    result: null,
    library: {
      type: 'open_url',
      purpose: 'media_library',
      label: 'Open the MaxVideoAI media library',
      url: 'https://maxvideoai.com/app/library',
    },
    workspace: {
      type: 'open_url',
      purpose: 'generation',
      label: `Open this ${request.surface} in MaxVideoAI`,
      url: `https://maxvideoai.com${path}?job=${QUOTE_ID}`,
    },
    savedToLibrary: state === 'completed',
    retry: state === 'accepted'
      ? {
          tool: 'get_generation_status',
          arguments: { jobId: QUOTE_ID },
          afterSeconds: 5,
        }
      : null,
  };
}

type Captures = {
  events: string[];
  providerCalls: number;
  acceptedMarks: number;
  failedMarks: number;
  expiredMarks: number;
};

function baseDependencies(
  request: CanonicalGenerationRequest = videoRequest,
  overrides: Partial<ConfirmGenerationDependencies> = {},
): { dependencies: ConfirmGenerationDependencies; captures: Captures } {
  const captures: Captures = {
    events: [], providerCalls: 0, acceptedMarks: 0, failedMarks: 0, expiredMarks: 0,
  };
  const publicCapability = capability(request);
  const storedQuote = quoteFor(request);
  const executor = {
    async query() {
      throw new Error('unit confirmation executor must be injected into dependencies');
    },
  } as TransactionQueryExecutor;
  const dependencies: ConfirmGenerationDependencies = {
    requireReferenceRights: async () => {},
    paidGenerationEnabled: () => {
      captures.events.push('feature');
      return true;
    },
    withTransaction: async (callback) => {
      captures.events.push('transaction');
      return callback(executor);
    },
    lockOwnedQuote: async (_owner, input) => {
      captures.events.push('lock_quote');
      assert.equal(input.executor, executor);
      return { quote: storedQuote, databaseNow: NOW };
    },
    markQuoteExpired: async () => {
      captures.events.push('expire_quote');
      captures.expiredMarks += 1;
      return null;
    },
    getAccountRestriction: async (_userId, input) => {
      captures.events.push('restriction');
      assert.equal(input.executor, executor);
      return null;
    },
    listPublicEngines: async (input) => {
      captures.events.push('catalog');
      assert.equal(input.executor, executor);
      return [publicCapability];
    },
    resolveMembershipPricing: async (_userId, input) => {
      captures.events.push('membership');
      assert.equal(input.executor, executor);
      return membership;
    },
    priceGeneration: async (_canonical, tier, input) => {
      captures.events.push('pricing');
      assert.equal(tier, membership.tier);
      assert.equal(input.executor, executor);
      return {
        priceCents: storedQuote.priceCents,
        currency: storedQuote.currency,
        membershipTier: membership.tier,
        pricingSnapshot: canonicalPricing(storedQuote.priceCents, storedQuote.currency),
      };
    },
    checkSpendingLimits: async (_input, deps) => {
      captures.events.push('spending');
      assert.equal(deps.executor, executor);
      return {
        allowed: true,
        acceptedTodayCents: 0,
        projectedTodayCents: storedQuote.priceCents,
        limits: {
          perGenerationCents: null,
          dailyCents: null,
          webApprovalAboveCents: null,
        },
      };
    },
    reserveInitialJob: async (input, deps) => {
      captures.events.push(`reserve_${request.surface}`);
      assert.equal(deps.executor, executor);
      assert.equal(input.quote.quoteId, QUOTE_ID);
      return {
        jobId: QUOTE_ID,
        surface: request.surface,
        execution: { surface: request.surface, quoteId: QUOTE_ID },
      } as never;
    },
    claimPreparedQuote: async (input, deps) => {
      captures.events.push('claim_quote');
      assert.equal(deps.executor, executor);
      return quoteFor(request, {
        state: 'claimed',
        jobId: input.jobId,
        claimedAt: NOW,
        updatedAt: NOW,
      });
    },
    submitPaidGeneration: async () => {
      captures.events.push('provider');
      captures.providerCalls += 1;
      return { kind: 'accepted' };
    },
    markQuoteAccepted: async () => {
      captures.events.push('accepted_quote');
      captures.acceptedMarks += 1;
      return null;
    },
    markQuoteFailed: async () => {
      captures.events.push('failed_quote');
      captures.failedMarks += 1;
      return null;
    },
    readGenerationStatus: async (input) => {
      captures.events.push('status');
      assert.equal(input.userId, USER_ID);
      assert.equal(input.jobId, QUOTE_ID);
      return safeStatus(request);
    },
    accountUrl: 'https://maxvideoai.com/account/connections',
    ...overrides,
  };
  return { dependencies, captures };
}

async function expectAgentError(operation: Promise<unknown>, code: AgentApiError['code']) {
  await assert.rejects(operation, (error: unknown) => {
    assert.ok(error instanceof AgentApiError);
    assert.equal(error.code, code);
    return true;
  });
}

test('P8 confirmation owners exist and MCP tool imports no provider owner', () => {
  for (const path of [
    'frontend/src/server/agent-api/confirm-generation.ts',
    'frontend/src/server/agent-api/paid-generation-execution.ts',
    'frontend/src/server/mcp/tools/confirm-generation.ts',
  ]) {
    assert.equal(existsSync(path), true, `${path} must exist`);
  }
  const tool = readFileSync('frontend/src/server/mcp/tools/confirm-generation.ts', 'utf8');
  assert.doesNotMatch(tool, /video-provider|fal-submission|byteplus-submission|luma-agents-execution|execute-(?:image|video)-generation/);
});

test('default confirmation revalidates catalog and canonical pricing through the caller transaction executor', () => {
  const confirm = readFileSync('frontend/src/server/agent-api/confirm-generation.ts', 'utf8');
  const catalog = readFileSync('frontend/src/server/agent-api/model-catalog.ts', 'utf8');
  const pricing = readFileSync('frontend/src/server/agent-api/generation-pricing.ts', 'utf8');
  const engines = readFileSync('frontend/src/server/engines.ts', 'utf8');
  assert.match(confirm, /listPublicAgentGenerationEnginesInExecutor/);
  assert.match(confirm, /priceCanonicalGenerationInExecutor/);
  assert.match(catalog, /export async function listPublicAgentGenerationEnginesInExecutor/);
  assert.match(pricing, /export async function priceCanonicalGenerationInExecutor/);
  assert.match(engines, /LOCK TABLE engine_settings, engine_overrides IN SHARE MODE/i);
  assert.doesNotMatch(
    confirm,
    /listPublicEngines:\s*\(\)\s*=>\s*listPublicAgentGenerationEngines\(\)/,
  );
});

test('confirmed must be literal true and input exact before auth, transaction, wallet, job, or provider work', async () => {
  let transactions = 0;
  let providers = 0;
  const dependencies = {
    paidGenerationEnabled: () => true,
    withTransaction: async () => {
      transactions += 1;
      throw new Error('must not run');
    },
    submitPaidGeneration: async () => {
      providers += 1;
      throw new Error('must not run');
    },
  } as unknown as ConfirmGenerationDependencies;

  for (const input of [
    {},
    { confirmed: true },
    { quoteId: QUOTE_ID },
    { quoteId: QUOTE_ID, confirmed: false },
    { quoteId: QUOTE_ID, confirmed: 'true' },
    { quoteId: 'not-a-uuid', confirmed: true },
    { quoteId: QUOTE_ID, confirmed: true, userId: USER_ID },
    { quoteId: QUOTE_ID, confirmed: true, clientId: CLIENT_ID },
    { quoteId: QUOTE_ID, confirmed: true, priceCents: 1 },
    { quoteId: QUOTE_ID, confirmed: true, jobId: 'chosen' },
  ]) {
    await expectAgentError(confirmGeneration(input as never, principal, dependencies), 'PARAMETER_INVALID');
  }
  assert.equal(transactions, 0);
  assert.equal(providers, 0);
});

test('confirmation performs the binding transaction order and submits video only after commit', async () => {
  const { dependencies, captures } = baseDependencies(videoRequest);
  const result = await confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies);
  assert.deepEqual(result, expectedRecovery(videoRequest));
  assert.deepEqual(captures.events, [
    'transaction', 'lock_quote', 'feature', 'restriction', 'catalog', 'membership', 'pricing',
    'spending', 'reserve_video', 'claim_quote', 'provider', 'accepted_quote', 'status',
  ]);
  assert.equal(captures.providerCalls, 1);
  assert.equal(captures.acceptedMarks, 1);
});

test('a prepared retired identity is rejected on catalog reload before price, reservation, or provider submission', async () => {
  const retiredRequest = { ...videoRequest, engineId: 'retired-video-fixture' };
  const { dependencies, captures } = baseDependencies(retiredRequest, {
    listPublicEngines: async () => {
      captures.events.push('catalog');
      return [];
    },
  });
  await expectAgentError(
    confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
    'QUOTE_EXPIRED',
  );
  assert.equal(captures.events.includes('pricing'), false);
  assert.equal(captures.events.includes('spending'), false);
  assert.equal(captures.events.some((event) => event.startsWith('reserve_')), false);
  assert.equal(captures.providerCalls, 0);
});

test('image confirmation uses the same atomic path and returns only the safe job DTO', async () => {
  const { dependencies, captures } = baseDependencies(imageRequest);
  const result = await confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies);
  assert.deepEqual(result, expectedRecovery(imageRequest));
  assert.equal(captures.events.includes('reserve_image'), true);
  const serialized = JSON.stringify(result);
  for (const forbidden of [
    imageRequest.prompt, 'referenceUrl', 'providerBody', 'vendorAccountId', 'accessToken', 'requestHash', 'pricingSnapshot',
  ]) {
    assert.equal(serialized.includes(forbidden), false, `safe output leaked ${forbidden}`);
  }
});

test('missing ownership, current restriction, and post-lock expiry fail before spending or provider', async () => {
  {
    const { dependencies, captures } = baseDependencies(videoRequest, {
      lockOwnedQuote: async () => null,
    });
    await expectAgentError(
      confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
      'QUOTE_EXPIRED',
    );
    assert.equal(captures.providerCalls, 0);
  }
  {
    const { dependencies, captures } = baseDependencies(videoRequest, {
      getAccountRestriction: async () => ({
        userId: USER_ID, reason: 'risk', message: 'private', restrictedAt: NOW.toISOString(),
      }),
    });
    await expectAgentError(
      confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
      'ACCOUNT_RESTRICTED',
    );
    assert.equal(captures.events.includes('catalog'), false);
  }
  {
    const expired = quoteFor(videoRequest, { expiresAt: new Date('2026-07-16T12:00:01.000Z') });
    const { dependencies, captures } = baseDependencies(videoRequest, {
      lockOwnedQuote: async () => ({ quote: expired, databaseNow: new Date('2026-07-16T12:00:02.000Z') }),
    });
    await expectAgentError(
      confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
      'QUOTE_EXPIRED',
    );
    assert.equal(captures.expiredMarks, 1);
    assert.equal(captures.providerCalls, 0);
  }
});

test('confirmation preserves resolver error details but neutralizes extend asset wording', async () => {
  const candidateEntry = listFalEngines().find((entry) => entry.id === 'seedance-2-5');
  assert.ok(candidateEntry);
  const candidate: AgentPublicGenerationEngine = {
    engine: candidateEntry.engine,
    surface: 'video',
    publicModes: ['t2v', 'i2v', 'ref2v', 'v2v', 'extend'],
    modeCaps: Object.fromEntries(candidateEntry.modes.map((mode) => [mode.mode, mode.ui])),
  };
  const request: CanonicalGenerationRequest = {
    schemaVersion: 1,
    surface: 'video',
    engineId: 'seedance-2-5',
    mode: 'extend',
    prompt: 'Extend this private clip.',
    settings: { durationSec: 4, resolution: '480p', aspectRatio: '16:9', audio: true },
    references: [{ kind: 'asset', assetId: 'private-source', role: 'source' }],
    outputCount: 1,
  };
  const cases = [
    ['REFERENCE_NOT_FOUND', 'Reference image not found.', 'Reference media not found.'],
    ['REFERENCE_INVALID', 'Reference image is not usable.', 'Reference media is not usable.'],
  ] as const;

  for (const [code, privateMessage, publicMessage] of cases) {
    const nextAction = { type: 'select_reference_media', mode: 'extend' };
    const { dependencies, captures } = baseDependencies(request, {
      listPublicEngines: async () => [candidate],
      resolveGenerationReferences: async () => {
        throw new AgentApiError(code, privateMessage, true, nextAction);
      },
    });
    await assert.rejects(
      confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
      (error: unknown) => {
        assert.ok(error instanceof AgentApiError);
        assert.equal(error.code, code);
        assert.equal(error.message, publicMessage);
        assert.equal(error.retryable, true);
        assert.deepEqual(error.nextAction, nextAction);
        assert.doesNotMatch(error.message, /image/iu);
        return true;
      },
    );
    assert.equal(captures.events.includes('pricing'), false);
    assert.equal(captures.providerCalls, 0);
  }
});

test('Seedance accepts one frame URL in distinct first and last roles through reservation and submission', async () => {
  const candidateEntry = listFalEngines().find((entry) => entry.id === 'seedance-2-5');
  assert.ok(candidateEntry);
  const candidate: AgentPublicGenerationEngine = {
    engine: candidateEntry.engine,
    surface: 'video',
    publicModes: ['t2v', 'i2v', 'ref2v', 'v2v', 'extend'],
    modeCaps: Object.fromEntries(candidateEntry.modes.map((mode) => [mode.mode, mode.ui])),
  };
  const duplicateUrl = 'https://cdn.maxvideoai.com/mcp/duplicate-frame.png';
  const request: CanonicalGenerationRequest = {
    schemaVersion: 1,
    surface: 'video',
    engineId: 'seedance-2-5',
    mode: 'i2v',
    prompt: 'Animate one intentionally repeated frame.',
    settings: { durationSec: 4, resolution: '480p', audio: true },
    references: [
      { kind: 'asset', assetId: 'duplicate-frame', role: 'first_frame' },
      { kind: 'asset', assetId: 'duplicate-frame', role: 'last_frame' },
    ],
    outputCount: 1,
  };
  const catalogRevision = computeGenerationCatalogRevision([candidate]);
  const baseStored = quoteFor(request, { catalogRevision });
  const preparedReferences = ['first_frame', 'last_frame'].map(role => ({ assetId: 'duplicate-frame',
    role: role as 'first_frame' | 'last_frame', storageUrl: duplicateUrl, mediaKind: 'image' as const,
    width: 1024, height: 1024, durationSec: null, mimeType: 'image/png' }));
  const stored = {
    ...baseStored,
    pricingSnapshot: buildGenerationPricingSnapshot({ priceCents: baseStored.priceCents, currency: 'USD',
      membershipTier: 'member', pricingSnapshot: canonicalPricing(baseStored.priceCents) },
    request, catalogRevision, membership, preparedReferences),
  };
  const { dependencies, captures } = baseDependencies(request, {
    lockOwnedQuote: async () => ({ quote: stored, databaseNow: NOW }),
    listPublicEngines: async () => [candidate],
    resolveGenerationReferences: async () => preparedReferences,
  });

  const result = await confirmGeneration(
    { quoteId: QUOTE_ID, confirmed: true },
    principal,
    dependencies,
  );
  assert.deepEqual(result, expectedRecovery(request));
  assert.equal(captures.events.includes('pricing'), true);
  assert.equal(captures.events.includes('spending'), true);
  assert.equal(captures.events.includes('reserve_video'), true);
  assert.equal(captures.providerCalls, 1);
});

test('Seedance ref2v audio-only input fails before pricing, wallet reservation, or provider submission', async () => {
  const candidateEntry = listFalEngines().find((entry) => entry.id === 'seedance-2-5');
  assert.ok(candidateEntry);
  const candidate: AgentPublicGenerationEngine = {
    engine: candidateEntry.engine,
    surface: 'video',
    publicModes: ['t2v', 'i2v', 'ref2v', 'v2v', 'extend'],
    modeCaps: Object.fromEntries(candidateEntry.modes.map((mode) => [mode.mode, mode.ui])),
  };
  const request: CanonicalGenerationRequest = {
    schemaVersion: 1,
    surface: 'video',
    engineId: 'seedance-2-5',
    mode: 'ref2v',
    prompt: 'Use a voice reference without inventing visual input.',
    settings: { durationSec: 4, resolution: '480p', aspectRatio: '16:9', audio: true },
    references: [{
      kind: 'https',
      url: 'https://cdn.maxvideoai.com/mcp/voice-only.wav',
      role: 'reference',
      mediaKind: 'audio',
    }],
    outputCount: 1,
  };
  const catalogRevision = computeGenerationCatalogRevision([candidate]);
  const stored = quoteFor(request, { catalogRevision });
  const { dependencies, captures } = baseDependencies(request, {
    lockOwnedQuote: async () => ({ quote: stored, databaseNow: NOW }),
    listPublicEngines: async () => [candidate],
  });

  await expectAgentError(
    confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
    'QUOTE_EXPIRED',
  );
  assert.equal(captures.events.includes('pricing'), false);
  assert.equal(captures.events.includes('spending'), false);
  assert.equal(captures.events.includes('reserve_video'), false);
  assert.equal(captures.providerCalls, 0);
});

test('confirmation rechecks request-aware provider readiness before wallet reservation', async () => {
  const { dependencies, captures } = baseDependencies(videoRequest, {
    resolveRequestExecutability: () => ({
      executable: false,
      reason: 'provider_credentials_missing',
    }),
  } as Partial<ConfirmGenerationDependencies>);

  await expectAgentError(
    confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
    'ENGINE_UNAVAILABLE',
  );
  assert.equal(captures.events.includes('membership'), false);
  assert.equal(captures.events.includes('spending'), false);
  assert.equal(captures.events.includes('reserve_video'), false);
  assert.equal(captures.providerCalls, 0);
});

test('claimed, accepted, and failed repeats return their linked job without revalidation, charge, or submission', async () => {
  for (const state of ['claimed', 'accepted', 'failed'] as const) {
    const repeatQuote = quoteFor(videoRequest, {
      state,
      jobId: QUOTE_ID,
      claimedAt: NOW,
      updatedAt: NOW,
    });
    const { dependencies, captures } = baseDependencies(videoRequest, {
      lockOwnedQuote: async () => ({ quote: repeatQuote, databaseNow: NOW }),
      readGenerationStatus: async () => safeStatus(videoRequest, state === 'failed' ? 'failed' : 'accepted'),
    });
    const result = await confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies);
    assert.equal(result.jobId, QUOTE_ID);
    assert.equal(captures.events.includes('restriction'), false, state);
    assert.equal(captures.events.includes('spending'), false, state);
    assert.equal(captures.events.includes('claim_quote'), false, state);
    assert.equal(captures.providerCalls, 0, state);
  }
});

test('rolling spend within the same membership price does not invalidate another prepared quote', async () => {
  const { dependencies, captures } = baseDependencies(videoRequest, {
    resolveMembershipPricing: async () => ({
      ...membership,
      spent30Cents: 31,
    }),
  });

  const result = await confirmGeneration(
    { quoteId: QUOTE_ID, confirmed: true },
    principal,
    dependencies,
  );

  assert.equal(result.jobId, QUOTE_ID);
  assert.equal(captures.events.includes('reserve_video'), true);
  assert.equal(captures.providerCalls, 1);
});

test('stale request/catalog/membership/price/currency/snapshot fail closed before wallet reservation', async () => {
  const cases: Array<[string, Partial<ConfirmGenerationDependencies>]> = [
    ['request hash', {
      lockOwnedQuote: async () => ({
        quote: quoteFor(videoRequest, { requestHash: 'f'.repeat(64) }), databaseNow: NOW,
      }),
    }],
    ['catalog', {
      lockOwnedQuote: async () => ({
        quote: quoteFor(videoRequest, { catalogRevision: 'mcp-catalog-v2:stale' }), databaseNow: NOW,
      }),
    }],
    ['historical discounted membership', {
      lockOwnedQuote: async () => {
        const stored = quoteFor(videoRequest);
        stored.priceCents = 119;
        stored.pricingSnapshot = {
          ...stored.pricingSnapshot,
          membership: { ...membership, tier: 'plus', spent30Cents: 5000, thresholdCents: 5000, discountPercent: 0.05 },
          canonicalPricing: { ...canonicalPricing(119), membershipTier: 'plus', discount: { tier: 'plus', percentApplied: 0.05, amountCents: 6 } },
        };
        return { quote: stored, databaseNow: NOW };
      },
    }],
    ['price', {
      priceGeneration: async () => ({
        priceCents: 126, currency: 'USD', membershipTier: 'member', pricingSnapshot: canonicalPricing(126),
      }),
    }],
    ['currency', {
      priceGeneration: async () => ({
        priceCents: 125, currency: 'EUR', membershipTier: 'member', pricingSnapshot: canonicalPricing(125, 'EUR'),
      }),
    }],
    ['snapshot', {
      lockOwnedQuote: async () => {
        const stored = quoteFor(videoRequest);
        stored.pricingSnapshot = {
          ...stored.pricingSnapshot,
          canonicalPricing: { ...canonicalPricing(125), provenance: { source: 'stale-owner' } },
        };
        return { quote: stored, databaseNow: NOW };
      },
    }],
  ];
  for (const [label, overrides] of cases) {
    const { dependencies, captures } = baseDependencies(videoRequest, overrides);
    await expectAgentError(
      confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
      'QUOTE_EXPIRED',
    );
    assert.equal(captures.events.includes('reserve_video'), false, label);
    assert.equal(captures.providerCalls, 0, label);
  }
});

test('spending denial and insufficient balance roll back without claim or provider', async () => {
  {
    const { dependencies, captures } = baseDependencies(videoRequest, {
      checkSpendingLimits: async () => ({
        allowed: false,
        code: 'SPENDING_LIMIT_EXCEEDED',
        reason: 'daily',
        message: 'private policy message',
        approvalUrl: '/account/connections?focus=mcp-spending',
        acceptedTodayCents: 100,
        projectedTodayCents: 225,
        limits: { perGenerationCents: null, dailyCents: 200, webApprovalAboveCents: null },
      }),
    });
    await expectAgentError(
      confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
      'SPENDING_LIMIT_EXCEEDED',
    );
    assert.equal(captures.events.includes('claim_quote'), false);
  }
  {
    const { dependencies, captures } = baseDependencies(videoRequest, {
      reserveInitialJob: async () => {
        throw new AgentApiError('INSUFFICIENT_FUNDS', 'Add funds before confirming.');
      },
    });
    await expectAgentError(
      confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
      'INSUFFICIENT_FUNDS',
    );
    assert.equal(captures.events.includes('claim_quote'), false);
    assert.equal(captures.providerCalls, 0);
  }
});

test('account paid-generation kill switch stops confirmation before wallet, job, claim, or provider work', async () => {
  const { dependencies, captures } = baseDependencies(videoRequest, {
    checkSpendingLimits: async () => ({
      allowed: false,
      code: 'SPENDING_LIMIT_EXCEEDED',
      reason: 'paid_generation_disabled',
      message: 'Paid generation is disabled in MaxVideoAI.',
      approvalUrl: '/account/connections?focus=mcp-spending',
      acceptedTodayCents: 0,
      projectedTodayCents: 125,
      limits: {
        perGenerationCents: null,
        dailyCents: null,
        webApprovalAboveCents: null,
      },
    }),
  });

  await expectAgentError(
    confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies),
    'SPENDING_LIMIT_EXCEEDED',
  );
  assert.equal(captures.events.includes('reserve_video'), false);
  assert.equal(captures.events.includes('claim_quote'), false);
  assert.equal(captures.providerCalls, 0);
  assert.equal(captures.acceptedMarks, 0);
  assert.equal(captures.failedMarks, 0);
});

test('known rejection is refunded then failed, while ambiguous timeout remains charged and claimed', async () => {
  {
    const { dependencies, captures } = baseDependencies(videoRequest, {
      submitPaidGeneration: async () => ({ kind: 'rejected', refunded: true }),
      readGenerationStatus: async () => safeStatus(videoRequest, 'failed'),
    });
    const result = await confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies);
    assert.equal(result.status, 'failed');
    assert.equal(captures.failedMarks, 1);
    assert.equal(captures.acceptedMarks, 0);
  }
  {
    const { dependencies, captures } = baseDependencies(videoRequest, {
      submitPaidGeneration: async () => ({ kind: 'ambiguous', retryable: true }),
    });
    const result = await confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies);
    assert.equal(result.status, 'accepted');
    assert.equal(captures.failedMarks, 0);
    assert.equal(captures.acceptedMarks, 0);
  }
});

test('P7 paid continuation receives quoteId idempotency and immutable quoted billing without repricing', async () => {
  const videoQuote = quoteFor(videoRequest);
  const imageQuote = quoteFor(imageRequest);
  const execution = (
    request: CanonicalGenerationRequest,
    quote: McpGenerationQuote,
  ): PaidGenerationExecution => ({
    surface: request.surface,
    quoteId: quote.quoteId,
    userId: quote.userId,
    request,
    engine: capability(request).engine,
    canonicalPricing: quote.pricingSnapshot.canonicalPricing as Record<string, unknown>,
    trustedInitialState: request.surface === 'video'
      ? { kind: 'created', jobId: quote.quoteId, walletChargeReserved: true }
      : { kind: 'created', jobId: quote.quoteId, recoveredCharge: true },
  });

  let videoCalls = 0;
  const providerEnv = Object.freeze({
    GOOGLE_VERTEX_VEO_ENABLED: 'true',
    GOOGLE_VERTEX_VEO_PUBLIC_ROUTING_ENABLED: 'true',
    GOOGLE_VERTEX_VEO_ADMIN_ONLY: 'false',
  });
  const videoOutcome = await submitReservedPaidGeneration(execution(videoRequest, videoQuote), {
    executeVideo: async (options) => {
      videoCalls += 1;
      assert.equal(options.body.jobId, QUOTE_ID);
      assert.deepEqual(options.body.payment, { mode: 'wallet' });
      assert.equal(options.walletReservation, 'already_reserved');
      assert.equal(options.preReservedInitialState.jobId, QUOTE_ID);
      assert.equal(options.trustedQuotedBilling.pricing, videoQuote.pricingSnapshot.canonicalPricing);
      assert.equal(options.providerEnv, providerEnv);
      return { body: { ok: true, jobId: QUOTE_ID, status: 'pending' } };
    },
    executeImage: async () => assert.fail('video must not enter image execution'),
  }, { providerEnv });
  assert.deepEqual(videoOutcome, { kind: 'accepted' });
  assert.equal(videoCalls, 1);

  let imageCalls = 0;
  const imageOutcome = await submitReservedPaidGeneration(execution(imageRequest, imageQuote), {
    executeVideo: async () => assert.fail('image must not enter video execution'),
    executeImage: async (options) => {
      imageCalls += 1;
      assert.equal(options.body.jobId, QUOTE_ID);
      assert.equal(options.walletReservation, 'already_reserved');
      assert.equal(options.preReservedInitialState.jobId, QUOTE_ID);
      assert.equal(options.trustedQuotedBilling.pricing, imageQuote.pricingSnapshot.canonicalPricing);
      return { ok: true, mode: 't2i', jobId: QUOTE_ID, images: [{ url: 'https://cdn.maxvideoai.com/image.png' }] };
    },
  });
  assert.deepEqual(imageOutcome, { kind: 'completed' });
  assert.equal(imageCalls, 1);
});

test('paid continuation classifies refunded rejection and unrefunded timeout without unsafe refund', async () => {
  const quote = quoteFor(videoRequest);
  const execution: PaidGenerationExecution = {
    surface: 'video', quoteId: quote.quoteId, userId: quote.userId, request: videoRequest,
    engine: capability(videoRequest).engine,
    canonicalPricing: quote.pricingSnapshot.canonicalPricing as Record<string, unknown>,
    trustedInitialState: { kind: 'created', jobId: quote.quoteId, walletChargeReserved: true },
  };
  const rejected = await submitReservedPaidGeneration(execution, {
    executeVideo: async () => ({
      status: 422,
      body: { ok: false, paymentStatus: 'refunded_wallet' },
    }),
    executeImage: async () => assert.fail('unexpected image'),
  });
  assert.deepEqual(rejected, { kind: 'rejected', refunded: true });
  const ambiguous = await submitReservedPaidGeneration(execution, {
    executeVideo: async () => ({ status: 504, body: { ok: false, error: 'timeout' } }),
    executeImage: async () => assert.fail('unexpected image'),
  });
  assert.deepEqual(ambiguous, { kind: 'ambiguous', retryable: true });

  let refundChecks = 0;
  const verifiedKnownRejection = await submitReservedPaidGeneration(execution, {
    executeVideo: async () => ({ status: 422, body: { ok: false, error: 'invalid input' } }),
    executeImage: async () => assert.fail('unexpected image'),
    ensureKnownRejectionRefund: async (received) => {
      refundChecks += 1;
      assert.equal(received.quoteId, QUOTE_ID);
      return true;
    },
  });
  assert.deepEqual(verifiedKnownRejection, { kind: 'rejected', refunded: true });
  assert.equal(refundChecks, 1);
});

test('incomplete Draft media before provider submission is a refundable rejection, never an ambiguous render', async () => {
  const { captureSeedanceWorkflowMediaFacts } = await import('../frontend/server/seedance-workflow-facts');
  const quote = quoteFor(videoRequest);
  const execution: PaidGenerationExecution = {
    surface: 'video', quoteId: quote.quoteId, userId: quote.userId, request: videoRequest,
    engine: capability(videoRequest).engine,
    canonicalPricing: quote.pricingSnapshot.canonicalPricing as Record<string, unknown>,
    trustedInitialState: { kind: 'created', jobId: quote.quoteId, walletChargeReserved: true },
  };
  let failure: unknown;
  const outcome = await submitReservedPaidGeneration(execution, {
    executeVideo: async () => {
      captureSeedanceWorkflowMediaFacts({schemaVersion:1,mode:'ref2v',durationSec:25,
        aspectRatio:'16:9',hasVideoInput:false,attachments:[],trustedMediaReferences:[]});
      assert.fail('incomplete facts must stop before any provider submission');
    },
    executeImage: async () => assert.fail('unexpected image'),
    ensureKnownRejectionRefund: async (_execution, receivedFailure) => {
      failure=receivedFailure;
      return true;
    },
  });
  assert.deepEqual(outcome,{kind:'rejected',refunded:true});
  assert.deepEqual(failure,{code:'SEEDANCE_DRAFT_MEDIA_INCOMPLETE',status:422,
    message:'The Draft reference media could not be prepared. No generation was submitted.'});
});

test('paid continuation rejects a success-shaped failed video response after its wallet refund', async () => {
  const quote = quoteFor(videoRequest);
  const execution: PaidGenerationExecution = {
    surface: 'video', quoteId: quote.quoteId, userId: quote.userId, request: videoRequest,
    engine: capability(videoRequest).engine,
    canonicalPricing: quote.pricingSnapshot.canonicalPricing as Record<string, unknown>,
    trustedInitialState: { kind: 'created', jobId: quote.quoteId, walletChargeReserved: true },
  };

  const outcome = await submitReservedPaidGeneration(execution, {
    executeVideo: async () => ({
      body: {
        ok: true,
        jobId: QUOTE_ID,
        status: 'failed',
        paymentStatus: 'refunded_wallet',
        videoUrl: null,
      },
    }),
    executeImage: async () => assert.fail('unexpected image'),
  });

  assert.deepEqual(outcome, { kind: 'rejected', refunded: true });
});

test('paid image continuation rejects success-shaped refunded responses and stays ambiguous when refund settlement is unconfirmed', async () => {
  const quote = quoteFor(imageRequest);
  const execution: PaidGenerationExecution = {
    surface: 'image', quoteId: quote.quoteId, userId: quote.userId, request: imageRequest,
    engine: capability(imageRequest).engine,
    canonicalPricing: quote.pricingSnapshot.canonicalPricing as Record<string, unknown>,
    trustedInitialState: { kind: 'created', jobId: quote.quoteId, recoveredCharge: true },
  };

  const rejected = await submitReservedPaidGeneration(execution, {
    executeVideo: async () => assert.fail('unexpected video'),
    executeImage: async () => ({ ok: true, paymentStatus: 'refunded_wallet' }),
  });
  assert.deepEqual(rejected, { kind: 'rejected', refunded: true });

  const ambiguous = await submitReservedPaidGeneration(execution, {
    executeVideo: async () => assert.fail('unexpected video'),
    executeImage: async () => ({ ok: true, paymentStatus: 'refunded_wallet' }),
    ensureKnownRejectionRefund: async () => false,
  });
  assert.deepEqual(ambiguous, { kind: 'ambiguous', retryable: true });
});

test('invalid image already-reserved runtime state fails before database or provider work', async () => {
  const { executeImageGeneration } = await import('../frontend/src/server/images/execute-image-generation');
  const previousDatabaseUrl = process.env.DATABASE_URL;
  delete process.env.DATABASE_URL;
  try {
    await assert.rejects(
      executeImageGeneration({
        userId: USER_ID,
        body: { engineId: imageRequest.engineId, mode: 't2i', prompt: imageRequest.prompt, jobId: QUOTE_ID },
        walletReservation: 'already_reserved',
        preReservedInitialState: { kind: 'created', jobId: QUOTE_ID, recoveredCharge: false },
        trustedQuotedBilling: { pricing: canonicalPricing(45), membershipTier: 'member' },
      } as never),
      (error: unknown) => {
        assert.ok(error && typeof error === 'object' && 'code' in error);
        assert.equal((error as { code: unknown }).code, 'job_charge_conflict');
        return true;
      },
    );
  } finally {
    if (previousDatabaseUrl === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previousDatabaseUrl;
  }
});

test('default registry remains discovery and comparison tools and the explicit paid gate exposes the full paid recovery set safely', async () => {
  const services = {
    getAccountStatus: async () => ({
      connected: true, userId: USER_ID, emailVerified: true, accountUrl: 'https://maxvideoai.com/account',
      wallet: { availableBalanceCents: 0, currency: 'USD', topupUrl: 'https://maxvideoai.com/pricing' },
    }),
    listModels: async () => [],
    recommendModels: async () => ({ recommendations: [], guidance: [] }),
    prepareGeneration: async () => { throw new Error('not called'); },
    confirmGeneration: async () => safeStatus(videoRequest),
    getGenerationStatus: async () => ({
      ...safeStatus(videoRequest),
      retry: { tool: 'get_generation_status', arguments: { jobId: QUOTE_ID }, afterSeconds: 5 },
    }),
    listRecentGenerations: async () => ({ items: [], nextCursor: null }),
    createTopupLink: async () => ({ topupRequired: false, nextAction: {
      tool: 'confirm_generation', arguments: { quoteId: QUOTE_ID, confirmed: true },
    } }),
  } as unknown as MaxVideoAiMcpServices;
  const defaultServer = createMaxVideoAiMcpServer(principal, services, {
    paidGeneration: false,
    referenceUploads: false,
  });
  const enabledServer = createMaxVideoAiMcpServer(principal, services, {
    paidGeneration: true,
    referenceUploads: false,
    audioGeneration: false,
  });
  const defaultClient = new Client({ name: 'default-confirm-test', version: '1.0.0' });
  const enabledClient = new Client({ name: 'enabled-confirm-test', version: '1.0.0' });
  const [defaultClientTransport, defaultServerTransport] = InMemoryTransport.createLinkedPair();
  const [enabledClientTransport, enabledServerTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([
    defaultServer.connect(defaultServerTransport),
    defaultClient.connect(defaultClientTransport),
    enabledServer.connect(enabledServerTransport),
    enabledClient.connect(enabledClientTransport),
  ]);
  test.after(async () => Promise.allSettled([
    defaultClient.close(), defaultServer.close(), enabledClient.close(), enabledServer.close(),
  ]));

  assert.deepEqual((await defaultClient.listTools()).tools.map((tool) => tool.name), [
    'get_account_status', 'list_models', 'get_model_details', 'recommend_models',
    'calculate_project_budget', 'compare_generation_prices',
  ]);
  const tools = (await enabledClient.listTools()).tools;
  assert.deepEqual(tools.map((tool) => tool.name), [
    'get_account_status', 'list_models', 'get_model_details', 'recommend_models',
    'calculate_project_budget', 'compare_generation_prices', 'prepare_generation', 'confirm_generation',
    'get_generation_status', 'list_recent_generations', 'get_generation_download', 'present_generation', 'create_topup_link',
  ]);
  const confirm = tools.find((tool) => tool.name === 'confirm_generation');
  assert.deepEqual(confirm?.annotations, {
    readOnlyHint: false,
    destructiveHint: true,
    idempotentHint: true,
    openWorldHint: true,
  });
  assert.match(confirm?.description ?? '', /funding locked into the quote/i);
  assert.match(confirm?.description ?? '', /wallet quotes may spend/i);
  assert.match(confirm?.description ?? '', /included trial does not/i);
  assert.doesNotMatch(confirm?.description ?? '', /this spends wallet funds/i);
  assert.match(confirm?.description ?? '', /external generation provider/i);
  assert.match(confirm?.description ?? '', /duplicate delivery.*identical confirmed request.*existing job/i);
  assert.match(confirm?.description ?? '', /never.*retry.*failed generation/i);
  assert.match(confirm?.description ?? '', /new paid attempt.*fresh exact quote.*new explicit user approval/i);
  assert.deepEqual(Object.keys(confirm?.inputSchema.properties ?? {}).sort(), ['confirmed', 'quoteId']);
});

test('paid image continuation rejects success-shaped refunded responses and stays ambiguous when refund settlement is unconfirmed', async () => {
  const quote = quoteFor(imageRequest);
  const execution: PaidGenerationExecution = {
    surface: 'image', quoteId: quote.quoteId, userId: quote.userId, request: imageRequest,
    engine: capability(imageRequest).engine,
    canonicalPricing: quote.pricingSnapshot.canonicalPricing as Record<string, unknown>,
    trustedInitialState: { kind: 'created', jobId: quote.quoteId, recoveredCharge: true },
  };

  const rejected = await submitReservedPaidGeneration(execution, {
    executeVideo: async () => assert.fail('unexpected video'),
    executeImage: async () => ({ ok: true, paymentStatus: 'refunded_wallet' }),
  });
  assert.deepEqual(rejected, { kind: 'rejected', refunded: true });

  const ambiguous = await submitReservedPaidGeneration(execution, {
    executeVideo: async () => assert.fail('unexpected video'),
    executeImage: async () => ({ ok: true, paymentStatus: 'refunded_wallet' }),
    ensureKnownRejectionRefund: async () => false,
  });
  assert.deepEqual(ambiguous, { kind: 'ambiguous', retryable: true });
});

test('known MCP rejection forwards its diagnostic to refund persistence', async () => {
  const quote = quoteFor(videoRequest);
  const execution: PaidGenerationExecution = {
    surface: 'video', quoteId: quote.quoteId, userId: quote.userId, request: videoRequest,
    engine: capability(videoRequest).engine,
    canonicalPricing: quote.pricingSnapshot.canonicalPricing as Record<string, unknown>,
    trustedInitialState: { kind: 'created', jobId: quote.quoteId, walletChargeReserved: true },
  };
  let diagnostic: unknown;
  await submitReservedPaidGeneration(execution, {
    executeVideo: async () => ({ status: 422, body: {
      ok: false, error: 'ENGINE_CONSTRAINT', message: 'This engine does not support the selected aspect ratio.',
    } }),
    executeImage: async () => assert.fail('unexpected image execution'),
    ensureKnownRejectionRefund: async (_execution, failure) => {
      diagnostic = failure;
      return true;
    },
  });
  assert.deepEqual(diagnostic, {
    code: 'ENGINE_CONSTRAINT', status: 422,
    message: 'This engine does not support the selected aspect ratio.',
  });
});

for (const extension of ['mpeg', 'mp3']) {
  test(`Wan generated audio .${extension} is checked before confirmation reserves a charge`, async () => {
    const entry = listFalEngines().find(engine => engine.id === 'wan-3');
    assert.ok(entry);
    const candidate: AgentPublicGenerationEngine = {
      engine: entry.engine, surface: 'video', publicModes: ['ref2v'],
      modeCaps: { ref2v: entry.modes.find(mode => mode.mode === 'ref2v')!.ui },
    };
    const request: CanonicalGenerationRequest = {
      schemaVersion: 1, surface: 'video', engineId: 'wan-3', mode: 'ref2v',
      prompt: 'Use the supplied voice.', outputCount: 1,
      settings: { durationSec: 11, resolution: '480p', aspectRatio: '16:9' },
      references: [{ kind: 'asset', role: 'reference', assetId: 'generated-audio' }],
    };
    const catalogRevision = computeGenerationCatalogRevision([candidate]);
    const base = quoteFor(request, { catalogRevision });
    const preparedReferences = [{
      assetId: 'generated-audio', role: 'reference' as const, mediaKind: 'audio' as const,
      storageUrl: `https://media.example.test/media-assets/voice.${extension}`,
      mimeType: 'audio/mpeg', sizeBytes: 165973, durationSec: 10.371, width: null, height: null,
    }];
    const stored = { ...base, pricingSnapshot: buildGenerationPricingSnapshot({ priceCents: base.priceCents,
      currency: 'USD', membershipTier: 'member', pricingSnapshot: canonicalPricing(base.priceCents) },
    request, catalogRevision, membership, preparedReferences) };
    const { dependencies, captures } = baseDependencies(request, {
      lockOwnedQuote: async () => ({ quote: stored, databaseNow: NOW }),
      listPublicEngines: async () => [candidate],
      resolveGenerationReferences: async () => preparedReferences,
    });
    const confirmation = confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies);
    if (extension === 'mpeg') {
      await expectAgentError(confirmation, 'QUOTE_EXPIRED');
      for (const event of ['membership', 'pricing', 'spending', 'reserve_video', 'claim_quote']) {
        assert.equal(captures.events.includes(event), false, event);
      }
      assert.equal(captures.providerCalls, 0);
    } else {
      assert.deepEqual(await confirmation, expectedRecovery(request));
      assert.equal(captures.events.includes('reserve_video'), true);
      assert.equal(captures.providerCalls, 1);
    }
  });
}

for (const engineId of ['sora-2', 'sora-2-pro', 'pika-text-to-video']) {
  test(`prepared ${engineId} quote cannot charge or submit after sunset`, async () => {
    const request = { ...videoRequest, engineId };
    const { dependencies, captures } = baseDependencies(request, {
      listPublicEngines: async () => listPublicAgentGenerationEngines({
        listEngines: async () => listFalEngines().map(entry => entry.engine),
        surfaceByEngineId: () => 'video',
      }),
    });
    await expectAgentError(confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies), 'QUOTE_EXPIRED');
    assert.equal(captures.events.includes('pricing'), false);
    assert.equal(captures.events.some(event => event.startsWith('reserve_')), false);
    assert.equal(captures.providerCalls, 0);
  });
}

// The source and tariff remain unchanged: only a subject asset is substituted.
// Confirmation must re-resolve and compare that subject before reserving funds.
test('Kling Element substitution invalidates a prepared quote before reservation', async () => {
  const { normalizeGenerationRequest } = await import('../frontend/src/server/agent-api/generation-normalization');
  const { generationOperationQuoteBinding } = await import('../frontend/src/server/agent-api/generation-operation-facts');
  const request = normalizeGenerationRequest({surface:'video',engineId:'kling-o3-standard',mode:'v2v',operation:'kling-edit',prompt:'Relight subject',settings:{resolution:'720p'},
    references:[{kind:'asset',assetId:'clip',role:'source'},{kind:'asset',assetId:'front',role:'reference'},{kind:'asset',assetId:'side',role:'reference'}],elements:[{kind:'images',frontalSlot:0,referenceSlots:[1]}]});
  const engine = listFalEngines().find(entry => entry.engine.id === request.engineId)!.engine;
  const candidate: AgentPublicGenerationEngine = {engine,surface:'video',publicModes:['v2v'],modeCaps:engine.modeCaps!};
  const media = request.references.map(ref => ({assetId:ref.kind==='asset'?ref.assetId:'',role:ref.role,slot:ref.slot,
    mediaKind:ref.role==='source'?'video' as const:'image' as const,storageUrl:`https://example.com/${ref.kind==='asset'?ref.assetId:''}`,
    width:1280,height:720,durationSec:5,mimeType:ref.role==='source'?'video/mp4':'image/png',sizeBytes:1000,originalName:ref.role==='source'?'clip.mp4':'subject.png'}));
  const catalogRevision=computeGenerationCatalogRevision([candidate]);
  const stored=quoteFor(request,{catalogRevision});
  stored.pricingSnapshot={...stored.pricingSnapshot,catalogRevision,...generationOperationQuoteBinding(request,media)};
  const {dependencies,captures}=baseDependencies(request,{
    listPublicEngines:async()=>[candidate],lockOwnedQuote:async()=>({quote:stored,databaseNow:NOW}),
    resolveGenerationReferences:async()=>media.map(ref=>ref.assetId==='front'?{...ref,storageUrl:'https://example.com/substituted.png'}:ref),
    resolveRequestExecutability:()=>({executable:true,reason:'available'}),
  });
  await expectAgentError(confirmGeneration({quoteId:QUOTE_ID,confirmed:true},principal,dependencies),'QUOTE_EXPIRED');
  assert.equal(captures.events.includes('pricing'),true,'reaches refreshed quote comparison');
  assert.equal(captures.events.includes('reserve_video'),false);
  assert.equal(captures.providerCalls,0);
});

test('Luma source deletion blocks a prepared confirmation before reservation but never blocks accepted recovery', async () => {
  const request:CanonicalGenerationRequest={...videoRequest,engineId:'luma-ray-3-2',mode:'extend',operation:'luma-extend',
    sourceJobId:'job-deleted-source',settings:{durationSec:5,resolution:'720p'},references:[]};
  for(const state of ['prepared','accepted'] as const){
    let sourceReads=0;
    const executor={query:async(sql:string)=>{assert.match(sql,/FROM app_jobs j/);sourceReads++;return [];}} as TransactionQueryExecutor;
    const {dependencies,captures}=baseDependencies(request,{
      withTransaction:async callback=>callback(executor),
      lockOwnedQuote:async()=>({quote:quoteFor(request,{state,jobId:state==='accepted'?QUOTE_ID:null}),databaseNow:NOW}),
      getAccountRestriction:async()=>null,
    });
    if(state==='prepared')await expectAgentError(confirmGeneration({quoteId:QUOTE_ID,confirmed:true},principal,dependencies),'REFERENCE_INVALID');
    else await confirmGeneration({quoteId:QUOTE_ID,confirmed:true},principal,dependencies);
    assert.equal(sourceReads,state==='prepared'?1:0);
    assert.equal(captures.events.includes('reserve_video'),false);assert.equal(captures.providerCalls,0);
  }
});

for (const seconds of [5.558333, 1.1111111111111113e-9]) {
  test(`source-operation confirmation retains exact ${seconds}s canonical price, including zero cents`, async () => {
    const { normalizeGenerationRequest } = await import('../frontend/src/server/agent-api/generation-normalization');
    const { generationOperationQuoteBinding } = await import('../frontend/src/server/agent-api/generation-operation-facts');
    const { operationReservationDuration } = await import('../frontend/src/server/agent-api/operation-reservation-duration');
    const { prepareVideoOperationTariffs } = await import('../frontend/server/pricing/video-operation-tariffs');
    const { operationTariffState, operationPolicy, operationIdentity } = await import('./helpers/video-operation-tariff-fixture');
    const { computeCanonicalBillingSnapshot } = await import('../frontend/server/pricing/quote-billing');
    const prepared = await prepareVideoOperationTariffs({ ...operationIdentity, state: operationTariffState(), policy: operationPolicy });
    const request = normalizeGenerationRequest({surface:'video',engineId:'flux-3',mode:'v2v',operation:'flux-fast-edit',
      prompt:'Adjust the lighting.',settings:{resolution:'720p'},references:[{kind:'asset',assetId:'owned-source',role:'source'}]});
    const engine = listFalEngines().find(entry => entry.engine.id === request.engineId)!.engine;
    const candidate: AgentPublicGenerationEngine = {engine,surface:'video',publicModes:['v2v'],modeCaps:engine.modeCaps!};
    const media = [{assetId:'owned-source',role:'source' as const,mediaKind:'video' as const,storageUrl:'https://example.com/source.mp4',
      durationSec:seconds,width:1280,height:720,mimeType:'video/mp4',sizeBytes:1000,originalName:'source.mp4'}];
    const { priceCanonicalGenerationWithBilling } = await import('../frontend/src/server/agent-api/generation-pricing');
    const price: ConfirmGenerationDependencies['priceGeneration'] = (canonical,tier,input) => priceCanonicalGenerationWithBilling(canonical,tier,{
      ...input,resolvedEngine:input.candidate.engine},context => computeCanonicalBillingSnapshot(context,{
        pricingPolicy:{loadOverrides:async()=>operationPolicy},loadCustomerTariffState:async()=>({...operationTariffState(),databaseCells:prepared.cells})}));
    const pricing = await price(request,'member',{candidate,executor:{} as TransactionQueryExecutor,resolvedReferences:media});
    if (seconds < 1) assert.equal(pricing.priceCents,0);
    const catalogRevision=computeGenerationCatalogRevision([candidate]);
    const stored=quoteFor(request,{catalogRevision,priceCents:pricing.priceCents,pricingSnapshot:{
      ...buildGenerationPricingSnapshot(pricing,request,catalogRevision,membership,media),...generationOperationQuoteBinding(request,media)}});
    let reservations=0;
    const {dependencies,captures}=baseDependencies(request,{
      listPublicEngines:async()=>[candidate],lockOwnedQuote:async()=>({quote:stored,databaseNow:NOW}),
      resolveGenerationReferences:async()=>media,priceGeneration:price,
      resolveRequestExecutability:()=>({executable:true,reason:'available'}),
      reserveInitialJob:async(input)=>{
        reservations++;
        assert.equal(input.quote.priceCents,pricing.priceCents);
        const canonical=input.pricingSnapshot.canonicalPricing as Record<string,unknown>;
        assert.equal(operationReservationDuration(input.quote.request,input.pricingSnapshot,canonical),Math.max(1,Math.round(seconds)));
        assert.equal((canonical.base as {seconds:number}).seconds,seconds);
        return {jobId:QUOTE_ID,surface:'video',execution:{surface:'video',quoteId:QUOTE_ID}} as never;
      },
      readGenerationStatus:async()=>({...safeStatus(request),priceCents:pricing.priceCents}),
    });
    assert.equal((await confirmGeneration({quoteId:QUOTE_ID,confirmed:true},principal,dependencies)).priceCents,pricing.priceCents);
    assert.equal(reservations,1);assert.equal(captures.providerCalls,1,'stubbed submission only');
    dependencies.resolveGenerationReferences=async()=>media.map(source=>({...source,durationSec:seconds+0.01}));
    await expectAgentError(confirmGeneration({quoteId:QUOTE_ID,confirmed:true},principal,dependencies),'QUOTE_EXPIRED');
    assert.equal(reservations,1,'changed owned source never reaches reservation');
    stored.state='accepted';stored.jobId=QUOTE_ID;
    dependencies.resolveGenerationReferences=async()=>{throw new Error('accepted recovery must not resolve mutable sources');};
    assert.equal((await confirmGeneration({quoteId:QUOTE_ID,confirmed:true},principal,dependencies)).priceCents,pricing.priceCents);
    assert.equal(reservations,1);
  });
}

async function prepareOwnedReferenceQuote(surface: 'video' | 'image', mediaKind: 'image' | 'video' = 'image', actor: GenerationActor = principal) {
  const request: CanonicalGenerationRequest = {
    ...(surface === 'video' ? videoRequest : imageRequest),
    mode: mediaKind === 'video' ? 'ref2v' : surface === 'video' ? 'i2v' : 'i2i',
    references: [{ kind: 'asset', assetId: 'ma_11111111111111111111111111111111', role: mediaKind === 'video' ? 'reference' : 'source' }],
  };
  const original: ResolvedReference = {
    assetId: request.references[0].kind === 'asset' ? request.references[0].assetId : '',
    role: request.references[0].role, mediaKind, storageUrl: `https://assets.example.com/approved.${mediaKind === 'video' ? 'mp4' : 'png'}`,
    width: 1024, height: 1024, durationSec: mediaKind === 'video' ? 4 : null,
    mimeType: mediaKind === 'video' ? 'video/mp4' : 'image/png', sizeBytes: 2048,
  };
  const candidate = capability(request);
  candidate.engine.inputSchema!.required.push({
    id: mediaKind === 'video' ? 'video_urls' : surface === 'video' ? 'image_url' : 'image_urls',
    type: mediaKind, label: 'Owned original', minCount: 1, maxCount: 1, source: 'either',
  });
  const stored = quoteFor(request, { catalogRevision: computeGenerationCatalogRevision([candidate]),
    oauthClientId: actor.clientId, authOrigin: actor.authMethod,
    studioProjectId: actor.authMethod === 'studio-session' ? actor.projectId : null });
  const pricing = { priceCents: stored.priceCents, currency: stored.currency,
    membershipTier: 'member' as const, pricingSnapshot: canonicalPricing(stored.priceCents) };
  const prepared = await prepareGenerationForActor(request, actor, {
    requireReferenceRights: async () => {},
    paidGenerationEnabled: () => true,
    getAccountRestriction: async () => null,
    listPublicEngines: async () => [candidate],
    resolveMembershipPricing: async () => membership,
    resolveGenerationReferences: async () => [original],
    priceGeneration: async () => pricing,
    getWalletSummary: async () => ({ balanceCents: 1000, currency: 'USD', pendingCents: 0, hasCompletedTopUp: true }),
    withTransaction: async callback => callback({ query: async () => [] } as TransactionQueryExecutor),
    checkSpendingLimits: async () => ({ allowed: true, acceptedTodayCents: 0, projectedTodayCents: stored.priceCents,
      limits: { perGenerationCents: null, dailyCents: null, webApprovalAboveCents: null } }),
    insertPreparedQuote: async input => { Object.assign(stored, input); return stored; },
    getTrialEligibility: async () => { throw new Error('owned references cannot use the included trial'); },
    checkTrialRisk: async () => { throw new Error('owned references cannot use the included trial'); },
    recordTrialQuotePreparedAudit: async () => { throw new Error('owned references cannot use the included trial'); },
    trialRiskContext: { clientIp: null, userAgent: null },
    accountUrl: 'https://maxvideoai.com/account/connections', now: () => NOW,
  });
  assert.equal(prepared.price.amountCents, surface === 'video' ? 125 : 45);
  assert.deepEqual(prepared.summary.references, request.references);
  assert.equal(JSON.stringify(prepared).includes(original.storageUrl), false);
  const { dependencies, captures } = baseDependencies(request, {
    lockOwnedQuote: async () => ({ quote: stored, databaseNow: NOW }),
    listPublicEngines: async () => [candidate],
    resolveGenerationReferences: async () => [original],
    claimPreparedQuote: async input => {
      captures.events.push('claim_quote');
      stored.state = 'claimed';
      stored.jobId = input.jobId;
      return stored;
    },
    readGenerationStatus: async () => safeStatus(request, stored.state),
  });
  return { request, original, stored, prepared, dependencies, captures };
}

for (const surface of ['video', 'image'] as const) {
  for (const [label, change] of Object.entries({
    URL: { storageUrl: 'https://assets.example.com/replaced.png' },
    width: { width: 768 }, height: { height: 768 },
    MIME: { mimeType: 'image/jpeg' }, size: { sizeBytes: 4096 },
  })) {
    test(`owned ${surface} quote rejects changed ${label} at equal price before spending or submission`, async () => {
      const { original, prepared, dependencies, captures } = await prepareOwnedReferenceQuote(surface);
      dependencies.resolveGenerationReferences = async () => [{ ...original, ...change }];
      await expectAgentError(confirmGeneration({ quoteId: prepared.quoteId, confirmed: true }, principal, dependencies), 'QUOTE_EXPIRED');
      assert.equal(captures.events.includes('pricing'), true, 'the changed original must reach the equal-price snapshot comparison');
      assert.equal(captures.events.includes('spending'), false);
      assert.equal(captures.events.some(event => event.startsWith('reserve_')), false);
      assert.equal(captures.events.includes('claim_quote'), false);
      assert.equal(captures.providerCalls, 0);
    });
  }

  test(`owned ${surface} quote renews legacy preparation and recovers consumed attempts without repricing`, async () => {
    const { request, stored, prepared, dependencies, captures } = await prepareOwnedReferenceQuote(surface);
    const snapshot = stored.pricingSnapshot;
    const legacySnapshot = { ...snapshot };
    delete legacySnapshot.ownedReferenceFingerprint;
    stored.pricingSnapshot = legacySnapshot;
    await expectAgentError(confirmGeneration({ quoteId: prepared.quoteId, confirmed: true }, principal, dependencies), 'QUOTE_EXPIRED');
    assert.equal(captures.events.includes('spending'), false);
    assert.equal(captures.events.some(event => event.startsWith('reserve_')), false);
    assert.equal(captures.providerCalls, 0);

    stored.pricingSnapshot = snapshot;
    assert.deepEqual(await confirmGeneration({ quoteId: prepared.quoteId, confirmed: true }, principal, dependencies), expectedRecovery(request));
    assert.equal(captures.events.filter(event => event.startsWith('reserve_')).length, 1);
    assert.equal(captures.events.filter(event => event === 'claim_quote').length, 1);
    assert.equal(captures.providerCalls, 1);
    assert.deepEqual(await confirmGeneration({ quoteId: prepared.quoteId, confirmed: true }, principal, dependencies), expectedRecovery(request));

    stored.pricingSnapshot = legacySnapshot;
    dependencies.resolveGenerationReferences = async () => { throw new Error('recovery must not resolve a changed owned asset'); };
    dependencies.priceGeneration = async () => { throw new Error('recovery must not reprice a consumed quote'); };
    for (const state of ['claimed', 'accepted', 'failed'] as const) {
      stored.state = state;
      assert.deepEqual(await confirmGeneration({ quoteId: prepared.quoteId, confirmed: true }, principal, dependencies),
        expectedRecovery(request, state === 'failed' ? 'failed' : 'accepted'));
    }
    assert.equal(captures.events.filter(event => event.startsWith('reserve_')).length, 1);
    assert.equal(captures.providerCalls, 1, 'neither a refund nor recovery authorizes a second attempt');
  });
}

test('a prepared reference quote waits for the account commitment before spending', async () => {
  const { prepared, dependencies, captures } = await prepareOwnedReferenceQuote('image');
  dependencies.requireReferenceRights = async () => { throw new AgentApiError('REFERENCE_RIGHTS_REQUIRED', 'Review the reference rules.'); };
  await expectAgentError(confirmGeneration({ quoteId: prepared.quoteId, confirmed: true }, principal, dependencies), 'REFERENCE_RIGHTS_REQUIRED');
  assert.equal(captures.events.includes('spending'), false);
  assert.equal(captures.events.includes('claim_quote'), false);
  assert.equal(captures.providerCalls, 0);
});

test('owned video quote rejects changed measured duration without a price change', async () => {
  const { original, prepared, dependencies, captures } = await prepareOwnedReferenceQuote('video', 'video');
  dependencies.resolveGenerationReferences = async () => [{ ...original, durationSec: 3 }];
  await expectAgentError(confirmGeneration({ quoteId: prepared.quoteId, confirmed: true }, principal, dependencies), 'QUOTE_EXPIRED');
  assert.equal(captures.events.includes('pricing'), true);
  assert.equal(captures.events.includes('spending'), false);
  assert.equal(captures.events.some(event => event.startsWith('reserve_')), false);
  assert.equal(captures.providerCalls, 0);
});

test('quotes without owned assets retain their existing snapshot and confirmation contract', async () => {
  const httpsReferences = [{ kind: 'https' as const, mediaKind: 'image' as const, role: 'source' as const,
    url: 'https://cdn.maxvideoai.com/direct.png' }];
  for (const request of [videoRequest, imageRequest,
    { ...videoRequest, mode: 'i2v' as const, references: httpsReferences },
    { ...imageRequest, mode: 'i2i' as const, references: httpsReferences }]) {
    const candidate = capability(request);
    if (request.references.length) candidate.engine.inputSchema!.required.push({
      id: request.surface === 'video' ? 'image_url' : 'image_urls', type: 'image',
      label: 'Direct image', minCount: 1, maxCount: 1, source: 'either',
    });
    const catalogRevision = computeGenerationCatalogRevision([candidate]);
    const stored = quoteFor(request, { catalogRevision });
    stored.pricingSnapshot = { ...stored.pricingSnapshot, catalogRevision };
    assert.deepEqual(buildGenerationPricingSnapshot({ priceCents: stored.priceCents, currency: stored.currency,
      membershipTier: 'member', pricingSnapshot: canonicalPricing(stored.priceCents) },
    request, stored.catalogRevision, membership), stored.pricingSnapshot);
    assert.equal(Object.hasOwn(stored.pricingSnapshot, 'ownedReferenceFingerprint'), false);
    const { dependencies, captures } = baseDependencies(request, {
      listPublicEngines: async () => [candidate],
      lockOwnedQuote: async () => ({ quote: stored, databaseNow: NOW }),
      resolveGenerationReferences: async () => { throw new Error('no owned asset should be resolved'); },
    });
    assert.deepEqual(await confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies), expectedRecovery(request));
    assert.equal(captures.providerCalls, 1);
  }
});

for (const authMethod of ['studio-session', 'toolbox-session'] as const) {
  test(`${authMethod} asset quotes renew old preparation while legacy consumed attempts remain recoverable`, async () => {
    const actor: GenerationActor = authMethod === 'studio-session'
      ? { authMethod, userId: USER_ID, clientId: null, projectId: 'owned-project' }
      : { authMethod, userId: USER_ID, clientId: null };
    const { request, stored, prepared, dependencies, captures } = await prepareOwnedReferenceQuote('image', 'image', actor);
    const current = stored.pricingSnapshot;
    const legacy = { ...current };
    delete legacy.ownedReferenceFingerprint;
    stored.pricingSnapshot = legacy;
    await expectAgentError(confirmGenerationForActor({ quoteId: prepared.quoteId, confirmed: true }, actor, dependencies), 'QUOTE_EXPIRED');
    assert.equal(captures.events.some(event => event.startsWith('reserve_')), false);
    assert.equal(captures.providerCalls, 0);
    stored.pricingSnapshot = current;
    assert.deepEqual(await confirmGenerationForActor({ quoteId: prepared.quoteId, confirmed: true }, actor, dependencies), expectedRecovery(request));

    stored.pricingSnapshot = legacy;
    dependencies.resolveGenerationReferences = async () => { throw new Error('session recovery must not re-resolve changed assets'); };
    dependencies.priceGeneration = async () => { throw new Error('session recovery must not reprice'); };
    for (const state of ['claimed', 'accepted', 'failed'] as const) {
      stored.state = state;
      assert.deepEqual(await confirmGenerationForActor({ quoteId: prepared.quoteId, confirmed: true }, actor, dependencies),
        expectedRecovery(request, state === 'failed' ? 'failed' : 'accepted'));
    }
    assert.equal(captures.events.filter(event => event.startsWith('reserve_')).length, 1);
    assert.equal(captures.providerCalls, 1);
  });
}

test('image admission waits outside the confirmation transaction and revalidates the quote before a single charge', async () => {
  let checks = 0;
  const { dependencies, captures } = baseDependencies(imageRequest, {
    requestImageSlot: async (_tx, engineId, userId) => {
      assert.equal(engineId, imageRequest.engineId);
      assert.equal(userId, USER_ID);
      return ++checks === 1 ? { kind: 'image_wait', delayMs: 1 } : null;
    },
  });
  assert.deepEqual(await confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies), expectedRecovery(imageRequest));
  for (const event of ['transaction','lock_quote','restriction','pricing','spending']) {
    assert.equal(captures.events.filter(e => e === event).length, 2);
  }
  for (const event of ['reserve_image','claim_quote','provider']) assert.equal(captures.events.filter(e => e === event).length, 1);
});

test('queue overflow or quote expiry during a wait cannot claim, debit or submit an MCP image', async () => {
  for (const expired of [false, true]) {
    let locks = 0;
    const { dependencies, captures } = baseDependencies(imageRequest, {
      lockOwnedQuote: async () => ({ quote: quoteFor(imageRequest), databaseNow: ++locks === 1 ? NOW : new Date(NOW.getTime() + 86400000) }),
      requestImageSlot: async () => ({ kind:'image_wait', delayMs: expired ? 1 : 90000 }),
    });
    await expectAgentError(confirmGeneration({ quoteId: QUOTE_ID, confirmed: true }, principal, dependencies), expired ? 'QUOTE_EXPIRED' : 'RATE_LIMITED');
    assert.equal(captures.events.includes('reserve_image'), false);
    assert.equal(captures.events.includes('claim_quote'), false);
    assert.equal(captures.providerCalls, 0);
  }
});
