import { getPlatformFeeCents } from '@maxvideoai/pricing';
import { getUserPreferredCurrency } from '@/lib/currency';
import { isDatabaseConfigured, query, type QueryExecutor, withDbTransaction } from '@/lib/db';
import { getResultProviderMode } from '@/lib/result-provider';
import { ensureBillingSchema } from '@/lib/schema';
import type { Currency } from '@/lib/currency';
import { reserveWalletChargeInExecutor } from '@/lib/wallet';
import type { PricingSnapshot } from '@/types/engines';
import type { BackgroundRemovalEngineId } from '@/types/tools-background-removal';
import { BackgroundRemovalToolError } from './background-removal-errors';
import {
  BACKGROUND_REMOVAL_PLACEHOLDER_THUMB,
  BACKGROUND_REMOVAL_SURFACE,
  BACKGROUND_REMOVAL_TOOL_EVENT_NAME,
} from './background-removal-request-utils';

export type PendingBackgroundRemovalReceipt = {
  userId: string;
  amountCents: number;
  currency: string;
  description: string;
  jobId: string;
  surface: typeof BACKGROUND_REMOVAL_SURFACE;
  billingProductKey: string;
  snapshot: PricingSnapshot;
  applicationFeeCents: number | null;
  vendorAccountId: string | null;
};

export type CreateBackgroundRemovalInitialJobParams = {
  userId: string;
  jobId: string;
  description: string;
  amountCents: number;
  currency: string;
  billingProductKey: string;
  pricingSnapshotJson: string;
  applicationFeeCents: number | null;
  vendorAccountId: string | null;
  engineId: BackgroundRemovalEngineId | 'bria-image-background-removal-v3';
  engineLabel: string;
  durationSec: number;
  promptSummary: string;
  settingsSnapshotJson: string;
  preferredCurrency: Currency | null;
};

export async function recordBackgroundRemovalRefundReceipt(
  receipt: PendingBackgroundRemovalReceipt,
  label: string,
  priceOnly: boolean,
  failure: { message: string; providerJobId: string | null },
) {
  // A retry can only settle the still-pending debit belonging to this user.
  // Never label a failed run as refunded without its matching ledger entry.
  return withDbTransaction(async (executor) => {
    const rows = await executor.query(
      `SELECT job_id FROM app_jobs
         WHERE job_id = $1 AND user_id = $2 AND surface = $3 AND billing_product_key = $4
           AND final_price_cents = $5 AND currency = $6 AND payment_status = 'paid_wallet'
           AND status = 'pending' AND provisional = TRUE FOR UPDATE`,
      [receipt.jobId, receipt.userId, receipt.surface, receipt.billingProductKey, receipt.amountCents, receipt.currency]
    );
    if (!rows.length) return false;
    await executor.query(
      `INSERT INTO app_receipts (
         user_id,
         type,
         amount_cents,
         currency,
         description,
         job_id,
         surface,
         billing_product_key,
         pricing_snapshot,
         application_fee_cents,
         vendor_account_id,
         platform_revenue_cents,
         destination_acct
       )
       VALUES ($1,'refund',$2,$3,$4,$5,$6,$7,$8::jsonb,$9,$10,$11,$12)
       ON CONFLICT DO NOTHING`,
      [
        receipt.userId,
        receipt.amountCents,
        receipt.currency,
        label,
        receipt.jobId,
        receipt.surface,
        receipt.billingProductKey,
        JSON.stringify(receipt.snapshot),
        priceOnly ? null : 0,
        priceOnly ? null : receipt.vendorAccountId,
        priceOnly ? null : 0,
        priceOnly ? null : receipt.vendorAccountId,
      ]
    );
    const refunded = await executor.query(
      `UPDATE app_jobs SET status = 'failed', progress = 0, provisional = FALSE, updated_at = NOW(),
         provider_job_id = COALESCE($2, provider_job_id), payment_status = 'refunded_wallet', message = $3
       WHERE job_id = $1 AND EXISTS (
         SELECT 1 FROM app_receipts WHERE job_id = $1 AND type = 'refund' AND user_id = $4
           AND amount_cents = $5 AND currency = $6
       ) RETURNING job_id`,
      [receipt.jobId, failure.providerJobId, failure.message, receipt.userId, receipt.amountCents, receipt.currency]
    );
    if (!refunded.length) throw new Error('Unable to verify the background removal refund.');
    return true;
  });
}

async function insertProvisionalBackgroundRemovalJob(
  executor: QueryExecutor,
  params: Omit<CreateBackgroundRemovalInitialJobParams, 'description' | 'preferredCurrency' | 'applicationFeeCents'>
) {
  await executor.query(
    `INSERT INTO app_jobs (
       job_id,
       user_id,
       surface,
       billing_product_key,
       engine_id,
       engine_label,
       duration_sec,
       prompt,
       thumb_url,
       preview_frame,
       status,
       progress,
       final_price_cents,
       pricing_snapshot,
       settings_snapshot,
       currency,
       vendor_account_id,
       payment_status,
       visibility,
       indexable,
       provisional
     )
     VALUES (
       $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,'pending',0,$11,$12::jsonb,$13::jsonb,$14,$15,'paid_wallet','private',FALSE,TRUE
     )`,
    [
      params.jobId,
      params.userId,
      BACKGROUND_REMOVAL_SURFACE,
      params.billingProductKey,
      params.engineId,
      params.engineLabel,
      params.engineId === 'bria-image-background-removal-v3' ? 0 : Math.max(1, Math.ceil(params.durationSec)),
      params.promptSummary,
      BACKGROUND_REMOVAL_PLACEHOLDER_THUMB,
      BACKGROUND_REMOVAL_PLACEHOLDER_THUMB,
      params.amountCents,
      params.pricingSnapshotJson,
      params.settingsSnapshotJson,
      params.currency,
      params.vendorAccountId,
    ]
  );
}

async function createBackgroundRemovalInitialJobInExecutor(
  executor: QueryExecutor,
  params: CreateBackgroundRemovalInitialJobParams
): Promise<void> {
  const reserveResult = await reserveWalletChargeInExecutor(
    executor,
    {
      userId: params.userId,
      amountCents: params.amountCents,
      currency: params.currency,
      description: params.description,
      jobId: params.jobId,
      surface: BACKGROUND_REMOVAL_SURFACE,
      billingProductKey: params.billingProductKey,
      pricingSnapshotJson: params.pricingSnapshotJson,
      applicationFeeCents: params.applicationFeeCents,
      vendorAccountId: params.vendorAccountId,
      stripePaymentIntentId: null,
      stripeChargeId: null,
    },
    { preferredCurrency: params.preferredCurrency }
  );

  if (!reserveResult.ok) {
    if (reserveResult.errorCode === 'currency_mismatch') {
      const lockedCurrency = (reserveResult.preferredCurrency ?? 'usd').toUpperCase();
      throw new BackgroundRemovalToolError(`Wallet currency locked to ${lockedCurrency}. Contact support to request a change.`, {
        status: 409,
        code: 'wallet_currency_mismatch',
        detail: { lockedCurrency },
      });
    }

    throw new BackgroundRemovalToolError('Insufficient wallet balance for this background removal run.', {
      status: 402,
      code: 'insufficient_wallet_funds',
      detail: {
        balanceCents: reserveResult.balanceCents,
        requiredCents: Math.max(0, params.amountCents - reserveResult.balanceCents),
      },
    });
  }

  await insertProvisionalBackgroundRemovalJob(executor, {
    userId: params.userId,
    jobId: params.jobId,
    amountCents: params.amountCents,
    currency: params.currency,
    billingProductKey: params.billingProductKey,
    pricingSnapshotJson: params.pricingSnapshotJson,
    vendorAccountId: params.vendorAccountId,
    engineId: params.engineId,
    engineLabel: params.engineLabel,
    durationSec: params.durationSec,
    promptSummary: params.promptSummary,
    settingsSnapshotJson: params.settingsSnapshotJson,
  });
}

export async function createAtomicInitialBackgroundRemovalJob(
  params: CreateBackgroundRemovalInitialJobParams
): Promise<void> {
  try {
    await withDbTransaction(async (executor) => {
      await executor.query(`SELECT pg_advisory_xact_lock(hashtext($1))`, [params.jobId]);
      const existing = await executor.query('SELECT 1 FROM app_jobs WHERE job_id = $1', [params.jobId]);
      if (existing.length) {
        throw new BackgroundRemovalToolError('This quote has already been used. Check your recent results.', {
          status: 409, code: 'quote_already_used',
        });
      }
      await createBackgroundRemovalInitialJobInExecutor(executor, params);
    });
  } catch (error) {
    if (error instanceof BackgroundRemovalToolError) throw error;
    throw new BackgroundRemovalToolError('Failed to save background removal job.', {
      status: 500,
      code: 'job_persist_failed',
      detail: error instanceof Error ? error.message : error,
    });
  }
}

export async function insertBackgroundRemovalToolEvent(params: {
  jobId: string;
  engineId: BackgroundRemovalEngineId | 'bria-image-background-removal-v3';
  providerJobId?: string | null;
  payload: Record<string, unknown>;
}) {
  if (!isDatabaseConfigured()) return;
  try {
    await ensureBillingSchema();
    await query(
      `INSERT INTO fal_queue_log (job_id, provider, provider_job_id, engine_id, status, payload)
       VALUES ($1,$2,$3,$4,$5,$6::jsonb)`,
      [
        params.jobId,
        getResultProviderMode(),
        params.providerJobId ?? null,
        params.engineId,
        BACKGROUND_REMOVAL_TOOL_EVENT_NAME,
        JSON.stringify(params.payload),
      ]
    );
  } catch (error) {
    console.warn('[tools/background-removal] failed to persist event log', error);
  }
}

/** One wallet reservation per accepted quote, shared by photo and video. */
export async function reserveRemoval(params: {
  userId: string; jobId: string; billingProductKey: string; pricing: PricingSnapshot;
  priceOnly: boolean; engineId: CreateBackgroundRemovalInitialJobParams['engineId']; engineLabel: string;
  description: string; promptSummary: string; durationSec: number; settings: unknown;
}): Promise<PendingBackgroundRemovalReceipt> {
  const { userId, jobId, pricing, billingProductKey, description } = params;
  const receipt: PendingBackgroundRemovalReceipt = {
    userId, jobId, description, amountCents: pricing.totalCents, currency: pricing.currency,
    surface: BACKGROUND_REMOVAL_SURFACE, billingProductKey, snapshot: pricing,
    applicationFeeCents: params.priceOnly ? null : getPlatformFeeCents(pricing),
    vendorAccountId: pricing.vendorAccountId ?? null,
  };
  await createAtomicInitialBackgroundRemovalJob({
    ...receipt, engineId: params.engineId, engineLabel: params.engineLabel, durationSec: params.durationSec,
    promptSummary: params.promptSummary, pricingSnapshotJson: JSON.stringify(pricing),
    settingsSnapshotJson: JSON.stringify(params.settings), preferredCurrency: await getUserPreferredCurrency(userId),
  });
  return receipt;
}
