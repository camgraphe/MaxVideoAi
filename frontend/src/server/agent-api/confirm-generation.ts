import { requireAgentReferenceRights } from './reference-rights';
import { usesReferenceMedia } from '@/lib/reference-rights';
import { generationClaimPlatform } from './native-generation-platform';
import type { QuoteClaimDependencies } from './quote-repository';
import { resolveCanonicalFluxLineage } from './generation-flux-lineage';
import { fluxDraftQuoteBinding } from '@/server/flux-draft-cache';
import { resolveCanonicalLumaLineage, lumaLineageQuoteBinding } from './generation-luma-lineage';
import { generationOperationQuoteBinding } from './generation-operation-facts';
import { seedanceWorkflowCandidate } from './seedance-workflow-capabilities';
import { resolveAgentSeedanceWorkflow, assertSeedanceWorkflowQuoteBinding, seedanceWorkflowQuoteBinding } from './seedance-workflow';
import type { PreparedSeedanceWorkflow } from '@/server/seedance-workflow-request';
import type { SeedanceWorkflowMediaFacts } from '@/server/seedance-workflow-facts';
import mcpPublication from '@/config/mcp-publication.json';
import { withDbTransaction, type TransactionQueryExecutor } from '@/lib/db';
import { retireMembershipPricing } from '@/lib/membership-policy';
import { getActiveAccountRestrictionInExecutor } from '@/server/fraud-cleanup';
import {
  getGenerationStatus,
  type AgentGenerationStatus,
} from '@/server/generations/generation-status';
import { getUserMembershipStatus, type MembershipPricingContext } from '@/server/membership/user-membership-status';

import { computeGenerationCatalogRevision } from './catalog-revision';
import { AgentApiError, withMediaNeutralReferenceMessage } from './errors';
import {
  GenerationCapabilityError,
  validateCanonicalGenerationCapabilities,
} from './generation-capability-validation';
import { hashCanonicalGenerationRequest, stableJson } from './generation-normalization';
import {
  buildAgentGenerationRecovery,
  type AgentGenerationRecovery,
} from './generation-status';
import {
  assertCanonicalTrialRequest,
  isValidConfirmationMembership,
  requireTrialPrincipal,
  requireTrialRiskRequestContext,
  reserveIncludedTrialConfirmation,
  trialNotEligible,
} from './included-trial-confirmation';
import {
  priceCanonicalGenerationInExecutor,
  type GenerationPricingResult,
} from './generation-pricing';
import type { AgentPublicGenerationEngine } from './model-catalog';
import { listPublicAgentGenerationEnginesInExecutor } from './model-catalog';
import {
  reserveIncludedTrialGenerationInitialJob,
  reservePaidGenerationInitialJob,
  submitReservedIncludedTrialGeneration,
  submitReservedPaidGeneration,
  type IncludedTrialGenerationProviderOutcome,
  type IncludedTrialGenerationReservation,
  type PaidGenerationProviderOutcome,
  type PaidGenerationReservation,
} from './paid-generation-execution';
import { buildGenerationPricingSnapshot, type TrialRiskRequestContext } from './prepare-generation';
import type { AgentPrincipal } from './principal';
import { requireGenerationActor, requireOAuthGenerationActor, quoteMatchesActor, bindStudioReferenceSnapshot, type GenerationActor } from './generation-actor';
import {
  claimPreparedQuote,
  lockOwnedQuote,
  markQuoteAccepted,
  markQuoteExpired,
  markQuoteFailed,
  type LockedOwnedQuote,
  type McpGenerationQuote,
  type OwnedQuoteInput,
  type OwnedQuoteJobInput,
} from './quote-repository';
import { resolveOwnedReferenceAssetForActor } from './reference-assets';
import {
  assertDistinctGenerationFrames,
  assertGenerationReferenceUrls,
  resolveGenerationReferencesForActor,
} from './resolve-generation-references';
import type { ResolvedReference } from './reference-types';
import {
  checkMcpConfirmationSpendingLimits,
  MCP_SPENDING_APPROVAL_PATH,
  type McpSpendingDecision,
} from './spending-limits';
import { isTrialEligibilityEnabled } from './trial-eligibility';
import {
  lockReservableEntitlement,
  reserveEntitlement,
  type LockedReservableEntitlement,
  type TrialEntitlement,
} from './trial-entitlement-repository';
import { acceptTrialRisk, type TrialRiskDecision, type TrialRiskInput } from './trial-risk';
import { applyTrialJobOutcome } from './trial-outcomes';
import {
  resolveAgentGenerationRequestExecutability,
  type AgentGenerationExecutabilityDecision,
} from '../agent-runtime/model-executability';

import { ImageQueueFull, requestImageSlot, runWithImageQueue, type ImageTicket, type ImageWait } from '../images/image-dispatch-queue';

export type ConfirmGenerationInput = {
  quoteId: string;
  confirmed: true;
};

type ExecutorDependencies = { executor: TransactionQueryExecutor };
type SpendingDependencies = ExecutorDependencies;
type AccountRestriction = Awaited<ReturnType<typeof getActiveAccountRestrictionInExecutor>>;

export type ConfirmGenerationDependencies = {
  requestImageSlot?: typeof requestImageSlot;
  requireReferenceRights?: typeof requireAgentReferenceRights;
  paidGenerationEnabled(): boolean;
  trialGenerationEnabled(): boolean;
  trialRiskContext: TrialRiskRequestContext;
  withTransaction<TResult>(
    callback: (executor: TransactionQueryExecutor) => Promise<TResult>,
  ): Promise<TResult>;
  lockOwnedQuote(input: OwnedQuoteInput, dependencies: ExecutorDependencies): Promise<LockedOwnedQuote | null>;
  markQuoteExpired(
    input: OwnedQuoteInput,
    dependencies: ExecutorDependencies & { expiredAt: Date },
  ): Promise<McpGenerationQuote | null>;
  getAccountRestriction(userId: string, dependencies: ExecutorDependencies): Promise<AccountRestriction>;
  listPublicEngines(dependencies: ExecutorDependencies): Promise<AgentPublicGenerationEngine[]>;
  resolveMembershipPricing(
    userId: string,
    dependencies: ExecutorDependencies,
  ): Promise<MembershipPricingContext>;
  priceGeneration(
    request: McpGenerationQuote['request'],
    membershipTier: MembershipPricingContext['tier'],
    dependencies: ExecutorDependencies & {
      candidate: AgentPublicGenerationEngine;
      resolvedReferences?: readonly ResolvedReference[];
      seedanceFinalFacts?: SeedanceWorkflowMediaFacts;
    fluxDraftSource?: import('@/server/flux-draft-cache').QualifiedFluxDraftSource;
    },
  ): Promise<GenerationPricingResult>;
  checkSpendingLimits(
    input: { userId: string; priceCents: number; currency: string },
    dependencies: SpendingDependencies,
  ): Promise<McpSpendingDecision>;
  acceptTrialRisk(
    input: TrialRiskInput,
    dependencies: ExecutorDependencies,
  ): Promise<TrialRiskDecision>;
  lockReservableEntitlement(
    input: { userId: string },
    dependencies: ExecutorDependencies,
  ): Promise<LockedReservableEntitlement | null>;
  reserveEntitlement(
    input: {
      lockedEntitlement: LockedReservableEntitlement;
      quoteId: string;
      jobId: string;
      reasonCode: string;
    },
    dependencies: ExecutorDependencies,
  ): Promise<TrialEntitlement | null>;
  reserveInitialJob(
    input: {
      quote: McpGenerationQuote;
      candidate: AgentPublicGenerationEngine;
      pricingSnapshot: Record<string, unknown>;
      resolvedReferences?: ResolvedReference[];
      seedanceWorkflow?: PreparedSeedanceWorkflow;
    },
    dependencies: ExecutorDependencies,
  ): Promise<PaidGenerationReservation>;
  reserveTrialInitialJob(
    input: {
      quote: McpGenerationQuote;
      candidate: AgentPublicGenerationEngine;
      pricingSnapshot: Record<string, unknown>;
    },
    dependencies: ExecutorDependencies,
  ): Promise<IncludedTrialGenerationReservation>;
  claimPreparedQuote(
    input: OwnedQuoteJobInput,
    dependencies: QuoteClaimDependencies,
  ): Promise<McpGenerationQuote | null>;
  submitPaidGeneration(execution: PaidGenerationReservation['execution']): Promise<PaidGenerationProviderOutcome>;
  submitTrialGeneration(
    execution: IncludedTrialGenerationReservation['execution'],
  ): Promise<IncludedTrialGenerationProviderOutcome>;
  applyTrialJobOutcome: typeof applyTrialJobOutcome;
  markQuoteAccepted(input: OwnedQuoteJobInput): Promise<McpGenerationQuote | null>;
  markQuoteFailed(input: OwnedQuoteJobInput): Promise<McpGenerationQuote | null>;
  readGenerationStatus(input: { userId: string; jobId: string }): Promise<AgentGenerationStatus | null>;
  resolveGenerationReferences?(
    request: McpGenerationQuote['request'],
    principal: GenerationActor,
    dependencies: ExecutorDependencies,
  ): Promise<ResolvedReference[]>;
  resolveRequestExecutability?(
    request: McpGenerationQuote['request'],
    candidate: AgentPublicGenerationEngine,
    resolvedReferences: readonly ResolvedReference[],
  ): AgentGenerationExecutabilityDecision;
  accountUrl: string;
};

const defaultDependencies: Omit<ConfirmGenerationDependencies, 'trialRiskContext'> = {
  requestImageSlot,
  paidGenerationEnabled: () => false,
  trialGenerationEnabled: () => isTrialEligibilityEnabled(
    mcpPublication.trial,
    process.env.MCP_TRIAL_ENABLED,
  ),
  withTransaction: (callback) => withDbTransaction((executor) => callback(executor)),
  lockOwnedQuote,
  markQuoteExpired,
  getAccountRestriction: (userId, { executor }) =>
    getActiveAccountRestrictionInExecutor(userId, executor),
  listPublicEngines: ({ executor }) => listPublicAgentGenerationEnginesInExecutor(executor),
  resolveMembershipPricing: async (userId, { executor }) => (
    await getUserMembershipStatus(userId, {
      executor,
    })
  ).pricing,
  priceGeneration: (request, membershipTier, dependencies) =>
    priceCanonicalGenerationInExecutor(request, membershipTier, dependencies),
  checkSpendingLimits: checkMcpConfirmationSpendingLimits,
  acceptTrialRisk: (input, { executor }) => acceptTrialRisk(input, { executor }),
  lockReservableEntitlement,
  reserveEntitlement,
  reserveInitialJob: reservePaidGenerationInitialJob,
  reserveTrialInitialJob: reserveIncludedTrialGenerationInitialJob,
  claimPreparedQuote,
  submitPaidGeneration: submitReservedPaidGeneration,
  submitTrialGeneration: submitReservedIncludedTrialGeneration,
  applyTrialJobOutcome,
  markQuoteAccepted,
  markQuoteFailed,
  readGenerationStatus: ({ userId, jobId }) => getGenerationStatus({ userId, jobId }),
  resolveGenerationReferences: (request, principal, { executor }) =>
    resolveGenerationReferencesForActor(request, principal, {
      resolveOwnedReferenceAsset: (currentPrincipal, assetId) =>
        resolveOwnedReferenceAssetForActor(currentPrincipal, assetId, { executor }),
    }),
  resolveRequestExecutability: (request, candidate, resolvedReferences) =>
    resolveAgentGenerationRequestExecutability(
      request,
      candidate.engine,
      resolvedReferences,
    ),
  accountUrl: 'https://maxvideoai.com/account/connections',
};

const INPUT_KEYS = new Set(['quoteId', 'confirmed']);
const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

function isRecord(value: unknown): value is Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function assertInput(value: unknown): asserts value is ConfirmGenerationInput {
  if (!isRecord(value)) throw new AgentApiError('PARAMETER_INVALID', 'The confirmation request is invalid.');
  const keys = Reflect.ownKeys(value);
  if (
    keys.length !== INPUT_KEYS.size
    || keys.some((key) => typeof key !== 'string' || !INPUT_KEYS.has(key))
    || value.confirmed !== true
    || typeof value.quoteId !== 'string'
    || !UUID_V4_PATTERN.test(value.quoteId)
  ) {
    throw new AgentApiError('PARAMETER_INVALID', 'The confirmation request is invalid.');
  }
  for (const key of INPUT_KEYS) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !descriptor.enumerable || !('value' in descriptor)) {
      throw new AgentApiError('PARAMETER_INVALID', 'The confirmation request is invalid.');
    }
  }
}


function staleQuote(): never {
  throw new AgentApiError(
    'QUOTE_EXPIRED',
    'This quote is no longer current. Prepare the generation again before confirming.',
  );
}

function stableConfirmationPricingSnapshot(snapshot: Record<string, unknown>): string {
  const membership = snapshot.membership;
  if (!isRecord(membership)) return stableJson(snapshot);
  const priceRelevantMembership = Object.fromEntries(
    Object.entries(membership).filter(([key]) => key !== 'spent30Cents'),
  );
  return stableJson({
    ...snapshot,
    membership: priceRelevantMembership,
  });
}

function spendingError(dependencies: ConfirmGenerationDependencies): AgentApiError {
  let url: string;
  try {
    url = new URL(MCP_SPENDING_APPROVAL_PATH, dependencies.accountUrl).toString();
  } catch {
    throw new AgentApiError('INTERNAL_ERROR', 'The spending approval handoff is unavailable.');
  }
  return new AgentApiError(
    'SPENDING_LIMIT_EXCEEDED',
    'This generation is above the spending controls configured in MaxVideoAI.',
    false,
    { type: 'open_url', url },
  );
}

type TransactionResult =
  | { kind: 'expired' }
  | { kind: 'repeat'; jobId: string }
  | { kind: 'created_paid'; reservation: PaidGenerationReservation }
  | { kind: 'created_trial'; reservation: IncludedTrialGenerationReservation };

async function confirmationTransaction(
  input: ConfirmGenerationInput,
  principal: GenerationActor,
  dependencies: ConfirmGenerationDependencies,
  ticket: ImageTicket,
): Promise<TransactionResult | ImageWait> {
  return dependencies.withTransaction(async (executor) => {
    const owner = {
      quoteId: input.quoteId,
      userId: principal.userId,
      oauthClientId: principal.clientId,
    };
    const locked = await dependencies.lockOwnedQuote(owner, { executor });
    if (!locked) staleQuote();
    const { quote, databaseNow } = locked;
    if (!quoteMatchesActor(quote, principal)) staleQuote();

    if (quote.state === 'claimed' || quote.state === 'accepted' || quote.state === 'failed') {
      if (!quote.jobId) staleQuote();
      return { kind: 'repeat', jobId: quote.jobId };
    }
    if (quote.state === 'expired') return { kind: 'expired' };
    if (quote.state !== 'prepared') staleQuote();
    if (quote.expiresAt <= databaseNow) {
      await dependencies.markQuoteExpired(owner, { executor, expiredAt: databaseNow });
      return { kind: 'expired' };
    }

    const includedTrial = quote.fundingMode === 'trial';
    if (includedTrial) {
      if (!dependencies.trialGenerationEnabled()) trialNotEligible();
      if (principal.authMethod !== 'oauth') staleQuote();
      requireTrialPrincipal(principal);
    } else if (!dependencies.paidGenerationEnabled()) {
      throw new AgentApiError('ENGINE_UNAVAILABLE', 'Paid generation is not available.');
    }

    if (await dependencies.getAccountRestriction(principal.userId, { executor })) {
      throw new AgentApiError(
        'ACCOUNT_RESTRICTED',
        'This account is temporarily restricted. Open MaxVideoAI for help.',
      );
    }
    if (hashCanonicalGenerationRequest(quote.request) !== quote.requestHash) {
      if (includedTrial) trialNotEligible();
      staleQuote();
    }

    if (usesReferenceMedia(quote.request)) {
      await (dependencies.requireReferenceRights ?? requireAgentReferenceRights)(principal.userId, dependencies.accountUrl, executor);
    }
    const fluxDraftSource = await resolveCanonicalFluxLineage(quote.request,principal,executor);
    const lumaSource = await resolveCanonicalLumaLineage(quote.request, principal, executor);
    const inherited = await resolveAgentSeedanceWorkflow(quote.request, principal.userId, { queryFn: executor.query.bind(executor) });
    assertSeedanceWorkflowQuoteBinding(quote.request, inherited.request, quote.pricingSnapshot, inherited.workflow);
    const publicEngines = await dependencies.listPublicEngines({ executor });
    const publicCandidate = publicEngines.find((entry) =>
      entry.engine.id === quote.request.engineId && entry.surface === quote.request.surface);
    const candidate = publicCandidate ? seedanceWorkflowCandidate(quote.request, publicCandidate) : undefined;
    if (!candidate || !candidate.publicModes.includes(quote.request.mode)) {
      if (includedTrial) trialNotEligible();
      staleQuote();
    }
    if (includedTrial) assertCanonicalTrialRequest(quote, candidate);
    assertGenerationReferenceUrls(quote.request);
    try {
      if (!inherited.workflow?.finalFacts) validateCanonicalGenerationCapabilities(quote.request, candidate);
    } catch (error) {
      if (error instanceof GenerationCapabilityError) {
        if (includedTrial) trialNotEligible();
        staleQuote();
      }
      throw error;
    }
    let resolvedReferences: ResolvedReference[] = [];
    if (quote.request.references.some((reference) => reference.kind === 'asset')) {
      try {
        const resolveReferences = dependencies.resolveGenerationReferences
          ?? ((request, currentPrincipal, { executor: currentExecutor }) =>
            resolveGenerationReferencesForActor(request, currentPrincipal, {
              resolveOwnedReferenceAsset: (ownedPrincipal, assetId) =>
                resolveOwnedReferenceAssetForActor(ownedPrincipal, assetId, { executor: currentExecutor }),
            }));
        resolvedReferences = await resolveReferences(quote.request, principal, { executor });
        validateCanonicalGenerationCapabilities(
          quote.request,
          candidate,
          { resolvedReferences },
        );
      } catch (error) {
        if (error instanceof GenerationCapabilityError) {
          if (includedTrial) trialNotEligible();
          staleQuote();
        }
        if (error instanceof AgentApiError) {
          throw quote.request.mode === 'v2v' || quote.request.mode === 'extend'
            ? withMediaNeutralReferenceMessage(error)
            : error;
        }
        throw new AgentApiError('INTERNAL_ERROR', 'The reference media could not be verified.');
      }
    }
    assertDistinctGenerationFrames(quote.request, resolvedReferences);
    const executionReadiness = dependencies.resolveRequestExecutability?.(
      quote.request,
      candidate,
      resolvedReferences,
    );
    if (executionReadiness && !executionReadiness.executable) {
      if (includedTrial) trialNotEligible();
      throw new AgentApiError(
        'ENGINE_UNAVAILABLE',
        'The selected model cannot execute these settings right now.',
      );
    }
    const catalogRevision = computeGenerationCatalogRevision(publicEngines);
    if (catalogRevision !== quote.catalogRevision) {
      if (includedTrial) trialNotEligible();
      staleQuote();
    }

    const resolvedMembership = await dependencies.resolveMembershipPricing(principal.userId, { executor });
    if (!isValidConfirmationMembership(resolvedMembership)) {
      if (includedTrial) trialNotEligible();
      staleQuote();
    }
    const membership = retireMembershipPricing(resolvedMembership);
    let pricing: GenerationPricingResult;
    try {
      pricing = await dependencies.priceGeneration(
        quote.request,
        membership.tier,
        { executor, candidate, resolvedReferences, seedanceFinalFacts: inherited.workflow?.finalFacts, fluxDraftSource },
      );
    } catch (error) {
      if (error instanceof AgentApiError) throw error;
      if (includedTrial) trialNotEligible();
      staleQuote();
    }
    let pricingSnapshot: Record<string, unknown>;
    try {
      pricingSnapshot = bindStudioReferenceSnapshot({ ...buildGenerationPricingSnapshot(
        pricing,
        quote.request,
        catalogRevision,
        membership,
        resolvedReferences,
      ), ...generationOperationQuoteBinding(quote.request, resolvedReferences,fluxDraftSource), ...lumaLineageQuoteBinding(lumaSource, quote.request.settings.extendDirection), ...fluxDraftQuoteBinding(fluxDraftSource), ...seedanceWorkflowQuoteBinding(inherited.workflow) }, principal, resolvedReferences);
    } catch {
      if (includedTrial) trialNotEligible();
      staleQuote();
    }
    let reservation: PaidGenerationReservation | IncludedTrialGenerationReservation;
    if (includedTrial) {
      reservation = await reserveIncludedTrialConfirmation({
        quote,
        candidate,
        pricingSnapshot,
        pricing,
        principal: principal.authMethod === 'oauth' ? principal : (() => { staleQuote(); })(),
        executor,
        dependencies,
      });
    } else {
      if (pricing.priceCents !== quote.priceCents
        || pricing.currency !== quote.currency
        || stableConfirmationPricingSnapshot(pricingSnapshot)
          !== stableConfirmationPricingSnapshot(quote.pricingSnapshot)) staleQuote();
      const spending = await dependencies.checkSpendingLimits(
        { userId: principal.userId, priceCents: quote.priceCents, currency: quote.currency },
        { executor },
      );
      if (!spending.allowed) throw spendingError(dependencies);
      if (quote.request.surface === 'image' && dependencies.requestImageSlot) {
        const wait = await dependencies.requestImageSlot(executor, candidate.engine.id, principal.userId, ticket);
        if (wait) return wait;
      }
      try {
        reservation = await dependencies.reserveInitialJob(
          { quote, candidate, pricingSnapshot, resolvedReferences, seedanceWorkflow: inherited.workflow },
          { executor },
        );
      } catch (error) {
        if (error instanceof AgentApiError) throw error;
        const code = error && typeof error === 'object' && 'code' in error
          ? String((error as { code?: unknown }).code)
          : '';
        const status = error && typeof error === 'object' && 'status' in error
          ? Number((error as { status?: unknown }).status)
          : 0;
        const responseCode = isRecord(error) && isRecord(error.body) ? error.body.error : undefined;
        if (quote.request.seedanceWorkflow && /Draft/i.test(error instanceof Error ? error.message : '')) {
          throw new AgentApiError('SEEDANCE_DRAFT_UNAVAILABLE', 'This Draft is unavailable, expired or already finalizing. Recover the existing final job before another quote.');
        }
        if (code === 'PRICING_REFRESH_REQUIRED' || responseCode === 'PRICING_REFRESH_REQUIRED') staleQuote();
        if (status === 402 || /insufficient/i.test(code)) {
          throw new AgentApiError('INSUFFICIENT_FUNDS', 'Add funds before confirming this generation.');
        }
        throw error;
      }
    }
    if (reservation.jobId !== quote.quoteId || reservation.surface !== quote.request.surface) {
      throw new AgentApiError('INTERNAL_ERROR', 'The generation reservation is inconsistent.');
    }
    const claimed = await dependencies.claimPreparedQuote(
      { ...owner, jobId: reservation.jobId },
      { executor, claimedAt: databaseNow, confirmationPlatform: generationClaimPlatform(principal) },
    );
    if (!claimed || claimed.state !== 'claimed' || claimed.jobId !== reservation.jobId) {
      throw new AgentApiError('INTERNAL_ERROR', 'The generation quote could not be claimed.');
    }
    return includedTrial
      ? { kind: 'created_trial', reservation: reservation as IncludedTrialGenerationReservation }
      : { kind: 'created_paid', reservation: reservation as PaidGenerationReservation };
  });
}

async function readSafeStatus(
  userId: string,
  jobId: string,
  dependencies: ConfirmGenerationDependencies,
): Promise<AgentGenerationRecovery> {
  const status = await dependencies.readGenerationStatus({ userId, jobId });
  if (!status || status.jobId !== jobId) {
    throw new AgentApiError('INTERNAL_ERROR', 'The confirmed generation status is unavailable.');
  }
  return buildAgentGenerationRecovery(status, dependencies.accountUrl);
}

export async function confirmGenerationForActor(
  input: ConfirmGenerationInput,
  principal: GenerationActor,
  dependencies: ConfirmGenerationDependencies,
): Promise<AgentGenerationRecovery> {
  assertInput(input);
  requireGenerationActor(principal);

  // Only an unclaimed image quote can wait. Re-lock it and recheck expiry,
  // account, references, pricing and spending limits before reserving funds.
  const transaction = await runWithImageQueue<TransactionResult>(
    ticket => confirmationTransaction(input, principal, dependencies, ticket),
  ).catch(error => {
    if (!(error instanceof ImageQueueFull)) throw error;
    throw new AgentApiError('RATE_LIMITED',
      'The image queue is full. This confirmation did not start or charge a generation. Do not retry automatically. Check the original quote status before requesting fresh approval.');
  });
  if (transaction.kind === 'expired') staleQuote();
  if (transaction.kind === 'repeat') {
    return readSafeStatus(principal.userId, transaction.jobId, dependencies);
  }

  if (transaction.kind === 'created_trial') {
    let outcome: IncludedTrialGenerationProviderOutcome;
    try {
      outcome = await dependencies.submitTrialGeneration(transaction.reservation.execution);
    } catch {
      outcome = { kind: 'ambiguous', retryable: true };
    }
    try {
      await dependencies.applyTrialJobOutcome(
        transaction.reservation.jobId,
        { kind: outcome.kind === 'ambiguous' ? 'unknown' : outcome.kind },
      );
    } catch (error) {
      console.warn('[mcp-trial] outcome persistence deferred to reconciliation', {
        jobId: transaction.reservation.jobId,
        error: error instanceof Error ? error.message : 'unknown',
      });
    }
    return readSafeStatus(principal.userId, transaction.reservation.jobId, dependencies);
  }

  const mutation = {
    quoteId: input.quoteId,
    userId: principal.userId,
    oauthClientId: principal.clientId,
    jobId: transaction.reservation.jobId,
  };
  let outcome: PaidGenerationProviderOutcome;
  try {
    outcome = await dependencies.submitPaidGeneration(transaction.reservation.execution);
  } catch {
    outcome = { kind: 'ambiguous', retryable: true };
  }
  if (outcome.kind === 'accepted' || outcome.kind === 'completed') {
    await dependencies.markQuoteAccepted(mutation);
  } else if (outcome.kind === 'rejected' && outcome.refunded === true) {
    await dependencies.markQuoteFailed(mutation);
  }
  return readSafeStatus(principal.userId, transaction.reservation.jobId, dependencies);
}

export function createConfirmGenerationForActorService(
  accountUrl: string,
  trialRiskContext: TrialRiskRequestContext,
  dependencies: Partial<Omit<ConfirmGenerationDependencies, 'trialRiskContext'>> = {},
): (input: ConfirmGenerationInput, principal: GenerationActor) => Promise<AgentGenerationRecovery> {
  const requestContext = requireTrialRiskRequestContext(trialRiskContext);
  const resolved: ConfirmGenerationDependencies = {
    ...defaultDependencies,
    ...dependencies,
    trialRiskContext: requestContext,
    accountUrl,
  };
  return (input, principal) => confirmGenerationForActor(input, principal, resolved);
}

export async function confirmGeneration(input: ConfirmGenerationInput, principal: AgentPrincipal, dependencies: ConfirmGenerationDependencies): Promise<AgentGenerationRecovery> {
  requireOAuthGenerationActor(principal);
  return confirmGenerationForActor(input, principal, dependencies);
}

export function createConfirmGenerationService(accountUrl: string, trialRiskContext: TrialRiskRequestContext, dependencies: Partial<Omit<ConfirmGenerationDependencies, "trialRiskContext">> = {}): (input: ConfirmGenerationInput, principal: AgentPrincipal) => Promise<AgentGenerationRecovery> {
  const service = createConfirmGenerationForActorService(accountUrl, trialRiskContext, dependencies);
  return async (input, principal) => { requireOAuthGenerationActor(principal); return service(input, principal); };
}
