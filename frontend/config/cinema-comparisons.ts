import type { AppLocale } from '@/i18n/locales';
import { isComparisonIndexable } from '@/lib/compare-hub/indexation';

// Editorial picks are shared by the homepage, navigation and footer.
// Keep the original result available on the models themselves in every locale.
export function cinemaComparisons(locale: AppLocale) {
  const seedanceWan = 'seedance-2-5-vs-wan-3';
  return [
    ['magi-2-vs-seedance-2-5', 'MAGI-2 vs Seedance 2.5'],
    ['happywan-vs-seedance-2-5', 'HappyWan vs Seedance 2.5'],
    ['happywan-vs-magi-2', 'HappyWan vs MAGI-2'],
    ['happywan-vs-kling-v4', 'HappyWan vs Kling 4.0'],
    isComparisonIndexable(locale, seedanceWan)
      ? [seedanceWan, 'Seedance 2.5 vs Wan 3']
      : ['kling-v4-vs-wan-3-prime', 'Kling 4.0 vs Wan 3 Prime'],
    ['kling-v4-vs-seedance-2-5', 'Kling 4.0 vs Seedance 2.5'],
  ] as const;
}
