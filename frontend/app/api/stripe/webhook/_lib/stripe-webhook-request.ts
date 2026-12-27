import { NextResponse } from 'next/server';
import Stripe from 'stripe';
import { isDatabaseConfigured } from '@/lib/db';
import { receiptsPriceOnlyEnabled } from '@/lib/env';
import { STRIPE_DOCUMENT_API_VERSION, stripeKeyLivemode, type StripeMerchant } from '@/server/stripe-merchant';
import { processStripeWebhookEvent } from './stripe-webhook-event-processor';

type StripeWebhookCredentials = {
  merchant: StripeMerchant;
  secretKey?: string;
  signingSecret?: string;
};

export function createStripeWebhookPostHandler({
  merchant,
  secretKey,
  signingSecret,
}: StripeWebhookCredentials) {
  const stripe = secretKey ? new Stripe(secretKey, { apiVersion: STRIPE_DOCUMENT_API_VERSION }) : null;
  const livemode = stripeKeyLivemode(secretKey);
  const receiptsPriceOnly = receiptsPriceOnlyEnabled();

  return async function POST(request: Request) {
    if (!stripe || !signingSecret || (merchant === 'es' && livemode === null)
      || (process.env.VERCEL_ENV === 'production' && livemode !== true)) {
      return NextResponse.json({ error: 'Stripe not configured' }, { status: 501 });
    }

    const signature = request.headers.get('stripe-signature');
    if (!signature) {
      return NextResponse.json({ error: 'Missing stripe-signature header' }, { status: 400 });
    }

    let event: Stripe.Event;
    try {
      const rawBody = Buffer.from(await request.arrayBuffer());
      event = stripe.webhooks.constructEvent(rawBody, signature, signingSecret);
    } catch {
      console.warn('[stripe-webhook] Signature verification failed', { merchant });
      return new NextResponse('Invalid webhook signature', { status: 400 });
    }

    const object = event.data.object as {
      livemode?: boolean;
      metadata?: { kind?: string; stripe_merchant?: string };
    };
    const declaredMerchant = object.metadata?.kind === 'topup' ? object.metadata.stripe_merchant : undefined;
    if ((livemode !== null && event.livemode !== livemode)
      || (object.livemode !== undefined && object.livemode !== event.livemode)
      || (declaredMerchant && declaredMerchant !== merchant)
      || (merchant === 'es' && event.account)) {
      return NextResponse.json({ error: 'Wrong Stripe account or mode' }, { status: 400 });
    }
    if (merchant === 'es' && !isDatabaseConfigured()) {
      return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
    }

    try {
      const result = await processStripeWebhookEvent(event, {
        stripe,
        receiptsPriceOnly,
        stripeMerchant: merchant,
      });
      if (result === 'duplicate') {
        return NextResponse.json({ received: true, duplicate: true });
      }
      return NextResponse.json({ received: true });
    } catch (error) {
      console.error('[stripe-webhook] Handler error', { merchant, error });
      return NextResponse.json({ error: 'Webhook handler failure' }, { status: 500 });
    }
  };
}
