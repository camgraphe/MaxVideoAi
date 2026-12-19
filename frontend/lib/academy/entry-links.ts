import type { AppLocale } from '@/i18n/locales';
import { localizeMarketingHref } from '@/lib/i18n/marketing-locale-switch';
import studies from '@/content/academy/studies.json';
import { academyLessons, academyPath } from './catalog';

// Index the English canonical paths once. Most watch pages have no study at all.
const sources = new Map(Object.entries(studies).map(([id, study]) => {
  const [path, fragment] = study.path.split('#');
  return [path, { id, study, mode: fragment?.replace(/^capability-/, '') }];
}));

export function academyStudyLink(locale: AppLocale, sourcePath: string) {
  const source = sources.get(sourcePath);
  if (!source) return null;
  const lesson = academyLessons(locale).find(item => item.id === source.id);
  if (!lesson) return null;
  return {
    href: localizeMarketingHref(academyPath(lesson), locale) + '#case-study',
    title: source.study[locale].title,
    mode: source.mode,
  };
}

export function studioGuide(locale: AppLocale, id: '32' | '35' | '46' | '47' | '48') {
  const lesson = academyLessons(locale).find(item => item.id === id);
  if (!lesson) return null;
  return {
    href: localizeMarketingHref(academyPath(lesson), locale),
    title: lesson.shortTitle ?? lesson.title,
  };
}
