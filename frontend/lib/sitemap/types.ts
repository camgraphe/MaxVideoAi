import type { AppLocale } from '@/i18n/locales';

export type SitemapEntry = {
  url: string;
  lastModified?: string;
  englishPath: string;
  locales?: AppLocale[];
  disableAlternates?: boolean;
};

export type CanonicalPathEntry = {
  lastModifiedByLocale?: Partial<Record<AppLocale, string>>;
  englishPath: string;
  lastModified?: string;
  locales?: AppLocale[];
  disableAlternates?: boolean;
};

export type RouteTemplate = {
  template: string;
  isDynamic: boolean;
};

export type DynamicRouteGenerator = () => Promise<CanonicalPathEntry[]>;

export const LOCALE_SITEMAP_PATHS: Record<AppLocale, string> = {
  en: '/sitemap-en.xml',
  fr: '/sitemap-fr.xml',
  es: '/sitemap-es.xml',
};

export const LOCALES: AppLocale[] = ['en', 'fr', 'es'];

export const BASE_EXTRA_CANONICAL_PATHS: CanonicalPathEntry[] = [
  { englishPath: '/tools/video-background-changer', locales: ['en'] },
  { englishPath: '/return-policy', locales: ['en'], disableAlternates: true },
  { englishPath: '/legal/cookies-list', locales: ['en', 'fr', 'es'] },
  { englishPath: '/legal/mentions', locales: ['en', 'fr', 'es'] },
  { englishPath: '/legal/subprocessors', locales: ['en', 'fr', 'es'] },
];
