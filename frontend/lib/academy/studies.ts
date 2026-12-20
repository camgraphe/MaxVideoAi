import type { AppLocale } from '@/i18n/locales';
import { localizeMarketingHref } from '@/lib/i18n/marketing-locale-switch';
import studies from '@/content/academy/studies.json';

type Description = { title: string; body: string; tip: string; captions: string[] };
type Study = { model: string; film: string; path: string } & Record<AppLocale, Description>;

const labels = {
  en: { example: 'Film study', watch: 'Watch', settings: 'View the example', controls: 'Open full frame' },
  fr: { example: 'Étude de cas', watch: 'Voir le film', settings: 'Voir la démonstration', controls: 'Agrandir l’image' },
  es: { example: 'Caso práctico', watch: 'Ver el video', settings: 'Ver el ejemplo', controls: 'Ampliar la imagen' },
};

// These are separate productions. An example never sets a lesson's default model.
// Watch pages are English-only. Model pages have localized routes.
export function filmStudy(id: string, locale: AppLocale) {
  if (!Object.hasOwn(studies, id)) return null;
  const { model, film, path, [locale]: copy } = (studies as Record<string, Study>)[id];
  const ui = labels[locale];
  const watch = path.startsWith('/video/');
  const [base, anchor] = path.split('#');
  const source = watch ? path : localizeMarketingHref(base, locale) + (anchor ? '#' + anchor : '');
  const sourceLabel = (watch ? ui.watch : ui.settings) + ' · ' + (watch ? film : model);
  const frames = copy.captions.map((caption, index) => ({
    caption, src: '/academy-media/' + id + '/study-' + (index + 1) + '.webp',
  }));
  return {
    ...copy, model, film, frames, source, sourceLabel, watch,
    kicker: ui.example, enlarge: ui.controls,
    text: [copy.body, ...copy.captions, copy.tip].join('\n'),
  };
}
