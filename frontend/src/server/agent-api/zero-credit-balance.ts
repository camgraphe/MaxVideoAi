import { AgentApiError } from './errors';

export const ZERO_CREDIT_BALANCE_REASON = 'ZERO_CREDIT_BALANCE';

export const ZERO_CREDIT_BALANCE_MESSAGE =
  'Your MaxVideoAI balance is 0 credits. Rendering requires available MaxVideoAI credits. You can keep your brief and settings and continue planning in this chat.';

export const ZERO_CREDIT_BALANCE_ACTION = Object.freeze({
  type: 'continue_planning',
  reason: ZERO_CREDIT_BALANCE_REASON,
  balanceCents: 0,
});

export function assertWalletHasCredits(balanceCents: number): void {
  if (balanceCents === 0) {
    throw new AgentApiError('INSUFFICIENT_FUNDS', ZERO_CREDIT_BALANCE_MESSAGE, false, ZERO_CREDIT_BALANCE_ACTION);
  }
}
