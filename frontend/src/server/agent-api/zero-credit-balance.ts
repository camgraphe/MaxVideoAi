import { customerDisplayPrice } from '@/lib/customer-price-presentation';
import { AgentApiError } from './errors';

export const ZERO_CREDIT_BALANCE_REASON = 'ZERO_CREDIT_BALANCE';

// Reconstruct the public amount even at the directory boundary. Never relay
// arbitrary error fields, formatted strings, internal prices or destinations.
function validatedEstimate(value: unknown) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { amountCents, currency } = value as Record<string, unknown>;
  if (typeof amountCents !== 'number' || !Number.isSafeInteger(amountCents) || amountCents <= 0
    || typeof currency !== 'string' || !/^[A-Z]{3}$/u.test(currency)) return null;
  const price = customerDisplayPrice(amountCents, currency);
  return price.formattedAmount ? price : null;
}

export function zeroCreditPreparation(cost: unknown) {
  const costEstimate = validatedEstimate(cost);
  const amount = costEstimate
    ? ' Current estimate for this setup is ' + costEstimate.formattedAmount + ' ' + costEstimate.currency + '.'
    : '';
  return {
    message: 'Your MaxVideoAI balance is 0 credits. Rendering requires available MaxVideoAI credits.'
      + amount + ' No quote was saved or render started. Keep the brief and settings. Give a reusable prompt or shot plan here. Do not ask for approval.',
    nextAction: {
      type: 'continue_planning',
      reason: ZERO_CREDIT_BALANCE_REASON,
      balanceCents: 0,
      quoteCreated: false,
      canConfirm: false,
      ...(costEstimate ? { costEstimate } : {}),
    },
  };
}

export function assertWalletHasCredits(balanceCents: number, amountCents: number, currency: string): void {
  if (balanceCents === 0) {
    const { message, nextAction } = zeroCreditPreparation({ amountCents, currency });
    throw new AgentApiError('INSUFFICIENT_FUNDS', message, false, nextAction);
  }
}
