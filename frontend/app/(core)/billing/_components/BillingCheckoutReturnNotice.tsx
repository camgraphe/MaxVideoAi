import { CheckCircle2, CircleX, LoaderCircle } from 'lucide-react';
import { Button, ButtonLink } from '@/components/ui/Button';
import type { WalletCheckoutReturnTarget } from '@/lib/wallet/checkout-return';
import type { BillingCheckoutReconciliationStatus } from '../_hooks/useBillingCheckoutReconciliation';
import type { BillingCopy } from '../_lib/billing-copy';
import type { ReceiptItem } from '../_lib/billing-types';
import styles from './billing-layout.module.css';

export function BillingCheckoutReturnNotice({
  copy,
  href,
  checkoutSessionId,
  receipt,
  formatCredits,
  onVerify,
  onNewTopup,
  reconciliationStatus,
  status,
}: {
  copy: BillingCopy;
  href: WalletCheckoutReturnTarget | null;
  checkoutSessionId?: string;
  receipt?: ReceiptItem;
  formatCredits: (amountCents: number, currency: string) => string;
  onVerify: (checkoutSessionId: string) => void;
  onNewTopup?: () => void;
  reconciliationStatus: BillingCheckoutReconciliationStatus;
  status: 'success' | 'cancelled';
}) {
  const isSuccess = status === 'success';
  const confirmed = isSuccess ? receipt : undefined;
  const refreshing = reconciliationStatus === 'refreshing' || reconciliationStatus === 'idle';
  const delayed = reconciliationStatus === 'delayed';
  let title = copy.checkoutReturn.cancelledTitle;
  let detail = copy.checkoutReturn.cancelledDetail;
  if (confirmed) {
    title = copy.checkoutReturn.creditedTitle.replace('{amount}', formatCredits(confirmed.amount_cents, confirmed.currency));
    detail = copy.checkoutReturn.creditedDetail;
  } else if (isSuccess) {
    title = checkoutSessionId ? copy.checkoutReturn.verifyingTitle : copy.checkoutReturn.successTitle;
    detail = delayed
      ? copy.checkoutReturn.delayedDetail
      : refreshing ? copy.checkoutReturn.refreshingDetail : copy.checkoutReturn.refreshedDetail;
  }
  const Icon = confirmed ? CheckCircle2 : isSuccess ? LoaderCircle : CircleX;

  return (
    <section className={styles.returnNotice} data-status={confirmed ? 'confirmed' : status} aria-label={title}>
      <Icon
        size={20}
        aria-hidden="true"
        className={isSuccess && !confirmed && refreshing ? styles.spinning : undefined}
      />
      <div role="status">
        <strong>{title}</strong>
        <p>{detail}</p>
      </div>
      <div className={styles.returnActions}>
        {confirmed && (confirmed.document_url ? (
          <ButtonLink href={confirmed.document_url} size="sm" target="_blank" rel="noreferrer">
            {confirmed.document_type === 'invoice' ? copy.receipts.viewInvoice : copy.receipts.viewReceipt}
          </ButtonLink>
        ) : (
          <ButtonLink href="#billing-history-title" size="sm">{copy.receipts.openDocuments}</ButtonLink>
        ))}
        {isSuccess && !confirmed && delayed && checkoutSessionId ? (
          <Button type="button" size="sm" variant="outline" onClick={() => onVerify(checkoutSessionId)}>
            {copy.checkoutReturn.verifyAgain}
          </Button>
        ) : null}
        {href ? <ButtonLink href={href} size="sm">{copy.toasts.returnToWorkspace}</ButtonLink> : null}
        {isSuccess && onNewTopup ? (
          <Button type="button" variant="outline" onClick={onNewTopup}>
            {copy.checkoutReturn.newTopup}
          </Button>
        ) : null}
      </div>
    </section>
  );
}
