import { ENV } from '@/lib/env';
import { distinctSpanishStripeSecret } from '@/server/stripe-merchant';
import { createStripeWebhookPostHandler } from '../_lib/stripe-webhook-request';

export const runtime = 'nodejs';

export const POST = createStripeWebhookPostHandler({
  merchant: 'es',
  secretKey: distinctSpanishStripeSecret(ENV.STRIPE_SECRET_KEY, ENV.STRIPE_ES_SECRET_KEY),
  signingSecret: ENV.STRIPE_ES_WEBHOOK_SECRET !== ENV.STRIPE_WEBHOOK_SECRET ? ENV.STRIPE_ES_WEBHOOK_SECRET : undefined,
});
