import { isSeedance26EngineId } from '@/lib/seedance-model-variants';
import { MAGI_2_ID } from '@/lib/magi-2';
import { isHappyWanEngineId } from '@/lib/happywan';
import { isKlingImageV4EngineId } from '@/lib/image/kling-image-v4';
import { isNewSeedreamEngineId } from '@/lib/image/seedream-pricing';
import { isGptImage26EngineId } from '@/lib/image/gptImage26';
import { isKlingV4SubjectEngineId } from '@/lib/kling-v4-family';
import {
  quoteCanonicalPricing,
  resolvePricingPolicy,
  type CanonicalPricingQuote,
  type PricingPolicyRule,
  type ResolvedPricingPolicy,
} from '@maxvideoai/pricing';
import { listFalEngines } from '@/config/falEngines';
import { buildCanonicalPricingFacts } from '@/lib/pricing-audit/canonical-facts';
import { buildPricingAuditScenarios } from '@/lib/pricing-audit/scenarios';
import type { PricingAuditScenario, PricingAuditSurface } from '@/lib/pricing-audit/types';
import { getVersionedPricingPolicy, resolveLiveAudioPricingProfile } from '@/lib/pricing-policy-defaults';
import { LIVE_MEMBERSHIP_DISCOUNTS, LIVE_MEMBERSHIP_POLICY } from '@/lib/membership-policy';
import { NANO21_ENGINE_ID } from '@/lib/nano-banana-2-1';
import { NANO_BANANA_3_ENGINE_ID } from '@/lib/image/nano-banana-3';

import { PricingAdminError } from './errors';
import { buildLiveProductPolicyScenarios, buildLiveProductPolicyFacts } from './product-policy-scenarios';
import { isRecastPolicySelector, validateRecastPolicyRule } from './recast-policy';

export function hasDedicatedCustomerTariff(engineId: string): boolean {
  return isSeedance26EngineId(engineId) || engineId === MAGI_2_ID || isHappyWanEngineId(engineId) || engineId === 'seedance-2-5-flash'
    || isNewSeedreamEngineId(engineId) || [NANO21_ENGINE_ID, NANO_BANANA_3_ENGINE_ID].includes(engineId)
    || engineId === 'kling-v4-5-preview' || isKlingV4SubjectEngineId(engineId) || isGptImage26EngineId(engineId)
    || isKlingImageV4EngineId(engineId);
}

export type PricingScenarioSelector = Pick<PricingPolicyRule, 'engineId' | 'mode' | 'resolution'>;
export type PricingMembershipDiscountMap = Record<'member' | 'plus' | 'pro', number>;
export type RequestedPricingSurcharge = {
  kind: 'audio' | 'upscale';
  selector: PricingScenarioSelector;
};

export type AdminCanonicalScenarioQuote = CanonicalPricingQuote & {
  status: 'quoted';
  scenarioLabel?: string;
  surface: PricingAuditSurface;
  equivalenceKey?: string;
  surcharge?: 'audio' | 'upscale';
};

export type AdminUnsupportedScenarioOutcome = {
  status: 'unsupported';
  scenarioId: string;
  engineId: string;
  surface: PricingAuditSurface;
  reason: 'canonical_facts_unavailable' | 'surcharge_policy_not_authoritative' | 'product_policy_not_authoritative';
  warning: string;
  policyProvenance: CanonicalPricingQuote['policyProvenance'];
  surcharge?: 'audio' | 'upscale';
};

export type AdminCanonicalScenarioOutcome = AdminCanonicalScenarioQuote | AdminUnsupportedScenarioOutcome;

export type PricingChangePreviewRow = {
  scenarioId: string;
  scenarioLabel?: string;
  engineId: string;
  surface: PricingAuditSurface;
  currentTotalCents: number | null;
  proposedTotalCents: number;
  deltaCents: number | null;
  deltaPercent: number | null;
  currentProvenance: CanonicalPricingQuote['policyProvenance'] | null;
  proposedProvenance: CanonicalPricingQuote['policyProvenance'];
  compatibilityProfile: string;
};

const falEntries = listFalEngines();
const pricingEntriesById = new Map(falEntries.map((entry) => [entry.id, entry]));
const engineCapabilitiesById = new Map(
  falEntries.flatMap((entry) => [
    [entry.id, entry.engine] as const,
    [entry.engine.id, entry.engine] as const,
  ])
);

function isActivePricingScenario(scenario: PricingAuditScenario): boolean {
  return pricingEntriesById.get(scenario.engineId)?.surfaces.pricing.includeInEstimator !== false;
}

function scenarioMatchesSelector(scenario: PricingAuditScenario, selector: PricingScenarioSelector): boolean {
  return (
    (!selector.engineId || scenario.engineId === selector.engineId) &&
    (!selector.mode || scenario.mode === selector.mode) &&
    (!selector.resolution || scenario.resolution === selector.resolution)
  );
}

function resolveScenarioSurcharge(scenario: PricingAuditScenario): 'audio' | 'upscale' | undefined {
  if (scenario.input.requestedSurcharge === 'audio' || scenario.input.requestedSurcharge === 'upscale') {
    return scenario.input.requestedSurcharge;
  }
  if (scenario.input.audio === true) return 'audio';
  if (scenario.engineId === 'upscale' || scenario.input.product === 'upscale') return 'upscale';
  return undefined;
}

function buildRequestedSurchargeScenario(
  scenarios: PricingAuditScenario[],
  request: RequestedPricingSurcharge
): PricingAuditScenario {
  const matching = request.selector.engineId
    ? scenarios.filter((scenario) => scenarioMatchesSelector(scenario, request.selector))
    : [];
  const representative =
    matching.find((scenario) => scenario.surface === 'billing' && scenario.membershipTier === 'member') ??
    matching.find((scenario) => scenario.surface === 'estimator' && scenario.membershipTier === 'member') ??
    matching[0];
  const engineId = request.selector.engineId ?? representative?.engineId ?? '*';
  const mode = request.selector.mode ?? representative?.mode;
  const resolution = request.selector.resolution ?? representative?.resolution;
  return {
    id: `admin-surcharge:${request.kind}:${engineId}:${mode ?? 'default'}:${resolution ?? 'default'}`,
    surface: 'billing',
    engineId,
    ...(mode ? { mode } : {}),
    ...(resolution ? { resolution } : {}),
    ...(representative?.durationSec != null ? { durationSec: representative.durationSec } : {}),
    membershipTier: 'member',
    ...(representative?.compatibilityProfile
      ? { compatibilityProfile: representative.compatibilityProfile }
      : {}),
    input: {
      ...(representative?.input ?? {}),
      requestedSurcharge: request.kind,
      requestedSurchargeAuthoritative: Boolean(representative),
    },
  };
}

function resolveCompatibilityProfileId(
  scenario: PricingAuditScenario,
  policy: ResolvedPricingPolicy
): string {
  if (scenario.surface === 'billing' || scenario.surface === 'audio') {
    return policy.rule.compatibilityProfile ?? scenario.compatibilityProfile ?? 'standard';
  }
  return scenario.compatibilityProfile ?? policy.rule.compatibilityProfile ?? 'standard';
}

function resolveScenarioPolicy(
  scenario: PricingAuditScenario,
  databaseRules: PricingPolicyRule[],
  versionedRules: PricingPolicyRule[] = getVersionedPricingPolicy().rules
): ResolvedPricingPolicy {
  return resolvePricingPolicy({
    scenario: {
      engineId: scenario.engineId,
      ...(scenario.mode ? { mode: scenario.mode } : {}),
      ...(scenario.resolution ? { resolution: scenario.resolution } : {}),
    },
    databaseRules,
    versionedRules,
  });
}

export function selectAffectedPricingScenarios(selector: PricingScenarioSelector): PricingAuditScenario[] {
  return [...buildPricingAuditScenarios().filter((scenario) => scenario.surface !== 'audio'), ...buildLiveProductPolicyScenarios()].filter((scenario) =>
    isActivePricingScenario(scenario) && scenarioMatchesSelector(scenario, selector));
}

export function resolveCanonicalAdminScenarioPolicy(input: {
  databaseRules: PricingPolicyRule[];
  scenario: PricingAuditScenario;
}): ResolvedPricingPolicy {
  return resolveScenarioPolicy(input.scenario, input.databaseRules);
}

type QuoteCanonicalScenariosInput = {
  databaseRules: PricingPolicyRule[];
  scenarios?: PricingAuditScenario[];
  membershipDiscounts?: Partial<PricingMembershipDiscountMap>;
  requestedSurcharges?: RequestedPricingSurcharge[];
};

const HISTORICAL_MEMBERSHIP_DISCOUNTS: PricingMembershipDiscountMap = {
  member: 0,
  plus: 0.05,
  pro: 0.1,
};

function quoteCanonicalScenarios(
  input: QuoteCanonicalScenariosInput,
  projection: 'live' | 'historical',
): AdminCanonicalScenarioOutcome[] {
  const policyDocument = getVersionedPricingPolicy();
  const profiles = new Map(policyDocument.compatibilityProfiles.map((profile) => [profile.id, profile]));
  const membershipDiscounts = projection === 'live' ? LIVE_MEMBERSHIP_DISCOUNTS : HISTORICAL_MEMBERSHIP_DISCOUNTS;
  const scenarios = input.scenarios ?? (projection === 'historical' ? buildPricingAuditScenarios() : selectAffectedPricingScenarios({}));
  const projectionScenarios = [
    ...scenarios,
    ...(input.requestedSurcharges ?? []).map((request) => buildRequestedSurchargeScenario(scenarios, request)),
  ];

  return projectionScenarios
    .map((scenario): AdminCanonicalScenarioOutcome => {
      // Frozen audit reproduction keeps the former Audio policy; active quotes and admin previews use the current rule.
      const versionedRules = projection === 'historical'
        ? policyDocument.rules.map(rule => rule.engineId === 'audio-generation' ? { ...rule, marginPercent: 1.5, compatibilityProfile: 'audio-current' } : rule)
        : policyDocument.rules;
      const policy = resolveScenarioPolicy(scenario, input.databaseRules, versionedRules);
      const profileId = projection === 'live' && scenario.engineId === 'audio-generation'
        ? resolveLiveAudioPricingProfile(policy.rule)
        : resolveCompatibilityProfileId(scenario, policy);
      const compatibilityProfile = profiles.get(profileId);
      if (!compatibilityProfile) {
        throw new PricingAdminError(
          'unknown_compatibility_profile',
          `Missing pricing compatibility profile ${profileId}`
        );
      }
      const surcharge = resolveScenarioSurcharge(scenario);
      if (projection === 'live' && scenario.input.adminProduct === 'recast') {
        let qualified = policy.source === 'database' && isRecastPolicySelector(policy.rule);
        try { validateRecastPolicyRule(policy.rule as unknown as Record<string, unknown>); } catch { qualified = false; }
        if (!qualified) return { status: 'unsupported', scenarioId: scenario.id, engineId: scenario.engineId, surface: scenario.surface,
          reason: 'product_policy_not_authoritative', warning: 'Recast requires an exact scoped supplier-cost pricing rule; its current price is unavailable.',
          policyProvenance: { source: policy.source, matchedBy: policy.matchedBy, sourceRuleId: policy.sourceRuleId, compatibilityProfile: profileId } };
      }
      if (scenario.engineId === 'kling-v4-5-preview' || scenario.engineId === MAGI_2_ID || isHappyWanEngineId(scenario.engineId)) {
        return { status: 'unsupported', scenarioId: scenario.id, engineId: scenario.engineId, surface: scenario.surface,
          reason: 'product_policy_not_authoritative',
          warning: scenario.engineId === 'kling-v4-5-preview' ? 'Kling 4.5 Preview uses approved customer tariffs for the selected mode, resolution and duration.'
            : scenario.engineId === MAGI_2_ID ? 'MAGI-2 requires an active customer tariff for the selected settings.'
            : 'HappyWan uses active customer rates per output and input second.',
          policyProvenance: { source: policy.source, matchedBy: policy.matchedBy, sourceRuleId: policy.sourceRuleId, compatibilityProfile: profileId } };
      }
      if (hasDedicatedCustomerTariff(scenario.engineId)) {
        return { status: 'unsupported', scenarioId: scenario.id, engineId: scenario.engineId, surface: scenario.surface,
          reason: 'product_policy_not_authoritative',
          warning: isSeedance26EngineId(scenario.engineId) ? 'Seedance 2.6 requires an approved exact customer tariff.' : isKlingImageV4EngineId(scenario.engineId) ? 'Kling Image 4.0 requires an approved exact customer tariff.' : scenario.engineId === 'seedance-2-5-flash' ? 'Seedance 2.5 Flash requires approved customer tariffs; legacy percentage-policy previews cannot reprice it.' : isNewSeedreamEngineId(scenario.engineId) ? 'Seedream 5.5 and Flash use versioned per-image customer tariffs; percentage-policy previews cannot reprice them.' : isGptImage26EngineId(scenario.engineId) ? 'GPT Image 2.6 requires reviewed customer tariffs; supplier input costs remain unqualified.' : isKlingV4SubjectEngineId(scenario.engineId)
            ? 'Kling 4 uses approved customer tariffs; legacy percentage-policy previews cannot reprice it.'
            : 'Nano Banana 2.1 uses its fixed per-image customer tariff; percentage-policy previews cannot reprice it.',
          policyProvenance: { source: policy.source, matchedBy: policy.matchedBy, sourceRuleId: policy.sourceRuleId, compatibilityProfile: profileId } };
      }
      if (projection === 'live' && scenario.input.adminProduct === 'finishing' && policy.rule.engineId !== 'toolbox-finishing') {
        return { status: 'unsupported', scenarioId: scenario.id, engineId: scenario.engineId, surface: scenario.surface,
          reason: 'product_policy_not_authoritative', warning: 'Finishing tools require an effective tool-specific pricing policy.',
          policyProvenance: { source: policy.source, matchedBy: policy.matchedBy, sourceRuleId: policy.sourceRuleId, compatibilityProfile: profileId } };
      }
      const requestedSurcharge =
        scenario.input.requestedSurcharge === 'audio' || scenario.input.requestedSurcharge === 'upscale'
          ? scenario.input.requestedSurcharge
          : undefined;
      const capabilities = engineCapabilitiesById.get(scenario.engineId);
      const requestedSurchargeIsAuthoritative =
        scenario.input.requestedSurchargeAuthoritative === true &&
        (requestedSurcharge === 'audio'
          ? capabilities?.audio === true
          : requestedSurcharge === 'upscale'
            ? capabilities?.upscale4k === true
            : true);
      if (requestedSurcharge && !requestedSurchargeIsAuthoritative) {
        return {
          status: 'unsupported',
          scenarioId: scenario.id,
          engineId: scenario.engineId,
          surface: scenario.surface,
          reason: 'surcharge_policy_not_authoritative',
          warning: `No authoritative policy scenario exists for ${requestedSurcharge} surcharge impact.`,
          policyProvenance: {
            source: policy.source,
            matchedBy: policy.matchedBy,
            sourceRuleId: policy.sourceRuleId,
            compatibilityProfile: profileId,
          },
          surcharge: requestedSurcharge,
        };
      }
      if (surcharge === 'upscale' && scenario.surface === 'tool') {
        return {
          status: 'unsupported',
          scenarioId: scenario.id,
          engineId: scenario.engineId,
          surface: scenario.surface,
          reason: 'surcharge_policy_not_authoritative',
          warning: 'No authoritative policy scenario exists for upscale surcharge impact.',
          policyProvenance: {
            source: policy.source,
            matchedBy: policy.matchedBy,
            sourceRuleId: policy.sourceRuleId,
            compatibilityProfile: profileId,
          },
          surcharge,
        };
      }
      const facts = projection === 'live' && scenario.input.adminProduct
        ? buildLiveProductPolicyFacts(scenario) : buildCanonicalPricingFacts(scenario, projection === 'historical');
      if (!facts) {
        return {
          status: 'unsupported',
          scenarioId: scenario.id,
          engineId: scenario.engineId,
          surface: scenario.surface,
          reason: 'canonical_facts_unavailable',
          warning: surcharge
            ? `Canonical facts are unavailable; ${surcharge} surcharge impact cannot be quoted.`
            : 'Canonical facts are unavailable for this pricing scenario.',
          policyProvenance: {
            source: policy.source,
            matchedBy: policy.matchedBy,
            sourceRuleId: policy.sourceRuleId,
            compatibilityProfile: profileId,
          },
          ...(surcharge ? { surcharge } : {}),
        };
      }
      const membershipTier = projection === 'live'
        ? LIVE_MEMBERSHIP_POLICY.tier
        : scenario.membershipTier ?? 'member';
      const quote = quoteCanonicalPricing({
        facts,
        scenario: {
          id: scenario.id,
          engineId: scenario.engineId,
          ...(scenario.mode ? { mode: scenario.mode } : {}),
          ...(scenario.resolution ? { resolution: scenario.resolution } : {}),
          membershipTier,
          discountPercent: membershipDiscounts[membershipTier],
          ...(surcharge ? { surcharge } : {}),
        },
        policy,
        compatibilityProfile,
      });
      return {
        ...quote,
        status: 'quoted',
        surface: scenario.surface,
        ...(typeof scenario.input.scenarioLabel === 'string' ? { scenarioLabel: scenario.input.scenarioLabel } : {}),
        ...(scenario.equivalenceKey ? { equivalenceKey: scenario.equivalenceKey } : {}),
        ...(surcharge ? { surcharge } : {}),
      };
    })
    .sort((left, right) => left.scenarioId.localeCompare(right.scenarioId));
}

/** Active inventory and mutation previews always use the retired live membership policy. */
export function quoteCanonicalAdminScenarios(input: QuoteCanonicalScenariosInput): AdminCanonicalScenarioOutcome[] {
  return quoteCanonicalScenarios(input, 'live');
}

/** Frozen pre-retirement audit reproduction only; never use for an active quote or preview. */
export function quoteHistoricalCanonicalAuditScenarios(
  input: Omit<QuoteCanonicalScenariosInput, 'membershipDiscounts'>,
): AdminCanonicalScenarioOutcome[] {
  return quoteCanonicalScenarios(input, 'historical');
}

function quotesDiffer(current: AdminCanonicalScenarioQuote, proposed: AdminCanonicalScenarioQuote): boolean {
  return (
    current.customerTotalCents !== proposed.customerTotalCents ||
    current.vendorSubtotalCents !== proposed.vendorSubtotalCents ||
    current.marginCents !== proposed.marginCents ||
    current.surchargeCents !== proposed.surchargeCents ||
    current.discountCents !== proposed.discountCents ||
    JSON.stringify(current.policyProvenance) !== JSON.stringify(proposed.policyProvenance)
  );
}

function indexQuotes(
  outcomes: AdminCanonicalScenarioOutcome[],
  label: string
): Map<string, AdminCanonicalScenarioQuote> {
  const byId = new Map<string, AdminCanonicalScenarioQuote>();
  for (const outcome of outcomes) {
    if (outcome.status === 'unsupported') {
      throw new PricingAdminError('unsupported_scenario', outcome.warning);
    }
    if (byId.has(outcome.scenarioId)) {
      throw new PricingAdminError('invalid_payload', `Duplicate ${label} scenario quote ${outcome.scenarioId}`);
    }
    byId.set(outcome.scenarioId, outcome);
  }
  return byId;
}

export function compareCanonicalAdminScenarios(
  current: AdminCanonicalScenarioOutcome[],
  proposed: AdminCanonicalScenarioOutcome[]
): PricingChangePreviewRow[] {
  const currentById = indexQuotes(current, 'current');
  const proposedById = indexQuotes(proposed, 'proposed');
  const scenarioIds = [...new Set([...currentById.keys(), ...proposedById.keys()])].sort((left, right) =>
    left.localeCompare(right)
  );

  return scenarioIds.flatMap((scenarioId): PricingChangePreviewRow[] => {
    const currentQuote = currentById.get(scenarioId);
    const proposedQuote = proposedById.get(scenarioId);
    if (!currentQuote || !proposedQuote) {
      throw new PricingAdminError('invalid_payload', `Current and proposed quotes differ for scenario ${scenarioId}`);
    }
    if (!quotesDiffer(currentQuote, proposedQuote)) return [];
    const deltaCents = proposedQuote.customerTotalCents - currentQuote.customerTotalCents;
    return [
      {
        scenarioId,
        ...(proposedQuote.scenarioLabel ? { scenarioLabel: proposedQuote.scenarioLabel } : {}),
        engineId: proposedQuote.engineId,
        surface: proposedQuote.surface,
        currentTotalCents: currentQuote.customerTotalCents,
        proposedTotalCents: proposedQuote.customerTotalCents,
        deltaCents,
        deltaPercent: currentQuote.customerTotalCents === 0 ? null : deltaCents / currentQuote.customerTotalCents,
        currentProvenance: { ...currentQuote.policyProvenance },
        proposedProvenance: { ...proposedQuote.policyProvenance },
        compatibilityProfile: proposedQuote.policyProvenance.compatibilityProfile,
      },
    ];
  });
}
