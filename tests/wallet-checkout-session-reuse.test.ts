import assert from 'node:assert/strict';

import {
  EXPRESS_CHECKOUT_REUSE_WINDOW_SECONDS,
  isReusableStripeCheckoutSession,
} from '../frontend/server/checkout-session-reuse';

const now = 1_800_000;
const attribution = {
  journey: {
    version: 1 as const,
    journeyId: '7df6d42a-4b70-4eca-82fe-3a320c4a6eb9',
    cohortWeek: '2026-W28',
    firstSource: 'google',
    firstMedium: 'cpc',
    lastSource: 'google',
    lastMedium: 'cpc',
  },
  fingerprint: 'a'.repeat(32),
};
const addressPolicy = { wallet_express_tax_address: '1' };
const openSession = {
  metadata: addressPolicy,
  clientSecret: 'cs_secret_123',
  created: 1_799_000,
  expiresAt: 1_801_000,
  now,
  paymentStatus: 'unpaid',
  status: 'open',
};
const openAIMetadata={openai_conversion_version:'1',openai_oppref:'opaque-click',openai_consent_at:'100',openai_click_at:'200',openai_policy_version:'current'};
assert.equal(isReusableStripeCheckoutSession({...openSession,metadata:{...addressPolicy,...openAIMetadata},openAIMetadata}),true);
assert.equal(isReusableStripeCheckoutSession({...openSession,metadata:{...addressPolicy,...openAIMetadata},openAIMetadata:{}}),false,'withdrawn ads consent cannot reuse a consented snapshot');
assert.equal(isReusableStripeCheckoutSession({...openSession,metadata:addressPolicy,openAIMetadata}),false,'a new ad click needs its own checkout attribution');
assert.equal(isReusableStripeCheckoutSession({...openSession,metadata:{...addressPolicy,...openAIMetadata},openAIMetadata:{...openAIMetadata,openai_oppref:'other-click'}}),false);
assert.equal(
  EXPRESS_CHECKOUT_REUSE_WINDOW_SECONDS,
  30 * 60,
  'Express Checkout should reuse sessions for most of the 31-minute Checkout Session TTL'
);

assert.equal(
  isReusableStripeCheckoutSession({
    metadata: addressPolicy,
    clientSecret: 'cs_secret_123',
    created: 1_799_000,
    expiresAt: 1_801_000,
    now,
    paymentStatus: 'unpaid',
    status: 'open',
  }),
  true,
  'an open unpaid session with a client secret can be reused'
);

assert.equal(
  isReusableStripeCheckoutSession({
    metadata: addressPolicy,
    clientSecret: 'cs_secret_123',
    created: 1_799_000,
    expiresAt: 1_801_000,
    now,
    paymentStatus: 'paid',
    status: 'complete',
  }),
  false,
  'a completed session must not be reused'
);

assert.equal(
  isReusableStripeCheckoutSession({
    metadata: addressPolicy,
    clientSecret: null,
    created: 1_799_000,
    expiresAt: 1_801_000,
    now,
    paymentStatus: 'unpaid',
    status: 'open',
  }),
  false,
  'a custom Checkout session without a client secret cannot be reused by Express Checkout'
);

assert.equal(
  isReusableStripeCheckoutSession({
    metadata: addressPolicy,
    clientSecret: 'cs_secret_123',
    created: 1_799_000,
    expiresAt: 1_799_999,
    now,
    paymentStatus: 'unpaid',
    status: 'open',
  }),
  false,
  'an expired session must not be reused'
);

assert.equal(isReusableStripeCheckoutSession({ ...openSession, metadata: {}, attribution }), false);
assert.equal(
  isReusableStripeCheckoutSession({
    ...openSession,
    metadata: {
      ...addressPolicy,
      journey_id: attribution.journey.journeyId,
      attribution_fingerprint: attribution.fingerprint,
      ga_session_id: '1788255000',
    },
    attribution,
  }),
  true,
  'a tab-specific GA4 session does not split the payable session when the journey matches'
);
assert.equal(
  isReusableStripeCheckoutSession({
    ...openSession,
    metadata: {
      ...addressPolicy,
      journey_id: attribution.journey.journeyId,
      attribution_fingerprint: 'b'.repeat(32),
    },
    attribution,
  }),
  false
);
assert.equal(isReusableStripeCheckoutSession({ ...openSession, metadata: addressPolicy, attribution: null }), true);
assert.equal(
  isReusableStripeCheckoutSession({
    ...openSession,
    metadata: {
      ...addressPolicy,
      journey_id: attribution.journey.journeyId,
      attribution_fingerprint: attribution.fingerprint,
    },
    attribution: null,
  }),
  false
);

assert.equal(isReusableStripeCheckoutSession({ ...openSession, metadata: {} }), false, 'a pre-fix session must not hide Google Pay again');
assert.equal(isReusableStripeCheckoutSession({ ...openSession, metadata: { wallet_express_tax_address: '0' } }), false);

const spanishSession = {
  ...openSession,
  stripeMerchant: 'es' as const,
  metadata: { ...addressPolicy, stripe_merchant: 'es' },
};
assert.equal(isReusableStripeCheckoutSession(spanishSession), false);
assert.equal(isReusableStripeCheckoutSession({ ...spanishSession, billingAddressCollection: 'auto' }), false);
assert.equal(isReusableStripeCheckoutSession({ ...spanishSession, billingAddressCollection: 'required' }), true);
assert.equal(isReusableStripeCheckoutSession({
  ...spanishSession, billingAddressCollection: 'required', metadata: { ...addressPolicy, stripe_merchant: 'fr' },
}), false);
