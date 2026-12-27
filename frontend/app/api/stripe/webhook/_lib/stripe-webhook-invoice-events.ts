import type Stripe from 'stripe';
import type { StripeMerchant } from '@/server/stripe-merchant';

import { invoiceDocumentFields, normalizeStripeId } from './stripe-webhook-documents';
import { syncStripeTopupInvoiceDocument } from './stripe-webhook-topup-persistence';

type InvoiceWithPayments = Stripe.Invoice & {
  payments?: {
    has_more: boolean;
    data: Array<{
      status: string;
      payment: { type: string; payment_intent?: string | { id: string } | null };
    }>;
  };
};

type InvoicePaidOptions = {
  stripe?: Pick<Stripe, 'invoices'>;
  stripeMerchant?: StripeMerchant;
};

function expandedInvoicePaymentIntent(invoice: InvoiceWithPayments): string | null {
  const payments = invoice.payments;
  if (!payments || payments.has_more) return null;
  const paid = payments.data.filter(link => link.status === 'paid');
  if (paid.length !== 1 || paid[0].payment.type !== 'payment_intent') return null;
  return normalizeStripeId(paid[0].payment.payment_intent);
}

export function buildInvoiceDocumentSyncFields(invoice: InvoiceWithPayments) {
  return {
    stripePaymentIntentId: normalizeStripeId(invoice.payment_intent) ?? expandedInvoicePaymentIntent(invoice),
    stripeCustomerId: normalizeStripeId(invoice.customer),
    ...invoiceDocumentFields(invoice),
  };
}

export function createInvoicePaidHandler(
  syncDocument: typeof syncStripeTopupInvoiceDocument = syncStripeTopupInvoiceDocument,
) {
  return async function invoicePaid(invoice: InvoiceWithPayments, options: InvoicePaidOptions = {}): Promise<void> {
    const fields = buildInvoiceDocumentSyncFields(invoice);
    const scope = {
      stripeMerchant: options.stripeMerchant,
      stripeLiveMode: typeof invoice.livemode === 'boolean' ? invoice.livemode : undefined,
    };
    if (await syncDocument(fields, scope)) return;
    if (invoice.metadata?.kind !== 'topup') return;

    // Basil invoices omit both the legacy payment intent and unexpanded payments.
    // The pinned document client can retrieve the legacy reference from this merchant.
    if (!fields.stripePaymentIntentId && !invoice.payments && options.stripe) {
      const currentInvoice = await options.stripe.invoices.retrieve(invoice.id);
      const paymentIntentId = normalizeStripeId(currentInvoice.payment_intent);
      if (paymentIntentId && await syncDocument({ ...fields, stripePaymentIntentId: paymentIntentId }, scope)) return;
    }

    // Stripe does not guarantee delivery order. Keep the document update retryable until the top-up exists.
    throw new Error('Wallet top-up receipt is not yet available for invoice synchronization.');
  };
}

export const handleInvoicePaid = createInvoicePaidHandler();
