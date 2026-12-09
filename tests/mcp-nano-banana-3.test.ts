import assert from 'node:assert/strict';
import test, { type TestContext } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { ManualTariffCell } from '@maxvideoai/pricing';

import tariffDocument from '../frontend/config/customer-tariffs.json';
import { getFalEngineById } from '../frontend/src/config/falEngines';
import type { TransactionQueryExecutor } from '../frontend/src/lib/db';
import { validateCanonicalGenerationCapabilities } from '../frontend/src/server/agent-api/generation-capability-validation';
import { normalizeGenerationRequest } from '../frontend/src/server/agent-api/generation-normalization';
import { priceCanonicalGenerationInExecutor } from '../frontend/src/server/agent-api/generation-pricing';
import { createAgentModelCatalogDeps, listAgentModels, listPublicAgentGenerationEngines } from '../frontend/src/server/agent-api/model-catalog';
import { getAgentModelDetails } from '../frontend/src/server/agent-api/model-details';
import { submitReservedPaidGeneration, type PaidImageContinuationOptions } from '../frontend/src/server/agent-api/paid-generation-execution';
import { createPrepareGenerationService, type PrepareGenerationInput, type PreparedGeneration } from '../frontend/src/server/agent-api/prepare-generation';
import type { AgentPrincipal } from '../frontend/src/server/agent-api/principal';
import type { ResolvedReference } from '../frontend/src/server/agent-api/reference-types';
import { resolveGenerationReferencesForActor } from '../frontend/src/server/agent-api/resolve-generation-references';
import { resolveAgentGenerationRequestExecutability } from '../frontend/src/server/agent-runtime/model-executability';
import { buildGoogleVertexImagePayload } from '../frontend/src/server/images/google-vertex-image-payload';
import type { McpDistributionProfile } from '../frontend/src/server/mcp/distribution-profile';
import type { MaxVideoAiMcpServices } from '../frontend/src/server/mcp/server';
import { registerGetModelDetailsTool } from '../frontend/src/server/mcp/tools/get-model-details';
import { registerListModelsTool } from '../frontend/src/server/mcp/tools/list-models';
import { registerPrepareGenerationTool } from '../frontend/src/server/mcp/tools/prepare-generation';
import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing';

const engineId = 'nano-banana-3';
const engine = getFalEngineById(engineId)!.engine;
const principal: AgentPrincipal = {
  userId: 'nano3-fixture-owner', clientId: 'test-oauth-client', emailVerified: true, authMethod: 'oauth',
};
const accountUrl = 'https://maxvideoai.com/account/connections';
const now = new Date('2026-12-09T12:00:00Z');
const quoteId = '123e4567-e89b-42d3-a456-426614174000';
const executor = { query: async () => [] } as TransactionQueryExecutor;
const environment = { providerEnv: {
  GOOGLE_VERTEX_IMAGE_MCP_ENABLED: 'true',
  GOOGLE_VERTEX_IMAGE_MCP_PUBLIC_ROUTING_ENABLED: 'true',
  GOOGLE_VERTEX_IMAGE_MCP_ENGINE_ALLOWLIST: 'nano-banana-2-1,nano-banana-3',
  GOOGLE_VERTEX_PROJECT_ID: 'fixture-only-project',
  GOOGLE_VERTEX_SERVICE_ACCOUNT_JSON: '{"client_email":"fixture@example.invalid","private_key":"not-a-real-key"}',
  GOOGLE_VERTEX_INPUT_GCS_URI: 'gs://fixture-only-bucket/images',
} };
const catalog = {
  ...createAgentModelCatalogDeps(environment),
  listEngines: async () => [engine],
};
const aspects = ['1:1', '3:2', '2:3', '4:3', '3:4', '4:5', '5:4', '16:9', '9:16', '21:9', '4:1', '1:4', '8:1', '1:8'];
const references = Array.from({ length: 14 }, (_, index) => ({
  kind: 'asset' as const,
  assetId: `ma_${(14 - index).toString(16).padStart(32, '0')}`,
  role: 'reference' as const,
}));

function fixtureOwnedImage(assetId: string): Omit<ResolvedReference, 'role'> {
  const index = references.findIndex((ref) => ref.assetId === assetId);
  assert.notEqual(index, -1, 'Expected one of the fixture owner’s saved references');
  const extension = ['png', 'jpeg', 'webp'][index % 3];
  return {
    assetId, mediaKind: 'image', storageUrl: `https://assets.example.invalid/${assetId}.${extension}`,
    mimeType: `image/${extension}`, width: 800, height: 600, durationSec: null, sizeBytes: 7_000_000,
  };
}

async function connectFixture(t: TestContext, profile: McpDistributionProfile, facts?: Partial<ResolvedReference>) {
  const [candidate] = await listPublicAgentGenerationEngines(catalog);
  assert.ok(candidate);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'nano3-fixture', version: '1' });
  const server = new McpServer({ name: 'nano3-fixture', version: '1' });
  const unexpected = async () => assert.fail('Unexpected tool call');
  let pricingReads = 0;
  let storedQuotes = 0;
  const services: MaxVideoAiMcpServices = {
    getAccountStatus: unexpected,
    recommendModels: unexpected,
    listModels: (filter) => listAgentModels(filter, catalog),
    getModelDetails: (id) => getAgentModelDetails(id, catalog),
    prepareGeneration: createPrepareGenerationService(accountUrl, { clientIp: null, userAgent: null }, {
      paidGenerationEnabled: () => true,
      getAccountRestriction: async () => null,
      listPublicEngines: async () => [candidate],
      requireReferenceRights: async () => {},
      resolveGenerationReferences: (request, actor) => resolveGenerationReferencesForActor(request, actor, {
        resolveOwnedReferenceAsset: async (owner, assetId) => {
          assert.equal(owner.userId, principal.userId);
          return { ...fixtureOwnedImage(assetId), ...facts };
        },
      }),
      resolveRequestExecutability: (request, selected, resolved) =>
        resolveAgentGenerationRequestExecutability(request, selected.engine, resolved, environment),
      resolveMembershipPricing: async () => ({
        tier: 'member', source: 'app_receipts_rolling_30d', spent30Cents: 0, thresholdCents: 0, discountPercent: 0,
      }),
      priceGeneration: (request, tier, context) => {
        pricingReads++;
        return priceCanonicalGenerationInExecutor(request, tier, {
          executor, candidate, resolvedReferences: context.resolvedReferences,
          computeBillingSnapshot: (context, deps) => computeCanonicalBillingSnapshot(context, {
            ...deps,
            loadCustomerTariffState: async () => ({
              status: 'loaded', active: true, revision: 1,
              versionedCells: tariffDocument.cells as ManualTariffCell[], databaseCells: [],
            }),
          }),
        });
      },
      getWalletSummary: async () => ({ balanceCents: 100, pendingCents: 0, currency: 'USD', hasCompletedTopUp: true }),
      withTransaction: async (callback) => callback(executor),
      checkSpendingLimits: async () => ({
        allowed: true, acceptedTodayCents: 0, projectedTodayCents: 0,
        limits: { perGenerationCents: null, dailyCents: null, webApprovalAboveCents: null },
      }),
      insertPreparedQuote: async (input) => {
        storedQuotes++;
        return {
          ...input, quoteId, state: 'prepared', jobId: null, claimedAt: null, trialFunding: null,
          expiresAt: new Date('2026-12-09T12:10:00Z'), createdAt: now, updatedAt: now,
        };
      },
      now: () => now,
    }),
  };
  registerListModelsTool(server, principal, services, profile);
  registerGetModelDetailsTool(server, principal, services, profile);
  registerPrepareGenerationTool(server, principal, services, profile);
  await server.connect(serverTransport);
  await client.connect(clientTransport);
  t.after(async () => { await client.close(); await server.close(); });
  return {
    client,
    prepare: (input: PrepareGenerationInput) => client.callTool({ name: 'prepare_generation', arguments: input }),
    observed: () => ({ pricingReads, storedQuotes }),
  };
}

for (const profile of ['direct', 'openai-directory'] as const) {
  test(`${profile} discovers the executable Nano Banana 3 raster and private-reference contract`, async (t) => {
    const { client } = await connectFixture(t, profile);
    const listing = await client.callTool({ name: 'list_models', arguments: { id: engineId, surface: 'image' } });
    assert.ok(!listing.isError && listing.structuredContent);
    const [listed] = listing.structuredContent.models as [{ id: string; modes: string[]; generationEnabled: boolean }];
    assert.equal(listed.id, engineId);
    assert.equal(listed.generationEnabled, true);
    assert.deepEqual(listed.modes, ['t2i', 'i2i']);

    const details = await client.callTool({ name: 'get_model_details', arguments: { id: engineId } });
    assert.ok(!details.isError && details.structuredContent);
    const modes = details.structuredContent.modes as Awaited<ReturnType<typeof getAgentModelDetails>>['modes'];
    const [textMode, imageMode] = modes;
    for (const mode of modes) {
      assert.deepEqual(mode.resolutions, ['1k', '2k', '4k']);
      assert.deepEqual([...mode.aspectRatios].sort(), [...aspects].sort());
      assert.deepEqual(mode.outputCount, { min: 1, max: 1, default: 1 });
      assert.deepEqual(mode.settings.find(({ key }) => key === 'thinkingLevel')?.values, ['minimal', 'medium', 'high']);
      const background = mode.settings.find(({ key }) => key === 'background');
      assert.deepEqual(background?.values, ['opaque', 'transparent']);
      assert.match(background?.description ?? '', /opaque.*JPEG.*transparent.*PNG/i);
      assert.equal(mode.settings.some(({ key }) => key === 'outputFormat' || key === 'imageWidth'), false);
    }
    assert.deepEqual(textMode.references, []);
    assert.equal(imageMode.references.length, 1);
    const ref = imageMode.references[0];
    assert.equal(ref.assetRequired, true);
    assert.equal(ref.required, true);
    assert.deepEqual(ref.roles, ['reference']);
    assert.deepEqual([ref.min, ref.max, ref.maxSizeMB], [1, 14, 7]);
    assert.match(ref.description ?? '', /order/i);
    assert.deepEqual(ref.acceptedMimeTypes, ['image/jpeg', 'image/png', 'image/webp']);
    assert.deepEqual(ref.acceptedFileExtensions, ['jpg', 'jpeg', 'png', 'webp']);
  });

  test(`${profile} prepares fixed price Nano Banana 3 quotes with one output and all fourteen ordered private images`, async (t) => {
    const { prepare, observed } = await connectFixture(t, profile);
    for (const mode of ['t2i', 'i2i'] as const) {
      for (const [resolution, amountCents, thinkingLevel, background] of [
        ['1K', 6, 'minimal', 'opaque'], ['2K', 9, 'medium', 'transparent'], ['4K', 19, 'high', 'transparent'],
      ] as const) {
        const requestReferences = mode === 'i2i' ? references : [];
        const result = await prepare({
          surface: 'image', engineId, mode, prompt: 'Create a refined studio photograph.',
          settings: { resolution, aspectRatio: '4:5', thinkingLevel, background }, references: requestReferences,
        });
        assert.ok(!result.isError, JSON.stringify(result.structuredContent));
        const quote = result.structuredContent as PreparedGeneration;
        assert.equal(quote.price.amountCents, amountCents);
        assert.equal(quote.price.currency, 'USD');
        assert.equal(quote.confirmationRequired, true);
        assert.equal(quote.summary.outputCount, 1);
        assert.deepEqual(quote.summary.settings, { resolution: resolution.toLowerCase(), aspectRatio: '4:5', thinkingLevel, background });
        assert.deepEqual(quote.summary.references, requestReferences.map((ref, slot) => ({ ...ref, slot })));
      }
    }
    assert.deepEqual(observed(), { pricingReads: 6, storedQuotes: 6 });
  });
}

test('upfront Nano Banana 3 preparation rejects unsuitable owned files before pricing or saving a quote', async (t) => {
  for (const facts of [
    { mimeType: 'image/gif' }, { mimeType: 'image/avif' }, { sizeBytes: 7_000_001 }, { sizeBytes: null },
  ]) {
    const { prepare, observed } = await connectFixture(t, 'openai-directory', facts);
    const result = await prepare({
      surface: 'image', engineId, mode: 'i2i', prompt: 'Preserve the face and replace the background.',
      references: [references[0]],
    });
    assert.equal(result.isError, true, JSON.stringify(facts));
    assert.equal((result.structuredContent?.error as { code: string }).code, 'REFERENCE_INVALID');
    assert.deepEqual(observed(), { pricingReads: 0, storedQuotes: 0 });
  }
});

test('unsupported Nano Banana 3 requests are never silently repriced as a supported request', async (t) => {
  const { prepare, observed } = await connectFixture(t, 'openai-directory');
  for (const invalid of [
    { settings: { resolution: '8K' } },
    { settings: { resolution: 'custom', imageWidth: 1600, imageHeight: 900 } },
    { settings: { thinkingLevel: 'low' } },
    { settings: { background: 'transparent', outputFormat: 'jpeg' } },
    { settings: { enableWebSearch: true } },
    { outputCount: 2 },
    { references: [] },
    { references: [...references, references[0]] },
    { references: [{ ...references[0], role: 'mask' as const }] },
    { references: [{ ...references[0], slot: 1 }] },
    { references: [{ kind: 'https' as const, mediaKind: 'image' as const, role: 'reference' as const, url: 'https://example.com/ref.png' }] },
  ]) {
    const result = await prepare({
      surface: 'image', engineId, mode: 'i2i', prompt: 'Create a cutout.',
      references: [references[0]], ...invalid,
    });
    assert.equal(result.isError, true, JSON.stringify(invalid));
  }
  assert.deepEqual(observed(), { pricingReads: 0, storedQuotes: 0 });
});

test('the reserved-image continuation preserves the quote and hands off one ordered Nano Banana 3 edit', async () => {
  const [candidate] = await listPublicAgentGenerationEngines(catalog);
  const request = normalizeGenerationRequest({
    surface: 'image', engineId, mode: 'i2i', prompt: 'Integrate elements from all fourteen images in this order.',
    settings: { resolution: '4k', aspectRatio: '5:4', background: 'transparent', thinkingLevel: 'high' }, references,
  });
  const owned = await resolveGenerationReferencesForActor(request, principal, {
    resolveOwnedReferenceAsset: async (_actor, assetId) => fixtureOwnedImage(assetId),
  });
  validateCanonicalGenerationCapabilities(request, candidate, { resolvedReferences: owned });
  const continuations: PaidImageContinuationOptions[] = [];
  const outcome = await submitReservedPaidGeneration({
    surface: 'image', quoteId, userId: principal.userId, request, engine: candidate.engine,
    resolvedReferences: [...owned].reverse(), canonicalPricing: { totalCents: 19, currency: 'USD', membershipTier: 'member' },
    trustedInitialState: { kind: 'created', jobId: quoteId, recoveredCharge: true },
  }, {
    executeVideo: async () => assert.fail('Expected only the image continuation'),
    executeImage: async (input) => { continuations.push(input); return { ok: true }; },
  });
  assert.deepEqual(outcome, { kind: 'completed' });
  assert.equal(continuations.length, 1);
  const [submitted] = continuations;
  assert.equal(submitted.walletReservation, 'already_reserved');
  assert.equal(submitted.trustedQuotedBilling.pricing.totalCents, 19);
  assert.deepEqual(submitted.body, {
    engineId, mode: 'i2i', prompt: request.prompt, jobId: quoteId, payment: { mode: 'wallet' }, membershipTier: 'member',
    resolution: '4k', aspectRatio: '5:4', background: 'transparent', thinkingLevel: 'high',
    numImages: 1, imageUrls: references.map(({ assetId }) => fixtureOwnedImage(assetId).storageUrl),
  });
});

test('every one of the 504 launch control combinations validates and reaches the matching provider settings', async () => {
  const [candidate] = await listPublicAgentGenerationEngines(catalog);
  assert.ok(candidate);
  for (const mode of ['t2i', 'i2i'] as const)
    for (const resolution of ['1k', '2k', '4k'])
      for (const aspectRatio of aspects)
        for (const [background, mimeType] of [['opaque', 'image/jpeg'], ['transparent', 'image/png']] as const)
          for (const thinkingLevel of ['minimal', 'medium', 'high']) {
            const request = normalizeGenerationRequest({
              surface: 'image', engineId, mode, prompt: 'A subtle print design.',
              settings: { resolution, aspectRatio, background, thinkingLevel }, references: mode === 'i2i' ? [references[0]] : [],
            });
            validateCanonicalGenerationCapabilities(request, candidate);
            const body = buildGoogleVertexImagePayload({
              modelId: 'gemini-nano-banana-3', prompt: request.prompt, imageSize: String(request.settings.resolution),
              aspectRatio: String(request.settings.aspectRatio), thinkingLevel: String(request.settings.thinkingLevel),
              background: String(request.settings.background),
              referenceImages: mode === 'i2i' ? [{ data: 'cGljdHVyZQ==', mimeType: 'image/png' }] : [],
            });
            assert.deepEqual(body.generationConfig.imageConfig, {
              aspectRatio, imageSize: resolution.toUpperCase(), background: background.toUpperCase(),
              imageOutputOptions: { mimeType },
            });
            assert.equal(body.generationConfig.thinkingConfig?.thinkingLevel, thinkingLevel.toUpperCase());
            assert.equal(body.generationConfig.candidateCount, 1);
          }
});
