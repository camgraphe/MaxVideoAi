import type { Locale } from './types';

/** English-only authored routes bypass the locale-prefixed route tree. */
export function isEnglishOnlyMarketingPath(englishPath: string): boolean {
  return englishPath.replace(/\/$/, '') === '/tools/video-background-changer';
}

/** A language switch must land on an existing destination. */
export function marketingPageFallback(englishPath: string, targetLocale: Locale): string | null {
  if (englishPath.replace(/\/$/, '') === '/createurs' && targetLocale !== 'fr') return '/examples';
  return isEnglishOnlyMarketingPath(englishPath) && targetLocale !== 'en'
    ? '/tools'
    : null;
}
