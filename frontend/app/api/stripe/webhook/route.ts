import { ENV } from '@/lib/env';
import { createStripeWebhookPostHandler } from './_lib/stripe-webhook-request';

export const runtime = 'nodejs';

export const POST = createStripeWebhookPostHandler({
  merchant: 'fr',
  secretKey: ENV.STRIPE_SECRET_KEY,
  signingSecret: ENV.STRIPE_WEBHOOK_SECRET,
});
