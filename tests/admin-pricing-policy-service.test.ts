import assert from 'node:assert/strict';
import test from 'node:test';

import type { PricingPolicyRule } from '@maxvideoai/pricing';
import type { QueryExecutor } from '../frontend/src/lib/db.ts';
import type {
  InsertPricingChangeEventInput,
  ListPricingChangeEventsInput,
  PricingChangeEvent,
} from '../frontend/lib/admin/pricing-change-contract.ts';
import { PricingAdminError } from '../frontend/server/pricing-admin/errors.ts';
import {
  confirmPricingPolicyChange,
  deriveRequestedPricingSurcharges,
  loadPricingPolicyHistory,
  loadPricingPolicyInventory,
  previewPricingPolicyChange,
  type PricingPolicyChangeProposal,
  type PricingPolicyServiceDependencies,
} from '../frontend/server/pricing-admin/policy-service.ts';
import { revalidatePricingChangeSurfaces } from '../frontend/server/pricing-admin/revalidation.ts';
import { formatProviderComparisonScenario } from '../frontend/app/(core)/admin/pricing/_lib/pricing-cockpit-view-model.ts';
import type { PricingRule } from '../frontend/src/lib/pricing-rule-store.ts';

const actorId = '00000000-0000-0000-0000-000000000001';

function recastRule(marginPercent = 1): PricingPolicyRule {
  return policyRule('recast-only', { engineId: 'character-recast', mode: 'recast', resolution: 'video',
    marginPercent, surchargeAudioPercent: 0, surchargeUpscalePercent: 0 });
}

test('Recast first configuration previews unavailable prices and confirms one audited scoped rule', async () => {
  const existing = policyRule('wan-preserved', { engineId: 'wan-3', mode: 'ref2v', resolution: '720p' });
  const harness = createMemoryHarness([existing]);
  const proposal: PricingPolicyChangeProposal = { operation: 'create', rule: recastRule() };
  const preview = await previewPricingPolicyChange(proposal, harness.deps);
  assert.ok(preview.rows.length >= 18);
  assert.ok(preview.rows.every(row => row.engineId === 'character-recast' && row.currentTotalCents === null
    && row.deltaCents === null && row.currentProvenance === null && row.proposedTotalCents > 0));
  assert.deepEqual(harness.rules, [existing]);
  assert.deepEqual(harness.events, []);
  assert.equal(harness.invalidateCalls, 0);
  const applied = await confirmPricingPolicyChange(proposal, preview.previewFingerprint, actorId, harness.deps);
  assert.equal(applied.committed, true);
  assert.equal(harness.events.length, 1);
  assert.equal(harness.events[0].previousState, null);
  assert.equal(harness.events[0].previewSummary.deltaCents, null);
  assert.equal(harness.events[0].actorId, actorId);
  assert.deepEqual(harness.rules.find(rule => rule.id === existing.id), existing);
  await assert.rejects(previewPricingPolicyChange({ operation: 'delete', targetId: 'recast-only' }, harness.deps), /Recast.*required|Recast.*remove/i);
  await assert.rejects(previewPricingPolicyChange({ operation: 'rollback', targetId: 'recast-only', eventId: applied.event.id }, harness.deps), /Recast.*required|Recast.*remove/i);
});

test('Recast edits fence stale concurrent policy and rollback preserves immutable events', async () => {
  const harness = createMemoryHarness([recastRule()]);
  const proposal: PricingPolicyChangeProposal = { operation: 'update', targetId: 'recast-only', rule: recastRule(1.5) };
  const preview = await previewPricingPolicyChange(proposal, harness.deps);
  harness.transactionMutator = () => { harness.rules[0].marginPercent = 2; };
  await assert.rejects(confirmPricingPolicyChange(proposal, preview.previewFingerprint, actorId, harness.deps),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'preview_stale');
  assert.equal(harness.events.length, 0);
  assert.equal(harness.rules[0].marginPercent, 2);
  const fresh = await previewPricingPolicyChange(proposal, harness.deps);
  harness.failEventInsert = true;
  await assert.rejects(confirmPricingPolicyChange(proposal, fresh.previewFingerprint, actorId, harness.deps));
  assert.equal(harness.rules[0].marginPercent, 2);
  assert.equal(harness.events.length, 0);
  harness.failEventInsert = false;
  const applied = await confirmPricingPolicyChange(proposal, fresh.previewFingerprint, actorId, harness.deps);
  const eventBefore = JSON.stringify(applied.event);
  const rollback: PricingPolicyChangeProposal = { operation: 'rollback', targetId: 'recast-only', eventId: applied.event.id };
  const restore = await previewPricingPolicyChange(rollback, harness.deps);
  await confirmPricingPolicyChange(rollback, restore.previewFingerprint, actorId, harness.deps);
  assert.equal(harness.rules[0].marginPercent, 2);
  assert.equal(harness.events.length, 2);
  assert.equal(JSON.stringify(harness.events.find(event => event.id === applied.event.id)), eventBefore);
  await assert.rejects(previewPricingPolicyChange({ ...proposal, rule: policyRule('recast-only') }, harness.deps), /Recast/i);
});

test('Recast cannot replace an existing model or global rule to acquire its scope', async () => {
  for (const current of [policyRule('kling'), policyRule('default', { engineId: undefined, mode: undefined, resolution: undefined })]) {
    const harness = createMemoryHarness([current]);
    await assert.rejects(previewPricingPolicyChange({ operation: 'update', targetId: current.id,
      rule: { ...recastRule(), id: current.id } }, harness.deps), /Recast/i);
    assert.deepEqual(harness.rules, [current]);
  }
});

test('creator billing identities do not block unrelated model policy previews', async () => {
  const creatorRules = ['toolbox-subtitles', 'toolbox-lip-sync', 'toolbox-motion-control'].map((engineId) =>
    policyRule(engineId, {
      engineId, mode: undefined, resolution: undefined, marginPercent: 1.5,
      surchargeAudioPercent: 0, surchargeUpscalePercent: 0,
    })
  );
  const proposal: PricingPolicyChangeProposal = {
    operation: 'update', targetId: 'kling', rule: policyRule('kling', { marginPercent: 0.35 }),
  };
  const baseline = await previewPricingPolicyChange(proposal, createMemoryHarness([policyRule('kling')]).deps);
  for (const existingCreatorRules of [...creatorRules.map((rule) => [rule]), creatorRules]) {
    const initialRules = [policyRule('kling'), ...existingCreatorRules];
    const harness = createMemoryHarness(initialRules);
    const preview = await previewPricingPolicyChange(proposal, harness.deps);
    assert.deepEqual(preview.rows, baseline.rows, 'unrelated tool billing rules cannot change model prices');
    assert.ok(preview.rows.some((row) => row.deltaCents > 0));
    assert.deepEqual(harness.rules, initialRules, 'preview cannot rewrite migrated commercial rules');
    assert.equal(harness.events.length, 0);
  }
});

test('unknown creator billing identities remain invalid in the complete policy', async () => {
  const harness = createMemoryHarness([
    policyRule('kling'),
    policyRule('unknown-tool', { engineId: 'toolbox-unknown', mode: undefined, resolution: undefined }),
  ]);
  await assert.rejects(
    previewPricingPolicyChange({ operation: 'update', targetId: 'kling', rule: policyRule('kling', { marginPercent: 0.35 }) }, harness.deps),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'unknown_engine'
  );
});

test('after cutover model and global percentage rules are read-only, while scoped product pricing remains editable', async () => {
  const harness = createMemoryHarness([policyRule('kling')]);
  const deps = { ...harness.deps, loadManualTariffsActive: async () => true };
  await assert.rejects(previewPricingPolicyChange({ operation: 'update', targetId: 'kling', rule: policyRule('kling', { marginPercent: .5 }) }, deps),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'model_policy_retired');
  await assert.rejects(previewPricingPolicyChange({ operation: 'create', rule: policyRule('new-global', { engineId: undefined, mode: undefined, resolution: undefined }) }, deps), /read.only/i);
  const inventory = await loadPricingPolicyInventory(deps);
  assert.equal(inventory.modelTariffsActive, true);
  const product = await previewPricingPolicyChange({ operation: 'create', rule: policyRule('audio-local', {
    engineId: 'audio-generation', mode: 'voice_only', resolution: 'audio', marginFlatCents: 10,
    compatibilityProfile: 'audio-tripled-rounded',
  }) }, deps);
  assert.ok(product.rows.length > 0);
  assert.ok(product.rows.every(row => row.engineId === 'audio-generation'));
});

function policyRule(id: string, overrides: Partial<PricingPolicyRule> = {}): PricingPolicyRule {
  return {
    id,
    engineId: 'kling-3-pro',
    mode: 't2v',
    resolution: '1080p',
    marginPercent: 0.3,
    marginFlatCents: 0,
    surchargeAudioPercent: 0.2,
    surchargeUpscalePercent: 0.5,
    currency: 'USD',
    compatibilityProfile: 'standard',
    ...overrides,
  };
}

type MemoryHarness = {
  deps: PricingPolicyServiceDependencies;
  rules: PricingRule[];
  events: PricingChangeEvent[];
  order: string[];
  persistActors: string[];
  invalidateCalls: number;
  revalidateCalls: number;
  failEventInsert: boolean;
  failInvalidate: boolean;
  failRevalidate: boolean;
  transactionMutator: (() => void) | null;
  transactionLocalReads: number;
};

function cloneRule<T extends PricingPolicyRule | PricingRule>(value: T): T {
  return { ...value };
}

function createMemoryHarness(initialRules: PricingRule[] = [], initialEvents: PricingChangeEvent[] = []): MemoryHarness {
  const harness = {
    rules: initialRules.map(cloneRule),
    events: initialEvents.map((event) => ({ ...event })),
    order: [] as string[],
    persistActors: [] as string[],
    invalidateCalls: 0,
    revalidateCalls: 0,
    failEventInsert: false,
    failInvalidate: false,
    failRevalidate: false,
    transactionMutator: null,
    transactionLocalReads: 0,
  } as MemoryHarness;
  const executor: QueryExecutor = { query: async () => [] };

  harness.deps = {
    loadOverrides: async (transactionExecutor) => {
      if (transactionExecutor) harness.transactionLocalReads += 1;
      return {
        status: 'loaded',
        rules: harness.rules.map(({ vendorAccountId: _vendor, effectiveFrom: _effective, updatedAt: _at, updatedBy: _by, ...rule }) => rule),
        routingRules: harness.rules.map(cloneRule),
      };
    },
    getEvent: async (eventId, domain) =>
      harness.events.find((event) => event.id === eventId && event.domain === domain) ?? null,
    listLatestEventsByTargets: async (domain, targetIds) =>
      targetIds.flatMap((targetId) => {
        const event = harness.events.find((candidate) => candidate.domain === domain && candidate.targetId === targetId);
        return event ? [{ ...event }] : [];
      }),
    listEvents: async (filter: ListPricingChangeEventsInput = {}) =>
      harness.events
        .filter((event) => !filter.domain || event.domain === filter.domain)
        .filter((event) => !filter.targetId || event.targetId === filter.targetId)
        .slice(0, filter.limit ?? 50)
        .map((event) => ({ ...event })),
    withTransaction: async (callback) => {
      harness.transactionMutator?.();
      harness.transactionMutator = null;
      const rulesBefore = harness.rules.map(cloneRule);
      const eventsBefore = harness.events.map((event) => ({ ...event }));
      harness.order.push('transaction:start');
      try {
        const result = await callback(executor);
        harness.order.push('transaction:commit');
        return result;
      } catch (error) {
        harness.rules.splice(0, harness.rules.length, ...rulesBefore);
        harness.events.splice(0, harness.events.length, ...eventsBefore);
        harness.order.push('transaction:rollback');
        throw error;
      }
    },
    upsertRule: async (_executor, rule, serverActorId) => {
      harness.order.push('rule:upsert');
      harness.persistActors.push(serverActorId);
      const existingIndex = harness.rules.findIndex((candidate) => candidate.id === rule.id);
      const existing = existingIndex >= 0 ? harness.rules[existingIndex] : undefined;
      const persisted: PricingRule = {
        ...rule,
        ...(existing?.vendorAccountId ? { vendorAccountId: existing.vendorAccountId } : {}),
        updatedBy: serverActorId,
      };
      if (existingIndex >= 0) harness.rules[existingIndex] = persisted;
      else harness.rules.push(persisted);
      return cloneRule(persisted);
    },
    deleteRule: async (_executor, id) => {
      harness.order.push('rule:delete');
      const index = harness.rules.findIndex((candidate) => candidate.id === id);
      if (index < 0) throw new Error('Pricing rule not found');
      return harness.rules.splice(index, 1)[0]!;
    },
    insertEvent: async (_executor, input: InsertPricingChangeEventInput) => {
      harness.order.push('event:insert');
      if (harness.failEventInsert) throw new Error('event failed');
      const event: PricingChangeEvent = {
        ...input,
        id: `event-${harness.events.length + 1}`,
        createdAt: '2026-07-13T00:00:00.000Z',
      };
      harness.events.unshift(event);
      return { ...event };
    },
    invalidateCache: () => {
      harness.order.push('cache:invalidate');
      harness.invalidateCalls += 1;
      if (harness.failInvalidate) throw new Error('cache invalidation failed');
    },
    revalidate: () => {
      harness.order.push('paths:revalidate');
      harness.revalidateCalls += 1;
      if (harness.failRevalidate) throw new Error('path revalidation failed');
    },
  };
  return harness;
}

test('create preview normalizes the complete rule and quotes through the canonical projector', async () => {
  const harness = createMemoryHarness();
  const preview = await previewPricingPolicyChange(
    {
      operation: 'create',
      rule: {
        ...policyRule(' db-kling '),
        id: ' db-kling ',
        engineId: ' kling-3-pro ',
        mode: ' t2v ',
        resolution: ' 1080p ',
        currency: ' usd ',
      },
    },
    harness.deps
  );

  assert.equal(preview.operation, 'create');
  assert.equal(preview.currentState, null);
  assert.deepEqual(preview.proposedState, policyRule('db-kling'));
  assert.ok(preview.rows.length > 0);
  assert.ok(preview.affectedScenarioIds.length > 0);
  assert.match(preview.previewFingerprint, /^[a-f0-9]{64}$/);
  assert.equal(harness.rules.length, 0, 'preview must not persist');
});

test('a scoped Audio pack rule validates live selectors and previews every billed voice variant', async () => {
  const globalRule = { ...policyRule('default'), engineId: undefined, mode: undefined, resolution: undefined };
  const harness = createMemoryHarness([globalRule]);
  const proposal: PricingPolicyChangeProposal = { operation: 'create', rule: {
    ...globalRule, id: 'admin-voice', engineId: 'audio-generation', mode: 'voice_only', resolution: 'audio',
    marginFlatCents: 10, compatibilityProfile: 'audio-tripled-rounded',
  } };
  const preview = await previewPricingPolicyChange(proposal, harness.deps);
  assert.ok(preview.rows.length > 0);
  assert.ok(preview.rows.every((row) => row.engineId === 'audio-generation' && row.scenarioId.startsWith('admin-audio:voice_only:')));
  assert.equal((preview.proposedState as Record<string, unknown>).resolution, 'audio');
  assert.ok(preview.rows.some((row) => row.scenarioId.includes('voice_only:2:')), 'MiniMax character variant must be included');
  assert.ok(preview.rows.some((row) => row.scenarioId.includes('voice_only:1:')), 'reference voice variant must be included');
  assert.equal(harness.rules.length, 1, 'preview does not create a rule');
  assert.deepEqual(harness.rules[0], globalRule, 'inherited global policy is untouched');
});

test('update and delete previews use fresh database state and default deletion is forbidden', async () => {
  const existing = policyRule('db-kling');
  const harness = createMemoryHarness([existing]);
  const update = await previewPricingPolicyChange(
    { operation: 'update', targetId: existing.id, rule: { ...existing, marginFlatCents: 5, vendorAccountId: 'ignored' } },
    harness.deps
  );
  const deletion = await previewPricingPolicyChange({ operation: 'delete', targetId: existing.id }, harness.deps);

  assert.equal((update.currentState as Record<string, unknown>).marginFlatCents, 0);
  assert.equal((update.currentState as Record<string, unknown>).vendorAccountId, undefined);
  assert.equal((update.proposedState as Record<string, unknown>).vendorAccountId, undefined);
  assert.equal(deletion.proposedState, null);
  await assert.rejects(
    previewPricingPolicyChange({ operation: 'delete', targetId: 'default' }, harness.deps),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'default_rule_delete_forbidden'
  );
});

test('delete refuses a routed row instead of silently deleting settlement routing', async () => {
  const routed = { ...policyRule('db-kling'), vendorAccountId: 'acct-routing' };
  const harness = createMemoryHarness([routed]);

  await assert.rejects(
    previewPricingPolicyChange({ operation: 'delete', targetId: routed.id }, harness.deps),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'routing_conflict'
  );
  assert.equal(harness.rules[0]?.vendorAccountId, 'acct-routing');
});

test('rollback refuses to recreate routing from historical pricing state', async () => {
  const previous = { ...policyRule('db-kling'), vendorAccountId: 'acct-historical-routing' };
  const event: PricingChangeEvent = {
    id: 'event-routed-delete',
    domain: 'policy_rule',
    operation: 'delete',
    targetId: previous.id,
    actorId,
    previousState: previous,
    nextState: null,
    previewSummary: {},
    affectedScenarioIds: [],
    createdAt: '2026-07-01T00:00:00.000Z',
  };
  const harness = createMemoryHarness([], [event]);

  await assert.rejects(
    previewPricingPolicyChange({ operation: 'rollback', targetId: event.targetId, eventId: event.id }, harness.deps),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'routing_conflict'
  );
  assert.equal(harness.rules.length, 0);
});

test('rollback derives the proposal from immutable event previousState and ignores client state', async () => {
  const current = policyRule('db-kling', { marginFlatCents: 9 });
  const previous = policyRule('db-kling', { marginFlatCents: 2 });
  const sourceEvent: PricingChangeEvent = {
    id: 'event-source',
    domain: 'policy_rule',
    operation: 'update',
    targetId: current.id,
    actorId,
    previousState: previous,
    nextState: current,
    previewSummary: {},
    affectedScenarioIds: [],
    createdAt: '2026-07-12T00:00:00.000Z',
  };
  const harness = createMemoryHarness([current], [sourceEvent]);
  const proposal = {
    operation: 'rollback',
    targetId: sourceEvent.targetId,
    eventId: sourceEvent.id,
    rule: policyRule('client-forgery', { marginFlatCents: 999 }),
  } as unknown as PricingPolicyChangeProposal;

  const preview = await previewPricingPolicyChange(proposal, harness.deps);

  assert.equal(preview.targetId, current.id);
  assert.deepEqual(preview.proposedState, previous);
  assert.equal(preview.rollbackEventId, sourceEvent.id);

  const confirmation = await confirmPricingPolicyChange(
    proposal,
    preview.previewFingerprint,
    actorId,
    harness.deps
  );
  assert.equal(confirmation.event.operation, 'rollback');
  assert.equal(harness.rules[0]?.marginFlatCents, 2);
  assert.equal(harness.events.length, 2, 'rollback appends one event without rewriting history');
  assert.ok(harness.events.some((event) => event.id === sourceEvent.id));
});

test('rollback of a policy create event restores its null previous state by deleting the created override', async () => {
  const current = policyRule('db-created');
  const sourceEvent: PricingChangeEvent = {
    id: 'event-create',
    domain: 'policy_rule',
    operation: 'create',
    targetId: current.id,
    actorId,
    previousState: null,
    nextState: current,
    previewSummary: {},
    affectedScenarioIds: [],
    createdAt: '2026-07-12T00:00:00.000Z',
  };
  const harness = createMemoryHarness([current], [sourceEvent]);

  const proposal: PricingPolicyChangeProposal = {
    operation: 'rollback',
    targetId: current.id,
    eventId: sourceEvent.id,
  };
  const preview = await previewPricingPolicyChange(proposal, harness.deps);
  assert.equal(preview.proposedState, null);
  assert.equal(preview.operation, 'rollback');

  await confirmPricingPolicyChange(proposal, preview.previewFingerprint, actorId, harness.deps);
  assert.equal(harness.rules.length, 0);
  assert.equal(harness.events[0]?.operation, 'rollback');
  assert.ok(harness.events.some((event) => event.id === sourceEvent.id));
});

test('rollback rejects a target identifier that does not match immutable event history', async () => {
  const current = policyRule('db-kling');
  const sourceEvent: PricingChangeEvent = {
    id: 'event-source',
    domain: 'policy_rule',
    operation: 'update',
    targetId: current.id,
    actorId,
    previousState: current,
    nextState: current,
    previewSummary: {},
    affectedScenarioIds: [],
    createdAt: '2026-07-12T00:00:00.000Z',
  };
  const harness = createMemoryHarness([current], [sourceEvent]);

  await assert.rejects(
    previewPricingPolicyChange(
      { operation: 'rollback', targetId: 'different-rule', eventId: sourceEvent.id },
      harness.deps
    ),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'missing_target'
  );
});

test('rollback fingerprint cannot be substituted between policy events with identical historical state', async () => {
  const current = policyRule('db-kling', { marginFlatCents: 9 });
  const previous = policyRule('db-kling', { marginFlatCents: 2 });
  const events = ['rollback-source-a', 'rollback-source-b'].map((id): PricingChangeEvent => ({
    id,
    domain: 'policy_rule',
    operation: 'update',
    targetId: current.id,
    actorId,
    previousState: previous,
    nextState: current,
    previewSummary: {},
    affectedScenarioIds: [],
    createdAt: '2026-07-12T00:00:00.000Z',
  }));
  const harness = createMemoryHarness([current], events);
  const preview = await previewPricingPolicyChange(
    { operation: 'rollback', targetId: current.id, eventId: events[0]!.id },
    harness.deps
  );

  await assert.rejects(
    confirmPricingPolicyChange(
      { operation: 'rollback', targetId: current.id, eventId: events[1]!.id },
      preview.previewFingerprint,
      actorId,
      harness.deps
    ),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'preview_stale'
  );
  assert.equal(harness.events.length, 2);
  assert.equal(harness.persistActors.length, 0);
});

test('surcharge-only previews request selector-aware canonical coverage', async () => {
  const current = policyRule('db-kling');
  const harness = createMemoryHarness([current]);
  const preview = await previewPricingPolicyChange(
    { operation: 'update', targetId: current.id, rule: { ...current, surchargeAudioPercent: 0.35 } },
    harness.deps
  );

  assert.ok(preview.rows.some((row) => row.scenarioId.startsWith('admin-surcharge:audio:kling-3-pro')));
});

test('global surcharge changes expand into engine-specific authoritative coverage requests', () => {
  const current = policyRule('db-global', {
    engineId: undefined,
    mode: undefined,
    resolution: undefined,
  });
  const proposed = { ...current, surchargeAudioPercent: 0.35, surchargeUpscalePercent: 0.6 };
  const requests = deriveRequestedPricingSurcharges({
    selector: {},
    currentRules: [current],
    proposedRules: [proposed],
  });
  const audio = requests.filter((request) => request.kind === 'audio');
  const upscale = requests.filter((request) => request.kind === 'upscale');

  assert.ok(!requests.some((request) => request.selector.engineId === 'kling-v4'), 'global legacy surcharges cannot target an approved-tariff-only model');
  assert.ok(!requests.some((request) => request.selector.engineId === 'seedance-2-5-flash'), 'Flash stays outside global percentage surcharges');
  assert.ok(!requests.some(({ selector }) => ['happywan', 'happywan-prime'].includes(selector.engineId ?? '')),
    'HappyWan tariffs are edited through their own exact scenario controls');
  assert.ok(audio.length > 1);
  assert.ok(upscale.length > 1);
  assert.ok(requests.every((request) => Boolean(request.selector.engineId)));
  assert.equal(new Set(audio.map((request) => request.selector.engineId)).size, audio.length);
  assert.equal(new Set(upscale.map((request) => request.selector.engineId)).size, upscale.length);
});

test('integrated global margin and surcharge previews ignore unrelated base unsupported outcomes', async () => {
  const current = policyRule('db-global', {
    engineId: undefined,
    mode: undefined,
    resolution: undefined,
  });
  const harness = createMemoryHarness([current]);
  const marginPreview = await previewPricingPolicyChange(
    { operation: 'update', targetId: current.id, rule: { ...current, marginFlatCents: 1 } },
    harness.deps
  );
  const surchargePreview = await previewPricingPolicyChange(
    { operation: 'update', targetId: current.id, rule: { ...current, surchargeAudioPercent: 0.25 } },
    harness.deps
  );

  assert.ok(marginPreview.rows.length > 0);
  assert.ok(surchargePreview.rows.some((row) => row.scenarioId.startsWith('admin-surcharge:audio:')));
  assert.ok(marginPreview.warnings.some((warning) => warning.includes('Canonical facts are unavailable')));
});

test('integrated preview still blocks an explicitly requested non-authoritative surcharge dimension', async () => {
  const current = policyRule('db-kling');
  const harness = createMemoryHarness([current]);

  await assert.rejects(
    previewPricingPolicyChange(
      { operation: 'update', targetId: current.id, rule: { ...current, surchargeUpscalePercent: 0.6 } },
      harness.deps
    ),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'unsupported_scenario'
  );
});

test('database unavailability fails previews explicitly and does not fall back to versioned state', async () => {
  const harness = createMemoryHarness();
  harness.deps.loadOverrides = async () => ({ status: 'unavailable', rules: [], errorCode: 'pricing_rules_query_failed' });

  await assert.rejects(
    previewPricingPolicyChange({ operation: 'create', rule: policyRule('db-kling') }, harness.deps),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'database_unavailable'
  );
});

test('confirmation recomputes server state and rejects a stale fingerprint without side effects', async () => {
  const current = policyRule('db-kling');
  const harness = createMemoryHarness([current]);
  const proposal: PricingPolicyChangeProposal = {
    operation: 'update',
    targetId: current.id,
    rule: { ...current, marginFlatCents: 3 },
  };
  const preview = await previewPricingPolicyChange(proposal, harness.deps);
  harness.rules[0] = { ...harness.rules[0]!, marginPercent: 0.31 };

  await assert.rejects(
    confirmPricingPolicyChange(proposal, preview.previewFingerprint, actorId, harness.deps),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'preview_stale'
  );
  assert.equal(harness.persistActors.length, 0);
  assert.equal(harness.invalidateCalls, 0);
  assert.equal(harness.revalidateCalls, 0);
});

test('confirmation fingerprint becomes stale when another relevant database override changes', async () => {
  const engineRule = policyRule('db-kling-engine', { mode: undefined, resolution: undefined, marginFlatCents: 1 });
  const current = policyRule('db-kling');
  const harness = createMemoryHarness([engineRule, current]);
  const proposal: PricingPolicyChangeProposal = {
    operation: 'update',
    targetId: current.id,
    rule: { ...current, marginFlatCents: 3 },
  };
  const preview = await previewPricingPolicyChange(proposal, harness.deps);
  harness.rules[0] = { ...harness.rules[0]!, marginFlatCents: 2 };

  await assert.rejects(
    confirmPricingPolicyChange(proposal, preview.previewFingerprint, actorId, harness.deps),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'preview_stale'
  );
  assert.equal(harness.events.length, 0);
  assert.equal(harness.invalidateCalls, 0);
});

test('transaction-local preview check closes changes after outer recomputation without overwriting state', async () => {
  const current = policyRule('db-kling');
  const harness = createMemoryHarness([current]);
  const proposal: PricingPolicyChangeProposal = {
    operation: 'update',
    targetId: current.id,
    rule: { ...current, marginFlatCents: 3 },
  };
  const preview = await previewPricingPolicyChange(proposal, harness.deps);
  harness.transactionMutator = () => {
    harness.rules[0] = { ...harness.rules[0]!, marginPercent: 0.31 };
  };

  await assert.rejects(
    confirmPricingPolicyChange(proposal, preview.previewFingerprint, actorId, harness.deps),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'preview_stale'
  );
  assert.equal(harness.transactionLocalReads, 1);
  assert.equal(harness.rules[0]?.marginPercent, 0.31);
  assert.equal(harness.rules[0]?.marginFlatCents, 0);
  assert.equal(harness.events.length, 0);
  assert.equal(harness.invalidateCalls, 0);
});

test('confirmation commits one actor-owned event, preserves routing, then invalidates caches and paths', async () => {
  const current = { ...policyRule('db-kling'), vendorAccountId: 'acct-routing' };
  const harness = createMemoryHarness([current]);
  const proposal: PricingPolicyChangeProposal = {
    operation: 'update',
    targetId: current.id,
    rule: { ...current, marginFlatCents: 4 },
  };
  const preview = await previewPricingPolicyChange(proposal, harness.deps);
  const confirmation = await confirmPricingPolicyChange(
    proposal,
    preview.previewFingerprint,
    actorId,
    harness.deps
  );

  assert.equal(confirmation.event.actorId, actorId);
  assert.equal(confirmation.committed, true);
  assert.deepEqual(confirmation.operationalWarnings, []);
  assert.equal(confirmation.event.operation, 'update');
  assert.equal(
    confirmation.event.previewSummary.deltaCents,
    preview.rows.reduce((sum, row) => sum + row.deltaCents, 0)
  );
  assert.equal(
    confirmation.event.previewSummary.minimumDeltaCents,
    Math.min(...preview.rows.map((row) => row.deltaCents))
  );
  assert.equal(
    confirmation.event.previewSummary.maximumDeltaCents,
    Math.max(...preview.rows.map((row) => row.deltaCents))
  );
  assert.equal(harness.events.length, 1);
  assert.deepEqual(harness.persistActors, [actorId]);
  assert.equal(harness.rules[0]?.vendorAccountId, 'acct-routing');
  assert.deepEqual(harness.order, [
    'transaction:start',
    'rule:upsert',
    'event:insert',
    'transaction:commit',
    'cache:invalidate',
    'paths:revalidate',
  ]);
});

test('post-commit revalidation failure returns committed success with an explicit operational warning', async () => {
  const current = policyRule('db-kling');
  const harness = createMemoryHarness([current]);
  harness.failRevalidate = true;
  const proposal: PricingPolicyChangeProposal = {
    operation: 'update',
    targetId: current.id,
    rule: { ...current, marginFlatCents: 4 },
  };
  const preview = await previewPricingPolicyChange(proposal, harness.deps);

  const confirmation = await confirmPricingPolicyChange(
    proposal,
    preview.previewFingerprint,
    actorId,
    harness.deps
  );

  assert.equal(confirmation.committed, true);
  assert.deepEqual(confirmation.operationalWarnings, [
    { code: 'path_revalidation_failed', message: 'Pricing change committed; public path revalidation failed.' },
  ]);
  assert.equal(harness.rules[0]?.marginFlatCents, 4);
  assert.equal(harness.events.length, 1);
});

test('event persistence failure rolls back the rule and performs no post-commit invalidation', async () => {
  const current = policyRule('db-kling');
  const harness = createMemoryHarness([current]);
  const proposal: PricingPolicyChangeProposal = {
    operation: 'update',
    targetId: current.id,
    rule: { ...current, marginFlatCents: 8 },
  };
  const preview = await previewPricingPolicyChange(proposal, harness.deps);
  harness.failEventInsert = true;

  await assert.rejects(
    confirmPricingPolicyChange(proposal, preview.previewFingerprint, actorId, harness.deps),
    (error: unknown) => error instanceof PricingAdminError && error.code === 'persistence_failed'
  );
  assert.equal(harness.rules[0]?.marginFlatCents, 0);
  assert.equal(harness.events.length, 0);
  assert.equal(harness.invalidateCalls, 0);
  assert.equal(harness.revalidateCalls, 0);
  assert.equal(harness.order.at(-1), 'transaction:rollback');
});

test('inventory and history expose policy provenance, routing context, representative quotes, and last event', async () => {
  const current = { ...policyRule('db-kling'), vendorAccountId: 'acct-routing' };
  const event: PricingChangeEvent = {
    id: 'event-1',
    domain: 'policy_rule',
    operation: 'create',
    targetId: current.id,
    actorId,
    previousState: null,
    nextState: current,
    previewSummary: {},
    affectedScenarioIds: [],
    createdAt: '2026-07-13T00:00:00.000Z',
  };
  const harness = createMemoryHarness([current], [event]);

  const inventory = await loadPricingPolicyInventory(harness.deps);
  const history = await loadPricingPolicyHistory({ targetId: current.id }, harness.deps);
  const row = inventory.rows.find((candidate) => candidate.databaseOverride?.id === current.id);
  const versionedOnlyRow = inventory.rows.find((candidate) => candidate.selector.engineId === 'veo-3-1');

  assert.equal(inventory.databaseStatus, 'loaded');
  assert.ok(row?.effectiveProvenance);
  assert.equal(row?.versionedRule?.id, 'default');
  assert.equal(row?.routingContext?.vendorAccountId, 'acct-routing');
  assert.ok(row?.representativeQuotes.length);
  assert.ok(row?.representativeQuotes.some((quote) => quote.surface === 'billing'));
  assert.ok(row?.representativeQuotes.some((quote) => quote.surface !== 'billing'));
  assert.ok(row?.representativeQuotes.every((quote) => Number.isFinite(quote.vendorSubtotalCents)));
  assert.equal(row?.lastEvent?.id, event.id);
  assert.equal(versionedOnlyRow?.databaseOverride, null);
  assert.equal(versionedOnlyRow?.versionedRule?.id, 'default');
  assert.equal(versionedOnlyRow?.effectiveProvenance?.source, 'versioned');
  assert.deepEqual(history, [event]);
});

test('inventory scenario rows inherit the effective database override routing and event metadata', async () => {
  const engineRule = {
    ...policyRule('db-kling-engine', { mode: undefined, resolution: undefined }),
    vendorAccountId: 'acct-engine-routing',
  };
  const event: PricingChangeEvent = {
    id: 'event-engine',
    domain: 'policy_rule',
    operation: 'update',
    targetId: engineRule.id,
    actorId,
    previousState: null,
    nextState: engineRule,
    previewSummary: {},
    affectedScenarioIds: [],
    createdAt: '2026-07-13T00:00:00.000Z',
  };
  const harness = createMemoryHarness([engineRule], [event]);

  const inventory = await loadPricingPolicyInventory(harness.deps);
  const inherited = inventory.rows.find(
    (row) => row.selector.engineId === 'kling-3-pro' && row.selector.mode === 't2v' && row.selector.resolution === '1080p'
  );

  assert.equal(inherited?.databaseOverride?.id, engineRule.id);
  assert.equal(inherited?.routingContext?.vendorAccountId, 'acct-engine-routing');
  assert.equal(inherited?.lastEvent?.id, event.id);
});

test('inventory compares ByteDance billing scenarios with their actual execution route and independent supplier evidence', async () => {
  const inventory = await loadPricingPolicyInventory({ ...createMemoryHarness().deps,
    now: () => new Date('2026-10-01T12:00:00Z') });
  const rows = inventory.providerComparisons;
  assert.equal(inventory.rows.some((row) => row.selector.engineId === 'seedance-1-5-pro'), false);
  const seedance25 = rows.find((row) => row.engineId === 'seedance-2-5' && row.mode === 't2v');
  const seedream = rows.find((row) => row.engineId === 'seedream');

  assert.ok(seedance25);
  assert.equal(seedance25.brandId, 'bytedance');
  assert.equal(seedance25.executionProvider, 'byteplus_modelark');
  assert.equal(seedance25.supplierList.status, 'published_list_estimate');
  assert.ok((seedance25.supplierList.amountUsd ?? 0) > 0);
  assert.equal(seedance25.supplierEffective.amountUsd, seedance25.supplierList.amountUsd);
  assert.equal(seedance25.supplierEffective.contract?.discountPercent, 0);
  assert.equal(seedance25.supplierObserved.amountUsd, null);
  assert.equal(seedance25.customerQuote?.source, 'versioned');
  assert.ok((seedance25.customerQuote?.totalCents ?? 0) > 0);

  assert.equal(rows.some((row) => row.engineId === 'seedance-1-5-pro'), false);
  for (const engineId of ['seedance-2-0', 'seedance-2-0-fast', 'seedance-2-0-mini', 'seedance-2-5']) {
    const row = rows.find((candidate) => candidate.engineId === engineId && candidate.mode === 't2v');
    assert.ok(row, `${engineId} comparison row`);
    assert.equal(row.durationSec, 5, `${engineId} supported comparable duration`);
    assert.equal(row.resolution, '720p', `${engineId} comparable resolution`);
    assert.equal(row.audio, false, `${engineId} comparable silent quote`);
    assert.ok(row.customerQuote, `${engineId} canonical customer quote`);
  }
  assert.ok(seedream);
  assert.equal(seedream.durationSec, null);
  assert.equal(seedream.outputQuantity, 1);
  assert.match(formatProviderComparisonScenario(seedream), /1 image/);
  assert.doesNotMatch(formatProviderComparisonScenario(seedream), /\d+ s/);
  assert.equal(seedream.executionProvider, 'byteplus_modelark');
  assert.equal(seedream.supplierList.amountUsd, 0.035);
  assert.equal(seedream.supplierList.reason, null);
  const kling = rows.find((row) => row.engineId === 'kling-2-6-pro');
  assert.equal(kling?.supplierList.amountUsd, 0.35);
  assert.equal(kling?.supplierList.status, 'published_list_estimate');
  const banana = rows.find((row) => row.engineId === 'nano-banana');
  assert.equal(banana?.executionProvider, 'google_vertex_image');
});

test('an archived model database override remains out of the active price inventory', async () => {
  const legacy = policyRule('db-seedance-15-historical', {
    engineId: 'seedance-1-5-pro', mode: 't2v', resolution: '720p',
  });
  const inventory = await loadPricingPolicyInventory(createMemoryHarness([legacy]).deps);
  assert.equal(inventory.rows.some((row) => row.selector.engineId === legacy.engineId), false);
  assert.equal(inventory.providerComparisons.some((row) => row.engineId === legacy.engineId), false);
});

test('inventory supplier facts never reprice an effective database customer quote', async () => {
  const baseline = await loadPricingPolicyInventory(createMemoryHarness().deps);
  const override = policyRule('db-seedance-25', {
    engineId: 'seedance-2-5', mode: 't2v', resolution: '720p', marginFlatCents: 137,
  });
  const changed = await loadPricingPolicyInventory(createMemoryHarness([override]).deps);
  const current = changed.providerComparisons.find((row) =>
    row.engineId === 'seedance-2-5' && row.mode === 't2v' && row.resolution === '720p');
  const prior = baseline.providerComparisons.find((row) => row.scenarioId === current?.scenarioId);

  assert.ok(current?.customerQuote);
  assert.ok(prior?.customerQuote);
  assert.equal(current.customerQuote.source, 'database');
  assert.equal(current.customerQuote.ruleId, override.id);
  assert.equal(current.customerQuote.totalCents, prior.customerQuote.totalCents + 137);
  assert.equal(current.supplierList.amountUsd, prior.supplierList.amountUsd);
});

test('unavailable production overrides leave the customer side unknown', async () => {
  const harness = createMemoryHarness();
  const inventory = await loadPricingPolicyInventory({
    ...harness.deps,
    loadOverrides: async () => ({ status: 'unavailable' }),
  });
  const row = inventory.providerComparisons.find((candidate) => candidate.engineId === 'seedance-2-5');

  assert.equal(inventory.databaseStatus, 'unavailable');
  assert.equal(row?.customerQuote, null);
  assert.equal(row?.indicativeDifferenceVsListCents, null);
  assert.ok(inventory.warnings.some((warning) => warning.includes('customer quotes unavailable')));
});

test('inventory enriches a seeded versioned selector from its effective database global override', async () => {
  const dbGlobal = {
    ...policyRule('db-global', { engineId: undefined, mode: undefined, resolution: undefined }),
    vendorAccountId: 'acct-global-routing',
  };
  const event: PricingChangeEvent = {
    id: 'event-global',
    domain: 'policy_rule',
    operation: 'update',
    targetId: dbGlobal.id,
    actorId,
    previousState: null,
    nextState: dbGlobal,
    previewSummary: {},
    affectedScenarioIds: [],
    createdAt: '2026-07-13T00:00:00.000Z',
  };
  const harness = createMemoryHarness([dbGlobal], [event]);

  const inventory = await loadPricingPolicyInventory(harness.deps);
  const seededAudio = inventory.rows.find((row) => row.selector.engineId === 'audio-generation');

  assert.equal(seededAudio?.versionedRule?.id, 'audio-current');
  assert.equal(seededAudio?.databaseOverride?.id, dbGlobal.id);
  assert.equal(seededAudio?.effectiveProvenance?.sourceRuleId, dbGlobal.id);
  assert.equal(seededAudio?.routingContext?.vendorAccountId, 'acct-global-routing');
  assert.equal(seededAudio?.lastEvent?.id, event.id);
});

test('inventory finds a quiet target last event beyond 200 newer global events', async () => {
  const quietRule = policyRule('db-kling');
  const quietEvent: PricingChangeEvent = {
    id: 'event-quiet',
    domain: 'policy_rule',
    operation: 'create',
    targetId: quietRule.id,
    actorId,
    previousState: null,
    nextState: quietRule,
    previewSummary: {},
    affectedScenarioIds: [],
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const noisyEvents = Array.from({ length: 201 }, (_, index): PricingChangeEvent => ({
    ...quietEvent,
    id: `event-noisy-${index}`,
    targetId: `noisy-${index}`,
    createdAt: `2026-07-13T00:${String(index % 60).padStart(2, '0')}:00.000Z`,
  }));
  const harness = createMemoryHarness([quietRule], [...noisyEvents, quietEvent]);

  const inventory = await loadPricingPolicyInventory(harness.deps);
  const row = inventory.rows.find((candidate) => candidate.databaseOverride?.id === quietRule.id);

  assert.equal(row?.lastEvent?.id, quietEvent.id);
});

test('rollback uses direct event lookup beyond the 200-row history window and recreates only unrouted state', async () => {
  const deleted = policyRule('db-kling', { marginFlatCents: 2 });
  const source: PricingChangeEvent = {
    id: 'event-old-delete',
    domain: 'policy_rule',
    operation: 'delete',
    targetId: deleted.id,
    actorId,
    previousState: deleted,
    nextState: null,
    previewSummary: {},
    affectedScenarioIds: [],
    createdAt: '2026-01-01T00:00:00.000Z',
  };
  const newer = Array.from({ length: 201 }, (_, index): PricingChangeEvent => ({
    ...source,
    id: `event-newer-${index}`,
    targetId: `unrelated-${index}`,
    createdAt: `2026-07-13T00:${String(index % 60).padStart(2, '0')}:00.000Z`,
  }));
  const harness = createMemoryHarness([], [...newer, source]);
  const forged = {
    operation: 'rollback',
    targetId: source.targetId,
    eventId: source.id,
    vendorAccountId: 'client-routing-forgery',
  } as unknown as PricingPolicyChangeProposal;

  const preview = await previewPricingPolicyChange(forged, harness.deps);
  const confirmation = await confirmPricingPolicyChange(
    forged,
    preview.previewFingerprint,
    actorId,
    harness.deps
  );

  assert.equal(confirmation.event.operation, 'rollback');
  assert.equal(harness.rules[0]?.id, deleted.id);
  assert.equal(harness.rules[0]?.vendorAccountId, undefined);
});

test('pricing edits revalidate localized prices, examples, model pages and watch pages', () => {
  const paths: string[] = [];
  revalidatePricingChangeSurfaces(
    {
      domain: 'policy_rule',
      operation: 'update',
      targetId: 'db-kling',
      currentState: policyRule('db-kling'),
      proposedState: policyRule('db-kling', { marginFlatCents: 1 }),
      previewFingerprint: 'fingerprint',
      affectedScenarioIds: ['pricing-hub:kling-3-pro:default', 'model-page:kling-3-pro:decision'],
      affectedSurfaces: ['pricing-hub', 'model-page'],
      rows: [
        {
          scenarioId: 'model-page:kling-3-pro:decision',
          engineId: 'kling-3-pro',
          surface: 'model-page',
          currentTotalCents: 1,
          proposedTotalCents: 2,
          deltaCents: 1,
          deltaPercent: 1,
          currentProvenance: { source: 'versioned', matchedBy: 'global', sourceRuleId: 'default', compatibilityProfile: 'standard' },
          proposedProvenance: { source: 'database', matchedBy: 'precise', sourceRuleId: 'db-kling', compatibilityProfile: 'standard' },
          compatibilityProfile: 'standard',
        },
      ],
      warnings: [],
    },
    (path) => paths.push(path)
  );

  for (const expected of [
    '/', '/fr', '/es',
    '/examples', '/fr/galerie', '/es/galeria',
    '/pay-as-you-go-ai-video-generator', '/fr/pay-as-you-go-ai-video-generator', '/es/pay-as-you-go-ai-video-generator',
    '/models', '/fr/modeles', '/es/modelos',
    '/pricing',
    '/fr/tarifs',
    '/es/precios',
    '/models/kling-3-pro',
    '/fr/modeles/kling-3-pro',
    '/es/modelos/kling-3-pro',
    '/examples/[model]', '/fr/galerie/[model]', '/es/galeria/[model]', '/[locale]/video/[videoId]',
    '/models/video', '/models/image', '/ai-video-engines/[slug]', '/[locale]/ai-video-engines/[slug]',
  ]) assert.ok(paths.includes(expected), `Missing current-price invalidation: ${expected}`);
  assert.ok(paths.every((path) => !path.includes('/admin') && !path.includes('/blog') && !path.includes('/app')));
});
