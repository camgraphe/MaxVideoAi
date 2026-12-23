import { runGenerate } from '@/lib/api-generation';
import { authFetch } from '@/lib/authFetch';
import { customerPricingSnapshot, type CustomerPricingSnapshot } from '@/lib/customer-pricing-snapshot';
import { customerTariffRevision } from '@/lib/customer-tariff-revision';

export type DraftAccount = { userId: string; token: string };

export type KlingDraftQuote = {
  draftJobId: string;
  durationSec: number;
  mode: 't2v' | 'i2v';
  expiresAt: string;
  pricing: CustomerPricingSnapshot;
};

export type KlingFinalResult = Awaited<ReturnType<typeof runGenerate>>;

export type DraftReview =
  | { status: 'checking' | 'unavailable' | 'temporary' | 'auth' | 'changed' | 'uncertain' | 'insufficient' }
  | { status: 'expired'; allowStatusCheck?: boolean }
  | { status: 'ready' | 'submitting'; quote: KlingDraftQuote }
  | { status: 'submitted' | 'accepted'; jobId: string };

export function isFinalJobId(value: unknown, sourceId: string): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value !== sourceId;
}

export function readKlingDraftQuote(body: unknown, jobId: string): DraftReview {
  if (!body || typeof body !== 'object') return { status: 'temporary' };
  const data = body as Record<string, unknown>;
  if (data.ok !== true) {
    switch (data.error) {
      case 'DRAFT_EXPIRED': return { status: 'expired' };
      case 'DRAFT_UNAVAILABLE': return { status: 'unavailable' };
      case 'AUTH_REQUIRED': return { status: 'auth' };
      default: return { status: 'temporary' };
    }
  }
  if (data.status === 'submitted' && isFinalJobId(data.jobId, jobId)) {
    return { status: 'submitted', jobId: data.jobId };
  }
  const pricing = customerPricingSnapshot(data.pricing);
  const { mode, durationSec, expiresAt } = data;
  if (data.status !== 'ready' || data.draftJobId !== jobId
    || (mode !== 't2v' && mode !== 'i2v')
    || typeof durationSec !== 'number' || !Number.isInteger(durationSec) || durationSec < 3 || durationSec > 45
    || typeof expiresAt !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(expiresAt)
    || !Number.isFinite(Date.parse(expiresAt))
    || !pricing || customerTariffRevision(pricing) === null || pricing.totalCents <= 0
    || pricing.meta?.workflowStep === 'draft'
    || pricing.totalCents !== data.totalCents || pricing.currency !== data.currency) {
    return { status: 'temporary' };
  }
  if (Date.parse(expiresAt) <= Date.now()) return { status: 'expired' };
  return { status: 'ready', quote: { draftJobId: jobId, mode, durationSec, expiresAt, pricing } };
}

export async function fetchKlingDraftQuote(jobId: string, account: DraftAccount, signal: AbortSignal): Promise<DraftReview> {
  const response = await authFetch(`/api/kling-drafts/${encodeURIComponent(jobId)}`, {
    method: 'GET', cache: 'no-store', signal, headers: { Authorization: `Bearer ${account.token}` },
  }, undefined, account.userId);
  if (response.status === 401) return { status: 'auth' };
  const review = readKlingDraftQuote(await response.json(), jobId);
  return !response.ok && ('quote' in review || 'jobId' in review) ? { status: 'temporary' } : review;
}

export function submitKlingDraft(quote: KlingDraftQuote, account: DraftAccount, signal: AbortSignal) {
  return runGenerate({
    engineId: 'kling-v4-5-preview',
    klingDraft: {
      draftJobId: quote.draftJobId,
      confirmedTotalCents: quote.pricing.totalCents,
      confirmedCurrency: quote.pricing.currency,
    },
  }, {
    token: account.token, expectedUserId: account.userId, pricingSnapshot: quote.pricing, signal,
    canContinue: () => !signal.aborted && Date.parse(quote.expiresAt) > Date.now(),
  });
}

export function reviewSubmissionError(failure: unknown): DraftReview {
  const reason = failure as { status?: number; error?: string } | null;
  if (reason?.status === 401) return { status: 'auth' };
  if (reason?.status === 402 || reason?.error === 'INSUFFICIENT_FUNDS') return { status: 'insufficient' };
  if (reason?.error === 'DRAFT_EXPIRED') return { status: 'expired', allowStatusCheck: true };
  // A concurrent confirmation can return DRAFT_UNAVAILABLE here. A fresh GET will link the existing final.
  if (reason?.status === 409 || reason?.error === 'PRICING_REFRESH_REQUIRED') return { status: 'changed' };
  if (reason?.error === 'DRAFT_UNAVAILABLE') return { status: 'unavailable' };
  if (reason?.error === 'DRAFT_TEMPORARILY_UNAVAILABLE') return { status: 'temporary' };
  // A timeout can hide a successful submission. Only an explicit status check can unlock a new quote.
  return { status: 'uncertain' };
}
