import type Stripe from 'stripe';
import type { StripeMerchant } from '@/server/stripe-merchant';
import { recordAsyncCheckoutFailure } from '@/server/stripe-wallet-transition';

import { runStripeEvent } from './stripe-webhook-event-state';
import { handleChargeFailed, handlePaymentIntentFailed } from './stripe-webhook-failed-payments';
import { handleChargeRefunded } from './stripe-webhook-refunds';
import { handleInvoicePaid } from './stripe-webhook-invoice-events';
import {
  handleCheckoutSessionCompleted,
  handlePaymentIntentSucceeded,
} from './stripe-webhook-topup-events';
import { replayMcpTopupAttributionForProcessedEvent } from './stripe-webhook-mcp-attribution';

const HANDLED_EVENT_TYPES = new Set([
  'checkout.session.completed',
  'checkout.session.async_payment_succeeded',
  'checkout.session.async_payment_failed',
  'payment_intent.succeeded',
  'invoice.paid',
  'payment_intent.payment_failed',
  'charge.refunded',
  'charge.failed',
]);

export type StripeWebhookEventResult = 'handled' | 'unhandled' | 'duplicate';

export type StripeWebhookEventProcessorDependencies = {
  runStripeEvent: typeof runStripeEvent;
  replayMcpTopupAttribution: typeof replayMcpTopupAttributionForProcessedEvent;
  handleCheckoutSessionCompleted: typeof handleCheckoutSessionCompleted;
  handleInvoicePaid: typeof handleInvoicePaid;
  recordAsyncCheckoutFailure?: typeof recordAsyncCheckoutFailure;
  handlePaymentIntentSucceeded: typeof handlePaymentIntentSucceeded;
  handlePaymentIntentFailed: typeof handlePaymentIntentFailed;
  handleChargeRefunded: typeof handleChargeRefunded;
  handleChargeFailed: typeof handleChargeFailed;
};

export type StripeWebhookEventProcessorOptions = {
  stripe: Stripe;
  receiptsPriceOnly: boolean;
  stripeMerchant?: StripeMerchant;
};

export type StripeWebhookEventProcessor = (
  event: Stripe.Event,
  options: StripeWebhookEventProcessorOptions
) => Promise<StripeWebhookEventResult>;

export function createStripeWebhookEventProcessor(
  dependencies: StripeWebhookEventProcessorDependencies
): StripeWebhookEventProcessor {
  return async function processEvent(
    event: Stripe.Event,
    options: StripeWebhookEventProcessorOptions
  ): Promise<StripeWebhookEventResult> {
    if (!HANDLED_EVENT_TYPES.has(event.type)) {
      console.log('[stripe-webhook] Unhandled event type', event.type);
      return 'unhandled';
    }

    const result = await dependencies.runStripeEvent(event, async () => {
      switch (event.type) {
        case 'checkout.session.completed':
        case 'checkout.session.async_payment_succeeded':
          await dependencies.handleCheckoutSessionCompleted(
            event.data.object as Stripe.Checkout.Session,
            options
          );
          break;
        case 'checkout.session.async_payment_failed':
          await dependencies.recordAsyncCheckoutFailure?.(
            event.data.object as Stripe.Checkout.Session, options.stripeMerchant ?? 'fr',
          );
          break;
        case 'invoice.paid':
          await dependencies.handleInvoicePaid(event.data.object as Stripe.Invoice, options);
          break;
        case 'payment_intent.succeeded':
          await dependencies.handlePaymentIntentSucceeded(
            event.data.object as Stripe.PaymentIntent,
            options
          );
          break;
        case 'payment_intent.payment_failed':
          await dependencies.handlePaymentIntentFailed(event, options.stripe, options.stripeMerchant);
          break;
        case 'charge.refunded':
          await dependencies.handleChargeRefunded(event, options.stripe);
          break;
        case 'charge.failed':
          await dependencies.handleChargeFailed(event, options.stripe, options.stripeMerchant);
          break;
      }
    }, { stripeMerchant: options.stripeMerchant });
    if (result === 'duplicate') {
      console.log('[stripe-webhook] Skipping duplicate event', { eventId: event.id, type: event.type });
      try {
        await dependencies.replayMcpTopupAttribution(event, { stripeMerchant: options.stripeMerchant });
      } catch (error) {
        console.warn('[stripe-webhook] MCP attribution replay unavailable', {
          eventId: event.id,
          error,
        });
      }
      return 'duplicate';
    }

    return result;
  };
}

export const processStripeWebhookEvent = createStripeWebhookEventProcessor({
  runStripeEvent,
  replayMcpTopupAttribution: replayMcpTopupAttributionForProcessedEvent,
  handleCheckoutSessionCompleted,
  handleInvoicePaid,
  recordAsyncCheckoutFailure,
  handlePaymentIntentSucceeded,
  handlePaymentIntentFailed,
  handleChargeRefunded,
  handleChargeFailed,
});
