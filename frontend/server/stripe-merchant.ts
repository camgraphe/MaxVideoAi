import { ENV } from '@/lib/env';

export type StripeMerchant = 'fr' | 'es';

export type StripeMerchantScope = {
  stripeMerchant?: StripeMerchant;
  stripeLiveMode?: boolean;
};

export const STRIPE_DOCUMENT_API_VERSION = '2023-10-16';

export function stripeKeyLivemode(secretKey: string | undefined): boolean | null {
  if (/^(sk|rk)_live_/.test(secretKey ?? '')) return true;
  if (/^(sk|rk)_test_/.test(secretKey ?? '')) return false;
  return null;
}

export function distinctSpanishStripeSecret(
  frenchKey: string | undefined,
  spanishKey: string | undefined,
): string | undefined {
  const frenchMode = stripeKeyLivemode(frenchKey);
  const spanishMode = stripeKeyLivemode(spanishKey);
  if (spanishMode === null || frenchKey === spanishKey) return undefined;
  if (frenchMode !== null && frenchMode !== spanishMode) return undefined;
  if (process.env.VERCEL_ENV === 'production' && !spanishMode) return undefined;
  return spanishKey;
}

export type StripeMerchantCredentials = {
  secretKey: string;
  publishableKey: string | undefined;
  signingSecret: string | undefined;
  accountId: string | undefined;
  livemode: boolean;
};

export function stripeMerchantCredentials(merchant: StripeMerchant): StripeMerchantCredentials | null {
  const french = merchant === 'fr';
  const secretKey = french ? ENV.STRIPE_SECRET_KEY : distinctSpanishStripeSecret(ENV.STRIPE_SECRET_KEY, ENV.STRIPE_ES_SECRET_KEY);
  const livemode = stripeKeyLivemode(secretKey);
  if (!secretKey || livemode === null || (process.env.VERCEL_ENV === 'production' && !livemode)) return null;
  return {
    secretKey,
    livemode,
    publishableKey: french ? process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY : ENV.STRIPE_ES_PUBLISHABLE_KEY,
    signingSecret: french ? ENV.STRIPE_WEBHOOK_SECRET :
      ENV.STRIPE_ES_WEBHOOK_SECRET !== ENV.STRIPE_WEBHOOK_SECRET ? ENV.STRIPE_ES_WEBHOOK_SECRET : undefined,
    accountId: french ? ENV.STRIPE_FR_ACCOUNT_ID : ENV.STRIPE_ES_ACCOUNT_ID,
  };
}

export function stripeMerchantFromStorage(value: string | null | undefined): StripeMerchant | null {
  if (value === 'es') return 'es';
  return value == null || value === 'fr' ? 'fr' : null;
}

export function storedStripeLivemode(mode: string | null | undefined, sessionId?: string | null): boolean | null {
  if (mode === 'true' || mode === 'false') return mode === 'true';
  if (sessionId?.startsWith('cs_live_')) return true;
  if (sessionId?.startsWith('cs_test_')) return false;
  return null;
}
