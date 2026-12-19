import { localizeMarketingHref } from '@/lib/i18n/marketing-locale-switch';
import type { AppLocale } from '@/i18n/locales';
import { isCreatorPublicPathAvailable } from '@/lib/toolbox/creator-availability';
import mcpPublication from '@/config/mcp-publication.json';
import { getMcpPublicationState, isMcpPublicSourcePath } from '@/lib/mcp-publication';
import { filmStudy } from './studies';
import en from '@/content/academy/en.json';
import es from '@/content/academy/es.json';
import fr from '@/content/academy/fr.json';

export const academyTopics = ['start', 'image', 'video', 'edit', 'character', 'audio', 'studio', 'connect', 'account'] as const;
export type AcademyTopic = (typeof academyTopics)[number];

export type AcademyLesson = {
  id: string;
  group: AcademyTopic;
  slug: string;
  title: string;
  shortTitle?: string;
  aliases?: string[];
  searchQuestion: string;
  summary: string;
  needs: string;
  steps: Array<{
    title: string;
    body: string;
    more?: string;
    choices?: Array<[string, string]>;
    sample?: string;
  }>;
  example: string;
  exchange?: { reply: string; followup: string };
  exampleLanguage?: AppLocale;
  exampleType: 'prompt' | 'example';
  caution: string;
  cta: string;
  href: string;
  related: string[];
};

// The identity of a lesson is stable across translations, videos and playlists.
// A partial translation must never become an English fallback under a localized URL.
const copy = { en, es, fr } as Record<AppLocale, AcademyLesson[]>;
const originals = new Map(en.map(lesson => [lesson.id, lesson.example]));
const assistants = getMcpPublicationState(mcpPublication);
const available = new Set(en.filter(lesson =>
  (lesson.group !== 'connect' || (assistants.renderPublicPage && assistants.indexable && isMcpPublicSourcePath(lesson.href))) &&
  isCreatorPublicPathAvailable(lesson.href.split(/[?#]/)[0].replace(/^\/app\//, '/')) &&
  [es, fr].every(translation => translation.some(item => item.id === lesson.id && item.slug === lesson.slug))
).map(lesson => lesson.slug));

export const academyReviewed = '2026-12-19';

export function academyLessons(locale: AppLocale) {
  // New tutorials can join an earlier topic without renumbering existing URLs or films.
  const ordered = academyTopics.flatMap(topic => copy[locale].filter(lesson =>
    lesson.group === topic && available.has(lesson.slug)));
  return ordered.map(lesson => {
    const original = locale !== 'en' && originals.get(lesson.id) === lesson.example;
    const study = filmStudy(lesson.id, locale);
    const aliases = study ? [...new Set([...(lesson.aliases ?? []), study.film, study.model, study.title])] : lesson.aliases;
    return { ...lesson, aliases, exampleLanguage: original ? 'en' as const : locale };
  });
}

export function academyPath(lesson?: Pick<AcademyLesson, 'slug'>) {
  return lesson ? `/academy/${lesson.slug}` : '/academy';
}

export function lessonPoster(id: string) {
  return `/academy-media/${id}/poster.webp`;
}

export function isAcademyWorkspaceAction(href: string) {
  return /^\/app(?:[/?]|$)/.test(href);
}

export function academyAction(locale: AppLocale, href: string) {
  return href === '/billing' || isAcademyWorkspaceAction(href) ? href : localizeMarketingHref(href, locale);
}
