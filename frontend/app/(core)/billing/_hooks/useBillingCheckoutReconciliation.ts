'use client';

import { useCallback, useRef, useState } from 'react';
import type { ReceiptItem } from '../_lib/billing-types';
import {
  runBillingCheckoutReconciliation,
  type BillingCheckoutReconciliationResult,
} from '../_lib/billing-checkout-reconciliation';

import { useBillingRequestOwner } from './useBillingRequestOwner';

export type BillingCheckoutReconciliationStatus = 'idle' | 'refreshing' | 'confirmed' | Exclude<BillingCheckoutReconciliationResult, 'cancelled'>;

export function useBillingCheckoutReconciliation({
  accountId,
  refreshWallet,
  refreshReceipts,
  loadCheckoutReceipt,
}: {
  accountId: string | null;
  refreshWallet: () => Promise<boolean>;
  refreshReceipts: () => Promise<boolean>;
  loadCheckoutReceipt?: (checkoutSessionId: string) => Promise<ReceiptItem | null>;
}) {
  const { owner, isActive } = useBillingRequestOwner(accountId);
  const [state, setState] = useState<{
    owner: typeof owner;
    status: BillingCheckoutReconciliationStatus;
    checkoutSessionId?: string;
    receipt?: ReceiptItem;
  }>({ owner, status: 'idle' });
  const generationRef = useRef(0);

  const reconcile = useCallback(async (checkoutSessionId?: string) => {
    if (!isActive()) return;
    const generation = ++generationRef.current;
    const isCurrent = () => isActive() && generationRef.current === generation;
    setState({ owner, status: 'refreshing', checkoutSessionId });
    let matched = false;
    const result = await runBillingCheckoutReconciliation({
      refreshWallet,
      refreshReceipts,
      isActive: isCurrent,
      checkCheckoutReceipt: checkoutSessionId && loadCheckoutReceipt ? async () => {
        const receipt = await loadCheckoutReceipt(checkoutSessionId);
        if (!isCurrent() || !receipt) return false;
        matched = true;
        setState({ owner, status: 'confirmed', checkoutSessionId, receipt });
        return true;
      } : undefined,
    });
    if (!isCurrent() || result === 'cancelled' || matched) return;
    setState({ owner, status: result, checkoutSessionId });
  }, [isActive, loadCheckoutReceipt, owner, refreshReceipts, refreshWallet]);

  const active = Boolean(accountId && state.owner === owner);
  return {
    reconcile,
    status: active ? state.status : 'idle' as const,
    checkoutSessionId: active ? state.checkoutSessionId : undefined,
    receipt: active ? state.receipt : undefined,
  };
}
