import { ACADEMY_REVIEWED, bestForReviewDay, academyReviewDay } from '@/config/review-days';
import type { AppLocale } from '@/i18n/locales';
import revisions from '@/config/public-content-revisions.json';
import { SITEMAP_MANUAL_TIMESTAMPS } from '@/config/sitemap-timestamps';
import { latestEditorialDay } from './iso-date';

// Managed by scripts/seo/public-discovery.ts. The fingerprint is only used
// during review. A deployment never derives a revision from its filesystem.
type RevisionIndex = Record<string, Partial<Record<AppLocale, string[]>>>;
const reviewed: RevisionIndex = revisions;

export function publicPageDate(englishPath: string, locale: AppLocale, contentDay?: string) {
  const sectionDay = englishPath === '/ai-video-engines/best-for' || englishPath.startsWith('/ai-video-engines/best-for/')
    ? bestForReviewDay(englishPath.slice('/ai-video-engines/best-for/'.length))
    : englishPath === '/academy' ? ACADEMY_REVIEWED
    : englishPath.startsWith('/academy/') ? academyReviewDay(englishPath.slice('/academy/'.length)) : undefined;
  const childDays = englishPath === '/ai-video-engines' || englishPath === '/examples'
    ? Object.entries(reviewed).filter(([path]) => path.startsWith(englishPath + '/')).map(([, row]) => row[locale]?.[0])
    : [];
  return latestEditorialDay(
    SITEMAP_MANUAL_TIMESTAMPS.routes?.[englishPath],
    sectionDay,
    reviewed[englishPath]?.[locale]?.[0],
    contentDay,
    ...childDays
  );
}
