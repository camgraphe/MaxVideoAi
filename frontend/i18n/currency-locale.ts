import { localeRegions } from './locales';

/** Honor explicit regional preferences. Only the site's generic Spanish locale needs a regional currency format. */
export function currencyLocale(locale?: string) {
  return locale === 'es' ? localeRegions.es : locale;
}
