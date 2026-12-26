import { ACADEMY_REVIEWED, bestForReviewDay, academyReviewDay } from '@/config/review-days';
import type { AppLocale } from '@/i18n/locales';
import revisions from '@/config/public-content-revisions.json';
import { SITEMAP_MANUAL_TIMESTAMPS } from '@/config/sitemap-timestamps';
import { latestEditorialDay } from './iso-date';

// Managed by scripts/seo/public-discovery.ts. The fingerprint is only used
// during review. A deployment never derives a revision from its filesystem.
type RevisionIndex = Record<string, Partial<Record<AppLocale, string[]>>>;
const reviewed: RevisionIndex = revisions;

const guideDirectory = '/ai-video-engines/best-for';

function isGuidePath(path: string) {
  return path === guideDirectory || path.startsWith(guideDirectory + '/');
}

// Guides have their own dated directory. The comparison hub lists pairs and
// links to the directory without republishing its individual guides.
export function contributesToCollectionDate(root: string, path: string) {
  return path.startsWith(root + '/') && !(root === '/ai-video-engines' && isGuidePath(path));
}

export function publicPageDate(englishPath: string, locale: AppLocale, contentDay?: string) {
  const sectionDay = isGuidePath(englishPath)
    ? bestForReviewDay(englishPath.slice(guideDirectory.length + 1))
    : englishPath === '/academy' ? ACADEMY_REVIEWED
    : englishPath.startsWith('/academy/') ? academyReviewDay(englishPath.slice('/academy/'.length)) : undefined;
  const childDays = englishPath === '/ai-video-engines' || englishPath === '/examples'
    ? Object.entries(reviewed).filter(([path]) => contributesToCollectionDate(englishPath, path)).map(([, row]) => row[locale]?.[0])
    : [];
  return latestEditorialDay(
    SITEMAP_MANUAL_TIMESTAMPS.routes?.[englishPath],
    sectionDay,
    reviewed[englishPath]?.[locale]?.[0],
    contentDay,
    ...childDays
  );
}
