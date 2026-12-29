import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { CONTENT_POLICY_VIOLATION } from '@/lib/video-failure-codes';
import { createRecoveryCopy, readReviewQuote, recoveryReason, type CreateFailure } from '../_lib/workspace-create-recovery';
import type { useWorkspaceGenerationRunner } from './useWorkspaceGenerationRunner';
import type { useWorkspacePricingGate } from './useWorkspacePricingGate';

type Review = { jobId: string; draftKey: string; current: () => boolean; started: number };

export function useWorkspaceRecoveryReview({
  failure, generation, pricing, count, locale, submitting,
}: {
  failure: CreateFailure | null;
  generation: ReturnType<typeof useWorkspaceGenerationRunner>;
  pricing: ReturnType<typeof useWorkspacePricingGate>;
  count: number;
  locale: string;
  submitting: boolean;
}) {
  const [review, setReview] = useState<Review | null>(null);
  const [expired, setExpired] = useState(false);
  const consumed = useRef<Review | null>(null);
  const { draftKey, startRender, isSubmitting } = generation;
  const { refreshQuote } = pricing;
  const jobId = failure?.settled ? failure.jobId : null;
  const busy = submitting || isSubmitting;

  const refresh = useCallback(() => {
    if (!jobId || busy) return;
    const current = refreshQuote();
    if (current) {
      setExpired(false);
      setReview({ jobId, draftKey, current, started: Date.now() });
    }
  }, [jobId, draftKey, busy, refreshQuote]);

  const matches = Boolean(review && review.jobId === jobId && review.draftKey === draftKey && review.current());
  useLayoutEffect(() => {
    if (!jobId) { if (review) setReview(null); return; }
    if (!busy && !matches) refresh();
  }, [jobId, review, busy, matches, refresh]);

  const quote = matches && !pricing.isPricing ? readReviewQuote(pricing.preflight, count) : null;
  const deadline = review && quote ? review.started + quote.windowMs : 0;
  useEffect(() => {
    if (!deadline) return;
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, deadline - Date.now()));
    return () => window.clearTimeout(timer);
  }, [deadline]);
  if (!failure) return null;

  const valid = Boolean(quote && !expired && Date.now() < deadline);
  const copy = createRecoveryCopy(locale);
  const uncertain = failure.requestUnconfirmed;
  const reason = uncertain ? copy.uncertain : failure.beforeReservation ? copy.inputRejected : recoveryReason(failure.code, locale);
  const title = uncertain ? copy.blocked : failure.beforeReservation ? copy.details : reason === copy.unknown ? copy.unspecified
    : failure.code === CONTENT_POLICY_VIOLATION || failure.code === 'moderation' ? copy.declined
    : failure.code === 'generation_service_error' ? copy.service : failure.code === 'missing_image_reference' ? copy.image : copy.details;
  const blocked = !valid || busy || consumed.current === review;
  function generate(callerCurrent?: () => boolean) {
    if (blocked || !review || consumed.current === review) return;
    const canContinue = () => review.current() && Date.now() < deadline && (callerCurrent?.() ?? true);
    if (!canContinue()) return;
    consumed.current = review;
    void startRender(canContinue).finally(() => {
      if (consumed.current === review) setReview(previous => previous === review ? null : previous);
    });
  }
  return {
    generate,
    notice: { blocked, price: valid && quote ? quote.cents / 100 : null, title, reason,
      guidance: failure.settled ? copy.saved : copy.check,
      refresh: jobId && matches && !pricing.isPricing && !valid && !busy ? refresh : undefined,
      refreshLabel: copy.refresh },
  };
}
