import type { AppLocale } from '@/i18n/locales';
import { localeRegions } from '@/i18n/locales';

const labels = {
  page: { en: 'Page updated', fr: 'Page mise à jour le', es: 'Página actualizada el' },
  published: { en: 'Video published', fr: 'Vidéo publiée le', es: 'Vídeo publicado el' },
  comparison: { en: 'Comparison updated', fr: 'Comparatif mis à jour le', es: 'Comparativa actualizada el' },
  guide: { en: 'Guide updated', fr: 'Guide mis à jour le', es: 'Guía actualizada el' },
  model: { en: 'Model page updated', fr: 'Fiche mise à jour le', es: 'Ficha actualizada el' },
};

export function PageUpdate({ day, locale, subject = 'page' }: {
  day?: string;
  locale: AppLocale;
  subject?: keyof typeof labels;
}) {
  if (!day) return null;
  const label = new Intl.DateTimeFormat(localeRegions[locale], {
    year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC',
  }).format(new Date(day));
  return (
    <span className="text-xs font-normal leading-5 text-text-secondary" data-page-update>
      {labels[subject][locale]} <time dateTime={day}>{label}</time>
    </span>
  );
}
