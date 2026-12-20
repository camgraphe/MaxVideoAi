import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import type { McpPublicationState } from '@/lib/mcp-publication';
import { academyLessons, academyPath } from './catalog';

// The catalogue already checks each integration's public path and all translations.
// Also honour the current page's publication state (including client previews).
export function assistantGuides(locale: AppLocale, publication: McpPublicationState) {
  if (!publication.renderPublicPage || !publication.indexable || !publication.connectionAvailable ||
      !publication.showPaidGenerationClaim || !publication.showReferenceClaim) return [];
  return academyLessons(locale)
    .filter(lesson => lesson.group === 'connect')
    .map(lesson => ({
      id: lesson.id,
      question: lesson.searchQuestion,
      href: localizePathFromEnglish(locale, academyPath(lesson)),
    }));
}
