'use client';

import { useEffect, useState } from 'react';
import { Button, ButtonLink } from '@/components/ui/Button';
import { useAccessibleModal } from '@/components/ui/useAccessibleModal';
import { currencyLocale } from '@/i18n/currency-locale';
import { useKlingDraftReview } from '../_hooks/useKlingDraftReview';
import { klingDraftReviewCopy } from '../_lib/workspace-kling-draft-copy';

export type KlingDraftReviewModalProps = Parameters<typeof useKlingDraftReview>[0] & {
  title: string;
  takeLabel?: string;
  locale: string;
  onClose: () => void;
  onTopUp: () => void;
};

function TimeLeft({ expiresAt, label }: { expiresAt: string; label: string }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const timer = window.setInterval(update, 1000);
    document.addEventListener('visibilitychange', update);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  const seconds = Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 1000));
  const duration = [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(value => String(value).padStart(2, '0')).join(':');
  return <div className="flex flex-wrap items-baseline justify-between gap-1">
    <dt>{label}</dt>
    <dd role="timer" className="text-lg font-semibold tabular-nums text-text-primary">{duration}</dd>
  </div>;
}

export function KlingDraftReviewModal(props: KlingDraftReviewModalProps) {
  const { title, locale, onClose, onTopUp } = props;
  const { review, confirm, check } = useKlingDraftReview(props);
  const busy = review.status === 'submitting';
  const { dialogRef, onDialogKeyDown } = useAccessibleModal<HTMLDivElement>({ onClose, closeDisabled: busy });
  const copy = klingDraftReviewCopy(locale);
  const region = currencyLocale(locale);
  const quote = 'quote' in review ? review.quote : null;
  const amount = quote ? new Intl.NumberFormat(region, {
    style: 'currency', currency: quote.pricing.currency, currencyDisplay: 'code',
    minimumFractionDigits: 2, maximumFractionDigits: 2,
  }).format(quote.pricing.totalCents / 100) : '';
  const deadline = quote ? new Intl.DateTimeFormat(region, {
    year: 'numeric', month: 'short', day: 'numeric',
    hour: 'numeric', minute: '2-digit', second: '2-digit', timeZoneName: 'short',
  }).format(new Date(quote.expiresAt)) : '';
  const retry = ['temporary', 'changed', 'uncertain'].includes(review.status)
    || (review.status === 'expired' && review.allowStatusCheck);
  const message = review.status === 'ready' || review.status === 'submitting' ? copy.full : copy[review.status];

  return (
    <div className="fixed inset-0 z-[10000] flex items-center justify-center bg-surface-on-media-dark-65 p-4">
      <div className="absolute inset-0" aria-hidden="true" onClick={busy ? undefined : onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="kling-review-title"
        aria-describedby="kling-review-description"
        tabIndex={-1}
        onKeyDown={onDialogKeyDown}
        className="relative max-h-full w-full max-w-md overflow-y-auto rounded-modal border border-border bg-surface p-5 text-sm text-text-secondary shadow-float sm:p-6"
      >
        <p className="text-xs font-medium text-text-muted">
          {['Kling 4.5 Preview', props.takeLabel, quote && `${quote.durationSec} s · 480p → 1080p`].filter(Boolean).join(' · ')}
        </p>
        <h2 id="kling-review-title" className="mt-1 text-xl font-semibold text-text-primary">{title}</h2>
        <p id="kling-review-description" role="status" className="mt-3 leading-6">{message}</p>
        {quote ? <>
          <dl className="my-4 space-y-3 rounded-card border border-border bg-surface-2 p-4">
            <TimeLeft expiresAt={quote.expiresAt} label={copy.remaining} />
            <div>
              <dt>{copy.deadline}</dt>
              <dd className="mt-1 font-medium text-text-primary"><time dateTime={quote.expiresAt}>{deadline}</time></dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-1">
              <dt>{copy.price}</dt>
              <dd className="text-lg font-semibold tabular-nums text-text-primary">{amount}</dd>
            </div>
          </dl>
          <p>{copy.separate}</p>
        </> : null}
        <div className="mt-5 flex flex-wrap-reverse justify-end gap-2">
          <Button variant="outline" data-modal-initial-focus="true" onClick={onClose} disabled={busy}>
            {quote || review.status === 'checking' ? copy.cancel : copy.close}
          </Button>
          {quote ? (
            <Button disabled={busy} onClick={() => void confirm()}>
              {busy ? copy.submitting : `${copy.confirm} · ${amount}`}
            </Button>
          ) : null}
          {retry ? <Button onClick={() => void check()}>{copy.check}</Button> : null}
          {review.status === 'insufficient' ? <Button onClick={onTopUp}>{copy.topUp}</Button> : null}
          {'jobId' in review ? <ButtonLink href={`/app?job=${encodeURIComponent(review.jobId)}`} prefetch={false}>{copy.track}</ButtonLink> : null}
        </div>
      </div>
    </div>
  );
}
