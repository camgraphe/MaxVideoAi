import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import test from 'node:test';

const routePath = 'frontend/app/api/stripe/webhook/route.ts';
const requestPath = 'frontend/app/api/stripe/webhook/_lib/stripe-webhook-request.ts';
const spanishRoutePath = 'frontend/app/api/stripe/webhook/es/route.ts';
const eventStatePath = 'frontend/app/api/stripe/webhook/_lib/stripe-webhook-event-state.ts';
const failedPaymentsPath = 'frontend/app/api/stripe/webhook/_lib/stripe-webhook-failed-payments.ts';
const refundsPath = 'frontend/app/api/stripe/webhook/_lib/stripe-webhook-refunds.ts';
const documentsPath = 'frontend/app/api/stripe/webhook/_lib/stripe-webhook-documents.ts';
const invoiceEventsPath = 'frontend/app/api/stripe/webhook/_lib/stripe-webhook-invoice-events.ts';
const topupEventsPath = 'frontend/app/api/stripe/webhook/_lib/stripe-webhook-topup-events.ts';
const topupPersistencePath = 'frontend/app/api/stripe/webhook/_lib/stripe-webhook-topup-persistence.ts';
const mcpAttributionPath = 'frontend/app/api/stripe/webhook/_lib/stripe-webhook-mcp-attribution.ts';
const processorPath = 'frontend/app/api/stripe/webhook/_lib/stripe-webhook-event-processor.ts';

test('Stripe webhook event idempotency has one route-local owner', () => {
  assert.equal(existsSync(eventStatePath), true);
  assert.equal(existsSync(processorPath), true);
  const route = readFileSync(routePath, 'utf8');
  const processor = readFileSync(processorPath, 'utf8');
  const eventState = readFileSync(eventStatePath, 'utf8');

  assert.match(processor, /from ['"]\.\/stripe-webhook-event-state['"]/);
  assert.doesNotMatch(route, /stripe_webhook_events/);
  assert.match(eventState, /export async function runStripeEvent/);
  assert.match(processor, /dependencies\.runStripeEvent\(event,/);
  assert.doesNotMatch(processor, /beginStripeEvent|markStripeEventProcessed|rollbackStripeEvent/);
  assert.match(eventState, /ON CONFLICT \(event_id\) DO NOTHING/);
});

test('failed-payment protection and refund analytics have separate owners', () => {
  assert.equal(existsSync(failedPaymentsPath), true);
  assert.equal(existsSync(refundsPath), true);
  assert.equal(existsSync(processorPath), true);
  const route = readFileSync(routePath, 'utf8');
  const processor = readFileSync(processorPath, 'utf8');
  const failedPayments = readFileSync(failedPaymentsPath, 'utf8');
  const refunds = readFileSync(refundsPath, 'utf8');

  assert.match(processor, /stripe-webhook-failed-payments/);
  assert.match(processor, /stripe-webhook-refunds/);
  assert.doesNotMatch(route, /FAILED_CARD_ATTEMPT_LIMIT|topup_refunded/);
  assert.match(failedPayments, /const FAILED_CARD_ATTEMPT_LIMIT = CHECKOUT_GUARD_LIMITS.failedCardAttempts/);
  assert.match(readFileSync('frontend/server/checkout-guard-policy.ts', 'utf8'), /failedCardAttempts: 5/);
  assert.match(failedPayments, /stripe_checkout_session_expired_for_failed_cards/);
  assert.match(failedPayments, /from ['"]\.\/stripe-webhook-failed-card-history['"]/);
  assert.doesNotMatch(route, /stripe-webhook-failed-card-history/);
  assert.match(refunds, /name: 'topup_refunded'/);
});

test('successful Stripe events share one canonical top-up persistence owner', () => {
  for (const path of [documentsPath, topupEventsPath, topupPersistencePath]) {
    assert.equal(existsSync(path), true);
  }
  const route = readFileSync(routePath, 'utf8');
  const topupEvents = readFileSync(topupEventsPath, 'utf8');
  const persistence = readFileSync(topupPersistencePath, 'utf8');

  assert.equal((topupEvents.match(/recordStripeTopup\(/g) ?? []).length, 2);
  assert.match(persistence, /withDbTransaction/);
  assert.match(persistence, /lockAndResolveFirstWalletTopup/);
  assert.match(persistence, /enqueueGa4WalletReceiptSafely/);
  assert.doesNotMatch(persistence, /sendGa4Event/);
  assert.doesNotMatch(route, /recordStripeTopup|withDbTransaction|topup_completed/);
});

test('processed event replay is measurement-only and cannot mutate wallet receipts', () => {
  assert.equal(existsSync(mcpAttributionPath), true);
  const processor = readFileSync(processorPath, 'utf8');
  const replay = readFileSync(mcpAttributionPath, 'utf8');

  assert.match(processor, /replayMcpTopupAttributionForProcessedEvent/);
  assert.match(replay, /SELECT id::text AS id[\s\S]*FROM app_receipts/i);
  assert.match(replay, /recordConfirmedMcpWalletFunding/);
  assert.doesNotMatch(replay, /(?:INSERT INTO|UPDATE|DELETE FROM) app_receipts/i);
  assert.doesNotMatch(replay, /recordStripeTopup|recordMockWalletTopUp|stripe\.charges/);
});

test('Stripe webhook endpoints pin the merchant and share a raw-signature boundary', () => {
  const french = readFileSync(routePath, 'utf8');
  const spanish = readFileSync(spanishRoutePath, 'utf8');
  const request = readFileSync(requestPath, 'utf8');

  assert.match(french, /merchant: 'fr'/);
  assert.match(spanish, /merchant: 'es'/);
  assert.match(french, /createStripeWebhookPostHandler/);
  assert.match(spanish, /createStripeWebhookPostHandler/);
  assert.match(request, /request\.arrayBuffer\(\)/);
  assert.match(request, /request\.headers\.get\('stripe-signature'\)/);
  assert.match(request, /stripe\.webhooks\.constructEvent/);
  assert.match(request, /processStripeWebhookEvent/);
  assert.doesNotMatch(request, /\b(?:SELECT|INSERT|UPDATE|DELETE)\b/);
  assert.doesNotMatch(request, /sendGa4Event|recordMockWalletTopUp|withDbTransaction/);
});

test('Stripe webhook modules stay focused instead of creating a new catch-all', () => {
  for (const path of [
    eventStatePath,
    failedPaymentsPath,
    'frontend/app/api/stripe/webhook/_lib/stripe-webhook-failed-card-history.ts',
    refundsPath,
    documentsPath,
    invoiceEventsPath,
    topupEventsPath,
    topupPersistencePath,
    mcpAttributionPath,
    processorPath,
  ]) {
    assert.equal(existsSync(path), true);
    const lineCount = readFileSync(path, 'utf8').split('\n').length;
    assert.ok(lineCount < 500, `${path} must stay below 500 lines, got ${lineCount}`);
  }
});
