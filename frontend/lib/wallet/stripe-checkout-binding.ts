import type { Stripe, StripeConstructorOptions } from '@stripe/stripe-js';

export function checkoutPublishableKey(value: unknown): string | undefined | null {
  if (value === undefined) return undefined;
  return typeof value === 'string' && /^pk_(live|test)_[a-zA-Z0-9_]+$/.test(value) ? value : null;
}

export function loadStripeCheckoutAccount(
  key: string,
  locale: StripeConstructorOptions['locale'],
): Promise<Stripe | null> {
  return import('@stripe/stripe-js').then(({ loadStripe }) => loadStripe(key, { locale }));
}
