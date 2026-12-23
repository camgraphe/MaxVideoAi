'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchKlingDraftQuote,
  isFinalJobId,
  reviewSubmissionError,
  submitKlingDraft,
  type DraftAccount,
  type DraftReview,
  type KlingDraftQuote,
  type KlingFinalResult,
} from '../_lib/workspace-kling-draft-quote';

type Options = {
  jobId: string;
  account: DraftAccount;
  onAccepted: (quote: KlingDraftQuote, result: KlingFinalResult) => void;
};

export function useKlingDraftReview({ jobId, account, onAccepted }: Options) {
  const [review, setReview] = useState<DraftReview>({ status: 'checking' });
  const active = useRef<AbortController | null>(null);
  const accountRef = useRef(account);
  accountRef.current = account;

  const check = useCallback(async () => {
    if (active.current) return;
    const request = new AbortController();
    active.current = request;
    setReview({ status: 'checking' });
    const timer = window.setTimeout(() => request.abort(), 20_000);
    try {
      const current = await fetchKlingDraftQuote(jobId, accountRef.current, request.signal);
      if (active.current === request) setReview(current);
    } catch {
      if (active.current === request) setReview({ status: 'temporary' });
    } finally {
      window.clearTimeout(timer);
      if (active.current === request) active.current = null;
    }
  }, [jobId]);

  useEffect(() => {
    // The modal mounts only after an explicit click. Cancel a discarded mount before dispatch.
    let live = true;
    queueMicrotask(() => { if (live) void check(); });
    return () => {
      live = false;
      active.current?.abort();
      active.current = null;
    };
  }, [check, account.userId]);

  useEffect(() => {
    if (review.status !== 'ready') return;
    const remaining = Date.parse(review.quote.expiresAt) - Date.now();
    const timer = window.setTimeout(
      () => setReview(current => current === review ? { status: 'expired' } : current),
      Math.min(2_147_483_647, Math.max(0, remaining))
    );
    return () => window.clearTimeout(timer);
  }, [review]);

  async function confirm() {
    if (review.status !== 'ready' || active.current) return;
    const { quote } = review;
    if (quote.draftJobId !== jobId || Date.parse(quote.expiresAt) <= Date.now()) {
      setReview({ status: 'expired' });
      return;
    }
    const request = new AbortController();
    active.current = request;
    setReview({ status: 'submitting', quote });
    const timer = window.setTimeout(() => request.abort(), 60_000);
    try {
      const result = await submitKlingDraft(quote, account, request.signal);
      if (active.current !== request) return;
      if (result.ok !== true || !isFinalJobId(result.jobId, jobId)) {
        setReview({ status: 'uncertain' });
        return;
      }
      setReview({ status: 'accepted', jobId: result.jobId });
      onAccepted(quote, result);
    } catch (failure) {
      if (active.current === request) {
        setReview(!request.signal.aborted && failure instanceof DOMException && failure.name === 'AbortError'
          ? { status: Date.parse(quote.expiresAt) <= Date.now() ? 'expired' : 'changed' }
          : reviewSubmissionError(failure));
      }
    } finally {
      window.clearTimeout(timer);
      if (active.current === request) active.current = null;
    }
  }

  return { review, check, confirm };
}
