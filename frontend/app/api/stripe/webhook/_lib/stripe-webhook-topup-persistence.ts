import { ensureUserPreferredCurrency, normalizeCurrencyCode } from '@/lib/currency';
import { query, withDbTransaction, type QueryExecutor } from '@/lib/db';
import { ensureBillingSchema } from '@/lib/schema';
import { recordMockWalletTopUp } from '@/lib/wallet';
import { enqueueGa4WalletReceiptSafely } from '@/server/ga4-wallet-events';
import type { StripeMerchant, StripeMerchantScope } from '@/server/stripe-merchant';
import {
  recordConfirmedMcpWalletFunding,
  resolveMcpTrialToWalletWindowSeconds,
} from '@/server/agent-api/mcp-funnel';
import {
  lockAndResolveFirstWalletTopup,
  resolveFirstExternalPaymentUnderWalletLock,
} from '@/server/wallet-first-topup';
import {
  normalizeStripeId,
  normalizeStripeUrl,
  type TopupDocumentFields,
} from './stripe-webhook-documents';

export type CanonicalStripeTopupInput = {
  userId: string;
  stripeLiveMode?: boolean;
  checkoutAttemptId?: string;
  walletAmountCents: number;
  walletCurrency: string;
  settlementAmountCents: number | null;
  settlementCurrency: string | null;
  paymentIntentId?: string | null;
  chargeId?: string | null;
  platformRevenueCents?: number | null;
  destinationAcct?: string | null;
  metadata?: Record<string, unknown>;
  originalAmountCents?: number | null;
  originalCurrency?: string | null;
  fxRate?: number | null;
  fxMarginBps?: number | null;
  fxRateTimestamp?: string | Date | null;
  stripeCustomerId?: string | null;
  stripeCheckoutSessionId?: string | null;
  stripeInvoiceId?: string | null;
  stripeHostedInvoiceUrl?: string | null;
  stripeInvoicePdf?: string | null;
  stripeReceiptUrl?: string | null;
};

type CanonicalStripeTopupReceiptRow = {
  id: string;
  user_id: string;
  amount_cents: number;
  currency: string;
  created_at: Date;
  stripe_payment_intent_id?: string | null;
};

type CanonicalStripeTopupReceipt = {
  id: string;
  userId: string;
  amountCents: number;
  currency: string;
  occurredAt: Date;
  paymentIntentId: string | null;
};

type ReceiptIdentityColumn =
  | 'stripe_payment_intent_id'
  | 'stripe_charge_id'
  | 'stripe_checkout_session_id'
  | 'stripe_invoice_id';

function toCanonicalReceipt(row: CanonicalStripeTopupReceiptRow): CanonicalStripeTopupReceipt {
  return {
    id: row.id,
    userId: row.user_id,
    amountCents: row.amount_cents,
    currency: row.currency,
    occurredAt: row.created_at,
    paymentIntentId: row.stripe_payment_intent_id ?? null,
  };
}

async function findCanonicalTopupReceipt(
  executor: QueryExecutor,
  column: ReceiptIdentityColumn,
  value: string,
  scope: StripeMerchantScope,
): Promise<CanonicalStripeTopupReceipt | null> {
  const rows = await executor.query<CanonicalStripeTopupReceiptRow>(
    `SELECT id::text AS id, user_id, amount_cents, currency, created_at, stripe_payment_intent_id
       FROM app_receipts
      WHERE type = 'topup'
        AND ${column} = $1
        AND COALESCE(metadata->>'stripe_merchant', 'fr') = $2
        AND ($3::text IS NULL OR COALESCE(metadata->>'stripe_livemode', $3) = $3)
      LIMIT 1`,
    [value, scope.stripeMerchant ?? 'fr', scope.stripeLiveMode == null ? null : String(scope.stripeLiveMode)],
  );
  return rows[0] ? toCanonicalReceipt(rows[0]) : null;
}

async function updateTopupDocumentFields(
  receiptId: string | number,
  fields: TopupDocumentFields & {
    stripePaymentIntentId?: string | null;
    stripeChargeId?: string | null;
  },
  executor?: QueryExecutor
) {
  const values = {
    stripePaymentIntentId: normalizeStripeId(fields.stripePaymentIntentId),
    stripeChargeId: normalizeStripeId(fields.stripeChargeId),
    stripeCustomerId: normalizeStripeId(fields.stripeCustomerId),
    stripeCheckoutSessionId: normalizeStripeId(fields.stripeCheckoutSessionId),
    stripeInvoiceId: normalizeStripeId(fields.stripeInvoiceId),
    stripeHostedInvoiceUrl: normalizeStripeUrl(fields.stripeHostedInvoiceUrl),
    stripeInvoicePdf: normalizeStripeUrl(fields.stripeInvoicePdf),
    stripeReceiptUrl: normalizeStripeUrl(fields.stripeReceiptUrl),
  };
  const hasDocumentValue = Object.values(values).some(Boolean);
  if (!hasDocumentValue) return;

  const sql =
    `UPDATE app_receipts
     SET stripe_payment_intent_id = COALESCE(stripe_payment_intent_id, $2),
         stripe_charge_id = COALESCE(stripe_charge_id, $3),
         stripe_customer_id = COALESCE(stripe_customer_id, $4),
         stripe_checkout_session_id = COALESCE(stripe_checkout_session_id, $5),
         stripe_invoice_id = COALESCE(stripe_invoice_id, $6),
         stripe_hosted_invoice_url = COALESCE(stripe_hosted_invoice_url, $7),
         stripe_invoice_pdf = COALESCE(stripe_invoice_pdf, $8),
         stripe_receipt_url = COALESCE(stripe_receipt_url, $9),
         stripe_document_synced_at = NOW()
     WHERE id = $1`;
  const params = [
    receiptId,
    values.stripePaymentIntentId,
    values.stripeChargeId,
    values.stripeCustomerId,
    values.stripeCheckoutSessionId,
    values.stripeInvoiceId,
    values.stripeHostedInvoiceUrl,
    values.stripeInvoicePdf,
    values.stripeReceiptUrl,
  ];
  if (executor) {
    await executor.query(sql, params);
  } else {
    await query(sql, params);
  }
}

export async function syncStripeTopupInvoiceDocument(
  fields: TopupDocumentFields & { stripePaymentIntentId?: string | null },
  scope: StripeMerchantScope = {},
): Promise<boolean> {
  if (!process.env.DATABASE_URL) return false;
  const paymentIntentId = normalizeStripeId(fields.stripePaymentIntentId);
  const invoiceId = normalizeStripeId(fields.stripeInvoiceId);
  if (!paymentIntentId && !invoiceId) return false;

  const identities: ReadonlyArray<readonly [ReceiptIdentityColumn, string | null]> = [
    ['stripe_payment_intent_id', paymentIntentId],
    ['stripe_invoice_id', invoiceId],
  ];
  for (const [column, value] of identities) {
    if (!value) continue;
    const receipt = await findCanonicalTopupReceipt({ query }, column, value, scope);
    if (!receipt) continue;
    await updateTopupDocumentFields(receipt.id, fields);
    return true;
  }
  return false;
}

async function requireSpanishCheckoutAttempt(executor: QueryExecutor, input: {
  attemptId?: string;
  userId: string;
  livemode?: boolean;
  amountCents: number;
  currency: string;
  sessionId?: string | null;
}): Promise<string> {
  if (!input.attemptId || !/^[1-9][0-9]{0,14}$/.test(input.attemptId) || input.livemode === undefined) {
    throw new Error('Spanish top-up has no valid checkout attempt or mode.');
  }
  const rows = await executor.query<{ stripe_checkout_session_id: string }>(
    `SELECT stripe_checkout_session_id FROM checkout_attempts
       WHERE id = $1 AND user_id = $2 AND amount_cents = $3
         AND metadata->>'stripe_merchant' = 'es' AND metadata->>'stripe_livemode' = $4
         AND metadata->>'currency' = $5 AND stripe_checkout_session_id IS NOT NULL`,
    [input.attemptId, input.userId, input.amountCents, String(input.livemode), input.currency],
  );
  const sessionId = rows[0]?.stripe_checkout_session_id;
  if (!sessionId || (input.sessionId && input.sessionId !== sessionId)) {
    throw new Error('Spanish top-up is waiting for its matching checkout attempt.');
  }
  return sessionId;
}

export async function recordStripeTopup(
  input: CanonicalStripeTopupInput,
  options: { receiptsPriceOnly: boolean; stripeMerchant?: StripeMerchant }
): Promise<void> {
  const {
    userId,
    stripeLiveMode,
    checkoutAttemptId,
    walletAmountCents,
    walletCurrency,
    settlementAmountCents,
    settlementCurrency,
    paymentIntentId,
    chargeId,
    platformRevenueCents,
    destinationAcct,
    metadata,
    originalAmountCents,
    originalCurrency,
    fxRate,
    fxMarginBps,
    fxRateTimestamp,
    stripeCustomerId,
    stripeCheckoutSessionId,
    stripeInvoiceId,
    stripeHostedInvoiceUrl,
    stripeInvoicePdf,
    stripeReceiptUrl,
  } = input;
  const { receiptsPriceOnly, stripeMerchant = 'fr' } = options;
  const scope = { stripeMerchant, stripeLiveMode };
  const walletCurrencyUpper = walletCurrency ? walletCurrency.toUpperCase() : 'USD';
  const normalizedWalletAmount = Math.max(0, Math.round(walletAmountCents));
  const settlementCurrencyUpper = settlementCurrency ? settlementCurrency.toUpperCase() : walletCurrencyUpper;
  const normalizedSettlementAmount = settlementAmountCents != null ? Math.max(0, Math.round(settlementAmountCents)) : null;
  if (normalizedWalletAmount <= 0) return;

  if (!process.env.DATABASE_URL) {
    recordMockWalletTopUp(userId, normalizedWalletAmount, paymentIntentId, chargeId);
    console.log('[stripe-webhook] Recorded wallet top-up (mock)', {
      userId,
      amountCents: normalizedWalletAmount,
      currency: walletCurrencyUpper,
      paymentIntentId,
      chargeId,
    });
    return;
  }

  // A configured database is authoritative; failures must reach webhook rollback/retry.
  await ensureBillingSchema();

  try {
    const documentFields = {
      stripePaymentIntentId: paymentIntentId ?? null,
      stripeChargeId: chargeId ?? null,
      stripeCustomerId: stripeCustomerId ?? null,
      stripeCheckoutSessionId: stripeCheckoutSessionId ?? null,
      stripeInvoiceId: stripeInvoiceId ?? null,
      stripeHostedInvoiceUrl: stripeHostedInvoiceUrl ?? null,
      stripeInvoicePdf: stripeInvoicePdf ?? null,
      stripeReceiptUrl: stripeReceiptUrl ?? null,
    };

    const persistenceResult = await withDbTransaction(async (executor) => {
      const isFirstWalletTopup = await lockAndResolveFirstWalletTopup(executor, userId);
      if (stripeMerchant === 'es') {
        documentFields.stripeCheckoutSessionId = await requireSpanishCheckoutAttempt(executor, {
          attemptId: checkoutAttemptId, userId, livemode: stripeLiveMode, amountCents: normalizedWalletAmount,
          currency: settlementCurrencyUpper, sessionId: stripeCheckoutSessionId,
        });
      }

      const receiptIdentities: ReadonlyArray<readonly [ReceiptIdentityColumn, string | null | undefined]> = [
        ['stripe_payment_intent_id', paymentIntentId],
        ['stripe_charge_id', chargeId],
        ['stripe_checkout_session_id', documentFields.stripeCheckoutSessionId],
        ['stripe_invoice_id', stripeInvoiceId],
      ];
      for (const [column, value] of receiptIdentities) {
        if (!value) continue;
        const existing = await findCanonicalTopupReceipt(executor, column, value, scope);
        if (existing) {
          if (existing.userId !== userId || (paymentIntentId && existing.paymentIntentId && existing.paymentIntentId !== paymentIntentId)) {
            throw new Error('Stripe top-up conflicts with the identity of an existing wallet receipt.');
          }
          await updateTopupDocumentFields(existing.id, documentFields, executor);
          return { kind: 'duplicate' as const, receipt: existing };
        }
      }

      const isFirstExternalPayment = stripeLiveMode === true
        ? await resolveFirstExternalPaymentUnderWalletLock(executor, userId) : null;
      const combinedMetadata = {
        ...(metadata ?? {}),
        stripe_merchant: stripeMerchant,
        stripe_livemode: stripeLiveMode ?? null,
        ga4_outbox_version: '1',
        first_recorded_external_payment: isFirstExternalPayment === null ? 'unknown' : String(isFirstExternalPayment),
        first_wallet_topup: String(isFirstWalletTopup),
        wallet_amount_cents: normalizedWalletAmount,
        wallet_currency: walletCurrencyUpper,
        settlement_amount_cents: normalizedSettlementAmount,
        settlement_currency: settlementCurrencyUpper,
      };

      const rows = await executor.query<CanonicalStripeTopupReceiptRow>(
        `INSERT INTO app_receipts (
         user_id,
         type,
         amount_cents,
         currency,
         description,
         metadata,
         stripe_payment_intent_id,
         stripe_charge_id,
         platform_revenue_cents,
         destination_acct,
         original_amount_cents,
         original_currency,
         fx_rate,
         fx_margin_bps,
         fx_rate_timestamp,
         stripe_customer_id,
         stripe_checkout_session_id,
         stripe_invoice_id,
         stripe_hosted_invoice_url,
         stripe_invoice_pdf,
         stripe_receipt_url,
         stripe_document_synced_at
       )
       VALUES ($1, 'topup', $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, CASE WHEN $15::text IS NOT NULL OR $16::text IS NOT NULL OR $17::text IS NOT NULL OR $18::text IS NOT NULL OR $19::text IS NOT NULL OR $20::text IS NOT NULL THEN NOW() ELSE NULL END)
       ON CONFLICT DO NOTHING
       RETURNING id::text AS id, user_id, amount_cents, currency, created_at`,
        [
          userId,
          normalizedWalletAmount,
          walletCurrencyUpper,
          'Wallet top-up',
          combinedMetadata,
          paymentIntentId ?? null,
          chargeId ?? null,
          receiptsPriceOnly ? null : platformRevenueCents ?? null,
          destinationAcct ?? null,
          originalAmountCents ?? normalizedSettlementAmount ?? normalizedWalletAmount,
          originalCurrency ? originalCurrency.toUpperCase() : settlementCurrencyUpper,
          fxRate ?? null,
          fxMarginBps ?? null,
          fxRateTimestamp ? new Date(fxRateTimestamp) : null,
          documentFields.stripeCustomerId,
          documentFields.stripeCheckoutSessionId,
          documentFields.stripeInvoiceId,
          documentFields.stripeHostedInvoiceUrl,
          documentFields.stripeInvoicePdf,
          documentFields.stripeReceiptUrl,
        ]
      );

      if (rows.length === 0) {
        for (const [column, value] of receiptIdentities) {
          if (!value) continue;
          const existing = await findCanonicalTopupReceipt(executor, column, value, scope);
          if (existing) {
            if (existing.userId !== userId || (paymentIntentId && existing.paymentIntentId && existing.paymentIntentId !== paymentIntentId)) {
              throw new Error('Stripe top-up conflicts with the identity of an existing wallet receipt.');
            }
            await updateTopupDocumentFields(existing.id, documentFields, executor);
            return { kind: 'duplicate' as const, receipt: existing };
          }
        }
        throw new Error('Stripe top-up conflicted with an existing receipt outside its account or mode.');
      }

      await enqueueGa4WalletReceiptSafely(executor, String(rows[0].id));

      return {
        kind: 'inserted' as const,
        receipt: toCanonicalReceipt(rows[0]),
        combinedMetadata,
        isFirstWalletTopup,
        isFirstExternalPayment,
      };
    });

    if (persistenceResult.receipt) {
      await recordConfirmedMcpWalletFunding({
        receiptId: persistenceResult.receipt.id,
        userId: persistenceResult.receipt.userId,
        amountCents: persistenceResult.receipt.amountCents,
        currency: persistenceResult.receipt.currency,
        occurredAt: persistenceResult.receipt.occurredAt,
      }, {
        executor: { query },
        conversionWindowSeconds: resolveMcpTrialToWalletWindowSeconds(),
      });
    }

    if (persistenceResult.kind === 'duplicate') {
      console.log('[stripe-webhook] Skipped duplicate wallet top-up', {
        userId,
        amountCents: normalizedWalletAmount,
        currency: walletCurrencyUpper,
        paymentIntentId,
        chargeId,
      });
      return;
    }

    const resolvedCurrency = normalizeCurrencyCode(walletCurrencyUpper.toLowerCase());
    if (resolvedCurrency) {
      await ensureUserPreferredCurrency(userId, resolvedCurrency);
    }

    console.log('[stripe-webhook] Recorded wallet top-up', {
      userId,
      amountCents: normalizedWalletAmount,
      currency: walletCurrencyUpper,
      settlementAmountCents: normalizedSettlementAmount,
      settlementCurrency: settlementCurrencyUpper,
      paymentIntentId,
      chargeId,
      platformRevenueCents,
      destinationAcct,
    });
  } catch (error) {
    console.error('[stripe-webhook] Top-up handling failed; delivery must be retried', error);
    throw error;
  }
}
