import type { AppLocale } from '@/i18n/locales';
import { createScopedPublicModelQuoter } from '@/server/pricing/quote-public-model-scenario';
import { previewEstimate } from './review';

export const models = [
  { id: 'seedance-2-5', name: 'Seedance 2.5' }, { id: 'happywan', name: 'HappyWan' },
  { id: 'wan-3', name: 'Wan 3' }, { id: 'kling-v4', name: 'Kling 4.0' },
] as const;

export type Estimate = { amount: string | null; sample: boolean };

export function createCinemaPrices(locale: AppLocale, quote = createScopedPublicModelQuoter()) {
  const prices = new Map<string, Promise<Estimate>>();
  const format = (amount: number, currency: string) =>
    new Intl.NumberFormat(({ en: 'en-US', fr: 'fr-FR', es: 'es-MX' })[locale],
      { style: 'currency', currency, minimumFractionDigits: 2 }).format(amount / 100);

  return (
    modelId: string, resolution: string, audio: boolean, mode = 't2v',
    clip?: { durationSec: number; referenceImageCount: number },
  ) => {
    const key = [modelId, mode, resolution, Number(audio),
      ...(clip ? [clip.durationSec, clip.referenceImageCount] : [])].join('/');
    const pending = prices.get(key);
    if (pending) return pending;
    const sample = previewEstimate(key);
    const result = sample ? Promise.resolve({ amount: format(sample, 'USD'), sample: true }) :
      quote({ modelId, mode, resolution, audio, aspectRatio: '16:9', ...(clip ?? { durationSec: 5 }) })
        .then(price => ({
          amount: price.status === 'exact' ? format(price.amountCents, price.currency) : null,
          sample: false,
        }));
    prices.set(key, result);
    return result;
  };
}

export type CinemaPrices = ReturnType<typeof createCinemaPrices>;
