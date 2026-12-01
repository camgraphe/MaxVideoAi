export type BillingCheckoutReconciliationResult = 'refreshed' | 'delayed' | 'cancelled';

type BillingCheckoutReconciliationOptions = {
  refreshWallet: () => Promise<boolean>;
  refreshReceipts: () => Promise<boolean>;
  checkCheckoutReceipt?: () => Promise<boolean>;
  isActive: () => boolean;
  wait?: (milliseconds: number) => Promise<void>;
};

const FOLLOW_UP_DELAY_MS = 1800;

export async function runBillingCheckoutReconciliation({
  refreshWallet,
  refreshReceipts,
  checkCheckoutReceipt,
  isActive,
  wait = (milliseconds) => new Promise((resolve) => window.setTimeout(resolve, milliseconds)),
}: BillingCheckoutReconciliationOptions): Promise<BillingCheckoutReconciliationResult> {
  if (!isActive()) return 'cancelled';
  const [, , initialMatch] = await Promise.all([refreshWallet(), refreshReceipts(), checkCheckoutReceipt?.()]);
  await wait(FOLLOW_UP_DELAY_MS);
  if (!isActive()) return 'cancelled';
  const [walletRefreshed, receiptsRefreshed, finalMatch] = await Promise.all([
    refreshWallet(),
    refreshReceipts(),
    initialMatch || checkCheckoutReceipt?.(),
  ]);
  if (!isActive()) return 'cancelled';
  if (checkCheckoutReceipt) return finalMatch ? 'refreshed' : 'delayed';
  return walletRefreshed && receiptsRefreshed ? 'refreshed' : 'delayed';
}
