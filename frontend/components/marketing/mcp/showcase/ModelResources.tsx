import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import type { ShowcaseCopy } from './copy';

export function ModelResources({
  locale,
  wording,
}: {
  locale: AppLocale;
  wording: ShowcaseCopy['more']['advice'];
}) {
  return (
    <span className="model-resources">
      {wording.start}
      <a href={localizePathFromEnglish(locale, '/examples')}>{wording.examples}</a>
      {wording.or}
      <a href={localizePathFromEnglish(locale, '/ai-video-engines')}>{wording.compare}</a>.
    </span>
  );
}
