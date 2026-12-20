import type { AppLocale } from '@/i18n/locales';
import en from './copy/en.json';
import fr from './copy/fr.json';
import es from './copy/es.json';

export type ShowcaseCopy = typeof en;
export type GuideProps = { locale: AppLocale; installHref: string; copy: ShowcaseCopy };
const copyByLocale: Record<AppLocale, ShowcaseCopy> = { en, fr, es };

export function getShowcaseProps(locale: AppLocale, installHref: string): GuideProps {
  return { locale, installHref, copy: copyByLocale[locale] };
}
