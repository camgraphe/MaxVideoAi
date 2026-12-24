import type { AppLocale } from './locales';

/** Shared by next-intl, the sitemap, middleware and the browser language switcher. */
export const toolPathnames = {
  '/tools/subtitles': {
    en: '/tools/subtitles',
    fr: '/outils/subtitles',
    es: '/herramientas/subtitles',
  },
  '/tools/lip-sync': {
    en: '/tools/lip-sync',
    fr: '/outils/lip-sync',
    es: '/herramientas/lip-sync',
  },
  '/tools/product-photo-editor': {
    en: '/tools/product-photo-editor',
    fr: '/outils/product-photo-editor',
    es: '/herramientas/product-photo-editor',
  },
  '/tools/product-video-editor': {
    en: '/tools/product-video-editor',
    fr: '/outils/product-video-editor',
    es: '/herramientas/product-video-editor',
  },
  '/tools/motion-transfer': {
    en: '/tools/motion-transfer',
    fr: '/outils/motion-transfer',
    es: '/herramientas/motion-transfer',
  },
  '/tools/video-focus-fix': {
    en: '/tools/video-focus-fix',
    fr: '/outils/corriger-flou-video',
    es: '/herramientas/corregir-desenfoque-video',
  },
  '/tools/video-restoration': {
    en: '/tools/video-restoration',
    fr: '/outils/restauration-video',
    es: '/herramientas/restaurar-video',
  },
  '/tools/storyboard': {
    en: '/tools/storyboard',
    fr: '/outils/storyboard',
    es: '/herramientas/storyboard',
  },
  '/tools/angle': {
    en: '/tools/angle',
    fr: '/outils/angle',
    es: '/herramientas/angle',
  },
  '/tools/upscale': {
    en: '/tools/upscale',
    fr: '/outils/upscale',
    es: '/herramientas/upscale',
  },
  '/tools/background-removal': {
    en: '/tools/background-removal',
    fr: '/outils/background-removal',
    es: '/herramientas/background-removal',
  },
  '/tools/character-builder': {
    en: '/tools/character-builder',
    fr: '/outils/character-builder',
    es: '/herramientas/character-builder',
  },
  '/tools/recast': {
    en: '/tools/recast',
    fr: '/outils/recast',
    es: '/herramientas/recast',
  },
} as const satisfies Record<string, Record<AppLocale, string>>;

const routes = Object.entries(toolPathnames);
const byEnglishPath = new Map(routes);
const englishByPath = new Map(routes.flatMap(([english, localized]) =>
  Object.values(localized).map(value => [value as string, english] as const)));

export function englishToolPath(pathWithoutLocale: string) {
  return englishByPath.get(pathWithoutLocale);
}

export function localizedToolPath(locale: AppLocale, englishPath: string) {
  const path = byEnglishPath.get(englishPath)?.[locale];
  return path && (locale === 'en' ? path : `/${locale}${path}`);
}
