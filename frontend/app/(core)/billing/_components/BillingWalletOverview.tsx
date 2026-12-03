'use client';

import { FileText, RefreshCw } from 'lucide-react';
import { CreatorCreditModels } from '@/components/creator-rewards/CreatorCreditModels';
import { Button, ButtonLink } from '@/components/ui/Button';
import type { BillingWalletStatus } from '../_hooks/useBillingSessionState';
import type { BillingCopy } from '../_lib/billing-copy';
import styles from './billing-layout.module.css';

type BillingWalletOverviewProps = {
  copy: BillingCopy;
  dateFormatter?: Intl.DateTimeFormat;
  stripeMode: 'test' | 'live' | 'disabled';
  wallet: { balance: number; creatorBalanceCents?: number; nextCreatorExpiry?: string | null; currency: string } | null;
  walletStatus: BillingWalletStatus;
  canRefresh?: boolean;
  onRefresh: () => void;
};

export function BillingWalletOverview({
  copy,
  dateFormatter,
  stripeMode,
  wallet,
  walletStatus,
  canRefresh = true,
  onRefresh,
}: BillingWalletOverviewProps) {
  const creatorBalanceCents = wallet?.creatorBalanceCents ?? 0;
  const isRefreshing = walletStatus === 'loading' || walletStatus === 'refreshing';
  const balanceStatus = walletStatus === 'loading'
    ? copy.wallet.balanceLoading
    : walletStatus === 'refreshing'
      ? copy.wallet.balanceRefreshing
      : walletStatus === 'error'
        ? copy.wallet.balanceUnavailable
        : wallet
          ? copy.wallet.balanceReady
          : copy.wallet.guestBalance;

  return (
    <section className={styles.walletOverview} aria-labelledby="billing-wallet-title">
      <div className={styles.walletIntro}>
        <h1 id="billing-wallet-title">{copy.wallet.addCreditsTitle}</h1>
        <p>{copy.hero.subtitle}</p>
      </div>

      <div className={styles.balanceCluster}>
        <div className={styles.balanceValue}>
          <span>{copy.wallet.balanceLabel}</span>
          <strong data-wallet-balance>{wallet ? `$${wallet.balance.toFixed(2)}` : '—'}</strong>
          {creatorBalanceCents > 0 && (
            <>
              <small>{copy.wallet.creatorBalanceLabel.replace('{amount}', `$${(creatorBalanceCents / 100).toFixed(2)}`)}</small>
              <details className={styles.creatorModels}>
                <summary>{copy.wallet.creatorModelsLabel}</summary>
                <CreatorCreditModels emptyMessage={copy.wallet.creatorModelsEmpty} />
              </details>
            </>
          )}
          {wallet?.nextCreatorExpiry && dateFormatter && <small>
            {copy.wallet.creatorNextExpiry.replace('{date}', dateFormatter.format(new Date(wallet.nextCreatorExpiry)))}
          </small>}
          <small className={walletStatus === 'ready' && wallet ? 'sr-only' : undefined} role="status" aria-live="polite">{balanceStatus}</small>
        </div>
        <Button
          type="button"
          size="md"
          variant="ghost"
          aria-label={copy.wallet.refreshBalance}
          onClick={onRefresh}
          disabled={!canRefresh || isRefreshing}
          className={styles.refreshButton}
        >
          <RefreshCw size={16} className={isRefreshing ? styles.spinning : undefined} aria-hidden="true" />
          {copy.wallet.refreshBalance}
        </Button>
        <ButtonLink
          href="#billing-history-title"
          size="md"
          variant="outline"
          className={styles.documentsButton}
          aria-label={copy.receipts.openDocuments}
        >
          <FileText size={16} aria-hidden="true" />
          <span>{copy.receipts.openDocuments}</span>
        </ButtonLink>
      </div>

      {stripeMode === 'test' ? <p className={styles.testMode} role="status">{copy.hero.testMode}</p> : null}
    </section>
  );
}
