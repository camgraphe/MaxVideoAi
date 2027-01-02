import type { LegalDocument } from '@/lib/legal';
import type { AppLocale } from '@/i18n/locales';

export const draftLabels: Record<AppLocale, string> = {
  en: 'Draft for review. No effective date has been set.',
  fr: 'Projet en relecture. La date d’entrée en vigueur reste à fixer.',
  es: 'Borrador en revisión. La fecha de entrada en vigor está pendiente.',
};

// Presentation only. This cannot change the registry or create an acceptance.
export function matchesPublicRevision(key: 'terms' | 'privacy', doc: LegalDocument | null, previous: string) {
  const expected = (key === 'terms'
    ? process.env.MAXVIDEOAI_TERMS_PUBLIC_VERSION
    : process.env.MAXVIDEOAI_PRIVACY_PUBLIC_VERSION)?.trim();
  if (!expected || expected === previous || !doc?.publishedAt || doc.key !== key || doc.version !== expected) return false;
  const time = new Date(doc.publishedAt).getTime();
  return Number.isFinite(time) && time > 0 && time <= Date.now();
}
