import { getKnownGenerationFailure, getMinimaxReferenceValidationMessage, getGenerationFailureFallbackMessage } from '@/lib/generation-failure-messages';
import { SEEDANCE_OUTPUT_COPYRIGHT_RESTRICTED } from '@/lib/video-failure-codes';
import { appendConfirmedWalletRefund, getSeedanceReferenceValidationMessage } from '@/lib/seedance-failure-messages';
import { getWanImageUnconfirmedRefundMessage, getWanReferenceValidationMessage } from '@/lib/wan-image-failure-messages';

export type WorkspaceFailureCopy = {
  messages: {
    seedanceCopyrightBlocked: string;
    seedanceCopyrightBlockedRefunded: string;
  };
};

type WorkspaceFailureStatus = {
  status?: string;
  failureCode?: string | null;
  message?: string | null;
  paymentStatus?: string | null;
  finalPriceCents?: number | null;
  currency?: string | null;
};

/** Keep the UI reason alongside the preview text. Only payment evidence can unlock a retry. */
export function getWorkspaceGenerationDisplay(
  status: WorkspaceFailureStatus,
  copy: WorkspaceFailureCopy,
  options: { locale?: string } = {}
): { message: string | null; failureCode: string | null } {
  if (status.status && status.status !== 'failed') return { message: status.message ?? null, failureCode: null };
  if (!status.status && !status.message && !status.failureCode) return { message: null, failureCode: null };
  if (status.failureCode === SEEDANCE_OUTPUT_COPYRIGHT_RESTRICTED) {
    return {
      failureCode: status.failureCode,
      message: status.paymentStatus === 'refunded_wallet'
        ? copy.messages.seedanceCopyrightBlockedRefunded
        : copy.messages.seedanceCopyrightBlocked,
    };
  }
  const known = getKnownGenerationFailure({ ...status, locale: options.locale });
  // An opaque provider code must not hide a recognized public reason.
  const failureCode = known?.code ?? null;
  const message = known?.message
    ?? (status.status === 'failed' ? getGenerationFailureFallbackMessage(options.locale) : status.message ?? null);
  if (!message) return { message: null, failureCode };
  const unconfirmed = status.status === 'failed' && status.paymentStatus === 'paid_wallet'
    ? getWanImageUnconfirmedRefundMessage(status.message, options.locale) : null;
  return {
    failureCode,
    message: unconfirmed ? `${message} ${unconfirmed}` : appendConfirmedWalletRefund(message, {
      paymentStatus: status.paymentStatus,
      amountCents: status.finalPriceCents,
      currency: status.currency,
      locale: options.locale,
    }),
  };
}

export function getWorkspaceGenerationFailureMessage(
  status: WorkspaceFailureStatus,
  copy: WorkspaceFailureCopy,
  options: { locale?: string } = {}
): string | null {
  return getWorkspaceGenerationDisplay(status, copy, options).message;
}

export function getWorkspaceGenerationRequestFailureMessage(
  error: Record<string, unknown> | null,
  fallback: string,
  copy: WorkspaceFailureCopy,
  options: { locale: string; engineId: string; walletInRecovery?: boolean }
): string {
  // runGenerate derives this flag from the response header, after reading the body.
  const notCharged = error?.status === 422 && error.rejectedBeforeWalletReservation === true;
  const wallet = notCharged && !options.walletInRecovery ? 'not-charged' : 'reason-only';
  const validationMessage = getSeedanceReferenceValidationMessage({ ...error, ...options })
    ?? getWanReferenceValidationMessage({ ...error, ...options }, wallet)
    ?? getMinimaxReferenceValidationMessage({ ...error, ...options });
  if (validationMessage) return validationMessage;
  return getWorkspaceGenerationFailureMessage({
    message: fallback,
    failureCode: typeof error?.failureCode === 'string' ? error.failureCode : typeof error?.error === 'string' ? error.error : undefined,
    paymentStatus: typeof error?.paymentStatus === 'string' ? error.paymentStatus : undefined,
    finalPriceCents: typeof error?.refundedAmountCents === 'number' ? error.refundedAmountCents : undefined,
    currency: typeof error?.currency === 'string' ? error.currency : undefined,
  }, copy, options) ?? fallback;
}
