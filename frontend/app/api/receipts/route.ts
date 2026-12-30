import { withLegacyGenerationFailures } from '@/server/legacy-generation-failures';
import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { isDatabaseConfigured, query } from '@/lib/db';
import { ENV } from '@/lib/env';
import { resolveStripeBillingDocument } from '@/lib/stripe-receipts';
import { getRouteAuthContext } from '@/lib/supabase-ssr';
import { localizeGenerationRefundDescription } from '@/lib/generation-failure-messages';
import { getVideoFailureCodeFromSettingsSnapshot } from '@/lib/video-failure-codes';
import { isStripeCheckoutSessionId } from '@/lib/wallet/checkout-return';
import { STRIPE_DOCUMENT_API_VERSION, distinctSpanishStripeSecret, storedStripeLivemode, stripeMerchantFromStorage, stripeKeyLivemode } from '@/server/stripe-merchant';

export const runtime = 'nodejs';

function stripeDocumentAccount(key: string | undefined) {
  return key ? { client: new Stripe(key, { apiVersion: STRIPE_DOCUMENT_API_VERSION }), livemode: stripeKeyLivemode(key) } : null;
}

const frenchStripe = stripeDocumentAccount(ENV.STRIPE_SECRET_KEY);
const spanishStripe = stripeDocumentAccount(
  distinctSpanishStripeSecret(ENV.STRIPE_SECRET_KEY, ENV.STRIPE_ES_SECRET_KEY),
);

export async function GET(req: NextRequest) {
  const databaseConfigured = isDatabaseConfigured();
  if (!databaseConfigured) {
    return NextResponse.json({ ok: true, receipts: [], nextCursor: null, mock: true });
  }

  const url = new URL(req.url);
  const checkoutSessionId = url.searchParams.get('checkoutSessionId');
  const cursor = url.searchParams.get('cursor');
  if (checkoutSessionId !== null && (!isStripeCheckoutSessionId(checkoutSessionId) || cursor !== null)) {
    return NextResponse.json({ error: 'Invalid checkout receipt request' }, { status: 400 });
  }
  const limit = checkoutSessionId === null ? Math.min(100, Math.max(1, Number(url.searchParams.get('limit') ?? '50'))) : 1;
  const scope = url.searchParams.get('scope') ?? 'activity';
  if (scope !== 'activity' && scope !== 'documents') {
    return NextResponse.json({ error: 'Invalid receipt scope' }, { status: 400 });
  }

  const { userId } = await getRouteAuthContext(req);
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const params: Array<string | number> = [userId];
  let where = 'WHERE user_id = $1';
  if (checkoutSessionId !== null) {
    params.push(checkoutSessionId);
    const sessionParam = `$${params.length}`;
    where += ` AND type = 'topup' AND amount_cents > 0
      AND (stripe_checkout_session_id = ${sessionParam}
        OR (NULLIF(stripe_checkout_session_id, '') IS NULL
          AND COALESCE(metadata->>'sessionId', metadata->>'session_id') = ${sessionParam}))`;
  }
  if (scope === 'documents') {
    where += ` AND type = 'topup'
      AND (
        stripe_invoice_id IS NOT NULL
        OR stripe_hosted_invoice_url IS NOT NULL
        OR stripe_invoice_pdf IS NOT NULL
        OR stripe_receipt_url IS NOT NULL
        OR stripe_charge_id IS NOT NULL
        OR stripe_payment_intent_id IS NOT NULL
      )`;
  }
  if (cursor) {
    params.push(Number(cursor));
    where += ` AND id < $${params.length}`;
  }

  const orderBy = checkoutSessionId === null
    ? 'id DESC'
    : "NULLIF(stripe_checkout_session_id, '') IS NULL, id DESC";
  params.push(limit + 1);
  type ReceiptRow = {
    id: number;
    kind: string;
    amount_cents: number;
    original_amount_cents: number | null;
    original_currency: string | null;
    currency: string;
    description: string | null;
    created_at: string;
    job_id: string | null;
    surface: string | null;
    billing_product_key: string | null;
    tax_amount_cents: number | null;
    discount_amount_cents: number | null;
    stripe_payment_intent_id: string | null;
    stripe_checkout_session_id: string | null;
    stripe_charge_id: string | null;
    stripe_invoice_id: string | null;
    stripe_hosted_invoice_url: string | null;
    stripe_invoice_pdf: string | null;
    stripe_receipt_url: string | null;
    stripe_merchant: string | null;
    stripe_livemode: string | null;
    job_failure_snapshot: unknown;
  };

  let rows: ReceiptRow[];
  try {
    rows = await query<ReceiptRow>(
      `SELECT
         id,
         type AS kind,
         amount_cents,
         original_amount_cents,
         original_currency,
         currency,
         description,
         created_at,
         job_id,
         surface,
         billing_product_key,
         NULL::bigint AS tax_amount_cents,
         NULL::bigint AS discount_amount_cents,
         stripe_payment_intent_id,
         COALESCE(NULLIF(stripe_checkout_session_id, ''), metadata->>'sessionId', metadata->>'session_id') AS stripe_checkout_session_id,
         stripe_charge_id,
         stripe_invoice_id,
         stripe_hosted_invoice_url,
         stripe_invoice_pdf,
         stripe_receipt_url,
         metadata->>'stripe_merchant' AS stripe_merchant,
         metadata->>'stripe_livemode' AS stripe_livemode,
         CASE WHEN type = 'refund' THEN (
           SELECT jsonb_build_object(
             'providerFailure', jobs.settings_snapshot->'providerFailure',
             'submissionFailure', jobs.settings_snapshot->'submissionFailure'
           )
           FROM app_jobs AS jobs
           WHERE jobs.job_id = app_receipts.job_id AND jobs.user_id = app_receipts.user_id
           LIMIT 1
         ) END AS job_failure_snapshot
       FROM app_receipts
       ${where}
       ORDER BY ${orderBy}
       LIMIT $${params.length}`,
      params
    );
  } catch (error) {
    console.warn('[api/receipts] read failed', { type: error instanceof Error ? error.name : 'unknown' });
    return NextResponse.json({ ok: false, error: 'Payment history unavailable' }, { status: 503 });
  }

  const hasMore = rows.length > limit;
  const items = hasMore ? rows.slice(0, -1) : rows;
  const nextCursor = hasMore && checkoutSessionId === null ? String(items[items.length - 1].id) : null;

  const failures = await withLegacyGenerationFailures(items.map(row => ({
    job_id: row.job_id, user_id: userId, status: row.kind === 'refund' ? 'failed' : null,
    message: row.description, settings_snapshot: row.job_failure_snapshot,
  })));
  const sanitized = await Promise.all(
    items.map(async (row, index) => {
      const hasCachedInvoice = Boolean(row.stripe_hosted_invoice_url || row.stripe_invoice_pdf);
      const hasCachedReceiptWithoutInvoice = Boolean(row.stripe_receipt_url && !row.stripe_invoice_id);
      // Receipts written before the second merchant used the French key.
      const merchant = stripeMerchantFromStorage(row.stripe_merchant);
      const stripeAccount = merchant === 'fr' ? frenchStripe : merchant === 'es' ? spanishStripe : null;
      const receiptLivemode = storedStripeLivemode(row.stripe_livemode, row.stripe_checkout_session_id);
      const wrongMode = stripeAccount?.livemode != null && receiptLivemode !== null
        && receiptLivemode !== stripeAccount.livemode;
      // The return only needs the ledger entry. History can resolve a missing Stripe document separately.
      const lookupClient = checkoutSessionId !== null || hasCachedInvoice || hasCachedReceiptWithoutInvoice || wrongMode
        ? null
        : stripeAccount?.client ?? null;
      const document = await resolveStripeBillingDocument(lookupClient, {
        type: row.kind,
        stripeInvoiceId: row.stripe_invoice_id,
        stripeHostedInvoiceUrl: row.stripe_hosted_invoice_url,
        stripeInvoicePdf: row.stripe_invoice_pdf,
        stripeReceiptUrl: row.stripe_receipt_url,
        stripeChargeId: row.stripe_charge_id,
        stripePaymentIntentId: row.stripe_payment_intent_id,
      });

      return {
        id: row.id,
        type: row.kind,
        amount_cents: row.amount_cents,
        currency: row.currency,
        payment_amount_cents: row.kind === 'topup' ? row.original_amount_cents : null,
        payment_currency: row.kind === 'topup' ? row.original_currency : null,
        description: row.kind === 'refund'
          ? localizeGenerationRefundDescription(row.description, 'en', getVideoFailureCodeFromSettingsSnapshot(failures[index].settings_snapshot))
          : row.description,
        created_at: row.created_at,
        job_id: row.job_id,
        surface: row.surface,
        billing_product_key: row.billing_product_key,
        tax_amount_cents: row.tax_amount_cents ?? null,
        discount_amount_cents: row.discount_amount_cents ?? null,
        document_type: document?.type ?? null,
        document_label: document?.label ?? null,
        document_url: document?.url ?? null,
      };
    })
  );

  return NextResponse.json({ ok: true, receipts: sanitized, nextCursor });
}
