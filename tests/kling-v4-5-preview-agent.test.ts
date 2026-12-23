import assert from 'node:assert/strict';
import test from 'node:test';
import { KLING_V45_ENGINE as engine, KLING_V45_ID as engineId, KLING_V45_MODES as publicModes } from '../frontend/src/config/fal-engines/kling-v4-5-preview';
import { klingV45CustomerTariffs as cells } from '../frontend/config/kling-v4-5-preview-customer-tariffs';
import { studioMediaIntentSchema } from '../frontend/lib/studio/conversation-media-contract';
import { buildKlingV45FalRequest } from '../frontend/src/lib/kling-v4-5-preview';
import type { GeneratePayload } from '../frontend/src/lib/fal-types';
import { computeCanonicalBillingSnapshot } from '../frontend/server/pricing/quote-billing';
import { computeConfiguredPreflight } from '../frontend/src/server/engines';
import { compareGenerationPrices } from '../frontend/src/server/agent-api/generation-price-comparison';
import { validateCanonicalGenerationCapabilities } from '../frontend/src/server/agent-api/generation-capability-validation';
import { normalizeGenerationRequest, hashCanonicalGenerationRequest } from '../frontend/src/server/agent-api/generation-normalization';
import { priceCanonicalGeneration, priceCanonicalGenerationWithBilling } from '../frontend/src/server/agent-api/generation-pricing';
import { buildPaidVideoRequestBody } from '../frontend/src/server/agent-api/paid-video-request-body';
import { verifyResolvedGenerationReferencesForActor } from '../frontend/src/server/agent-api/resolve-generation-references';
import type { ResolvedReference } from '../frontend/src/server/agent-api/reference-types';
import { prepareGenerationInputSchema } from '../frontend/src/server/mcp/tools/prepare-generation';
import { isStudioConversationVideoModeCertified } from '../frontend/app/(core)/(workspace)/app/studio/_shared/_lib/models/workspace-model-certification';

const candidate = { engine, surface: 'video' as const, publicModes: [...publicModes], modeCaps: engine.modeCaps! };
const prompt = 'An acrobat swings across the stage. Cut to the orchestra as the drums stop.';
const actor = { authMethod: 'studio-session' as const, userId: 'owner', projectId: 'film', clientId: null };
const first = { kind: 'asset', role: 'first_frame', assetId: 'opening' } as const;
const last = { kind: 'asset', role: 'last_frame', assetId: 'closing' } as const;
const owned: ResolvedReference[] = [first, last].map(({ role, assetId }) => ({
  assetId, role, mediaKind: 'image', storageUrl: `https://media.maxvideoai.com/user-assets/${assetId}.png`,
  mimeType: 'image/png', width: 1280, height: 720, sizeBytes: 1200, durationSec: null,
}));
const text = { engineId, surface: 'video', mode: 't2v', prompt };
const frames = { ...text, mode: 'i2v', references: [first, last] };
const quote: typeof computeCanonicalBillingSnapshot = context => computeCanonicalBillingSnapshot(context, {
  pricingPolicy: { loadOverrides: async () => ({ status: 'loaded', rules: [] }) },
  loadCustomerTariffState: async () => ({ status: 'loaded', active: true, revision: 1, versionedCells: cells, databaseCells: [] }),
});

test('MCP and Milo validate the shared weighted prompt allowance before pricing either mode', () => {
  const action = { action: 'video.prepare', modelId: engineId, reply: 'Review the quote.', source: null };
  for (const mode of publicModes) {
    assert.equal(isStudioConversationVideoModeCertified(engineId, mode), true);
    for (const script of ['a'.repeat(52_000), '光'.repeat(22_000), 'a'.repeat(26_000) + '光'.repeat(11_000)]) {
      assert.equal(normalizeGenerationRequest({ ...text, mode, prompt: script }).prompt, script);
      assert.equal(studioMediaIntentSchema.safeParse({ ...action, mode, prompt: script }).success, true);
      assert.throws(() => normalizeGenerationRequest({ ...text, mode, prompt: script + 'x' }), { field: 'prompt' });
      assert.equal(studioMediaIntentSchema.safeParse({ ...action, mode, prompt: script + 'x' }).success, false);
    }
    assert.throws(() => normalizeGenerationRequest({ ...text, mode, prompt: ' ' }), { field: 'prompt' });
  }
  assert.equal(studioMediaIntentSchema.safeParse({ ...action, modelId: 'kling-v4', prompt: 'a'.repeat(26_001) }).success, false);
  assert.equal(studioMediaIntentSchema.safeParse({ ...action, prompt: '', shotPlan: [{ prompt, durationSec: 5 }] }).success, false);
});

test('agent preflight, confirmation billing and the local provider request agree for both paid tiers', async () => {
  for (const input of [text, { ...frames, references: [first] }, frames,
    { ...frames, references: [last, { ...first, role: 'source' }] }]) {
    for (const [settings, amount] of [[{}, 99], [{ durationSec: 3, resolution: '480p' }, 30],
      [{ durationSec: 10, resolution: '1080p' }, 369], [{ durationSec: 45, resolution: '1080p' }, 1661]] as const) {
      const request = normalizeGenerationRequest({ ...input, settings });
      const resolvedReferences = await verifyResolvedGenerationReferencesForActor(request, actor,
        request.references.map(ref => ({ ...owned[ref.role === 'last_frame' ? 1 : 0], role: ref.role })));
      validateCanonicalGenerationCapabilities(request, candidate, { resolvedReferences });
      const context = { resolvedEngine: engine, resolvedReferences };
      const prepared = await priceCanonicalGeneration(request, 'member', {
        computeVideoPreflight: (params, options) => {
          assert.equal(params.fps, undefined);
          assert.equal(params.audio, undefined);
          return computeConfiguredPreflight(params, { ...options, computePublicSnapshot: quote });
        },
        estimateImage: async () => assert.fail('Unexpected image pricing'),
      }, context);
      const confirmation = await priceCanonicalGenerationWithBilling(request, 'member', context, quote);
      assert.equal(prepared.priceCents, amount);
      assert.equal(confirmation.priceCents, amount);
      const paid = buildPaidVideoRequestBody({ engine, request, resolvedReferences, quoteId: 'offline',
        canonicalPricing: confirmation.pricingSnapshot });
      const { requestBody } = buildKlingV45FalRequest(paid as GeneratePayload);
      assert.deepEqual(requestBody, {
        prompt, duration: request.settings.durationSec, resolution: request.settings.resolution,
        ...(request.mode === 't2v' ? { aspect_ratio: '16:9' } : { start_image_url: owned[0].storageUrl }),
        ...(resolvedReferences.length === 2 ? { end_image_url: owned[1].storageUrl } : {}),
      });
    }
  }
  const normalize = (patch: Record<string, unknown> = {}) => normalizeGenerationRequest({ ...text, ...patch });
  assert.deepEqual(normalize().settings, { durationSec: 10, resolution: '480p', aspectRatio: '16:9' });
  assert.equal(hashCanonicalGenerationRequest(normalize()), hashCanonicalGenerationRequest(normalize({ settings: normalize().settings })));
});

test('named MCP and Milo price comparisons keep sound and offer both quoted resolutions', async () => {
  const principal = { authMethod: 'oauth' as const, userId: 'owner', clientId: 'tool', emailVerified: true };
  for (const reader of [principal, actor]) for (const mode of publicModes) {
    const result = await compareGenerationPrices({
      surface: 'video', mode, prompt, references: mode === 'i2v' ? [first, last] : [],
      settings: { durationSec: 10, audio: true }, candidateModelIds: [engineId], baselineModelId: engineId,
      baselineSettings: { durationSec: 10, resolution: '1080p' },
    }, reader, {
      listPublicEngines: async () => [candidate],
      resolveMembershipPricing: async () => ({
        tier: 'member', source: 'app_receipts_rolling_30d', spent30Cents: 0, thresholdCents: 0, discountPercent: 0,
      }),
      resolveRequestExecutability: () => ({ executable: true, reason: 'available' }),
      resolveGenerationReferences: async request => verifyResolvedGenerationReferencesForActor(request, reader, owned),
      priceGeneration: (request, tier, context) => priceCanonicalGenerationWithBilling(request, tier, context, quote),
    });
    const [option] = result.options;
    assert.equal(option.settings.resolution, '480p');
    assert.equal(option.settings.aspectRatio, mode === 't2v' ? '16:9' : undefined);
    assert.equal(option.audio, 'always_generated');
    assert.equal(option.price.amountCents, 99);
    assert.deepEqual(option.resolutionOptions?.map(row => [row.resolution, row.price.amountCents]), [['1080p', 369]]);
    assert.equal(result.baseline?.price.amountCents, 369);
    assert.equal(result.quoteRequired, true);
  }
});

test('agent calls cannot switch off sound, borrow Kling 4 subjects or select draft conversion', async () => {
  for (const mode of ['fl2v', 'ref2v', 'v2v', 'extend']) {
    assert.equal(isStudioConversationVideoModeCertified(engineId, mode), false);
    assert.throws(() => validateCanonicalGenerationCapabilities(normalizeGenerationRequest({ ...text, mode }), candidate));
  }
  for (const settings of [{ resolution: '720p' }, { resolution: '4k' }, { durationSec: 2 }, { durationSec: 46 },
    { durationSec: 7.5 }, { audio: true }, { audio: false }, { fps: 24 }, { seed: 1 }, { multiPrompt: [{ prompt, durationSec: 5 }] }]) {
    assert.throws(() => validateCanonicalGenerationCapabilities(normalizeGenerationRequest({ ...text, settings }), candidate));
  }
  for (const patch of [{ draftId: 'other' }, { draft_id: 'other' }, { draft: true }, { draftJobId: 'other' }]) {
    assert.equal(prepareGenerationInputSchema.safeParse({ ...text, ...patch }).success, false);
    assert.throws(() => normalizeGenerationRequest({ ...text, ...patch }));
  }
  for (const patch of [{ seedanceWorkflow: { step: 'draft' } }, { sourceJobId: 'other' },
    { subjects: [{ kind: 'image', frontalReferenceSlot: 0, referenceSlots: [1] }] }]) {
    assert.throws(() => normalizeGenerationRequest({ ...text, ...patch }));
  }
  for (const patch of [{ references: [] }, { references: [last] }, { settings: { aspectRatio: '16:9' } },
    { references: [{ kind: 'https', role: 'first_frame', mediaKind: 'image', url: owned[0].storageUrl }] }]) {
    assert.throws(() => validateCanonicalGenerationCapabilities(normalizeGenerationRequest({ ...frames, ...patch }), candidate));
  }
  for (const invalid of [{ width: 299 }, { width: 1920 }, { sizeBytes: 30 * 1024 * 1024 + 1 }]) {
    await assert.rejects(verifyResolvedGenerationReferencesForActor(normalizeGenerationRequest(frames), actor,
      [owned[0], { ...owned[1], ...invalid }]), { code: 'REFERENCE_INVALID' });
  }
});
