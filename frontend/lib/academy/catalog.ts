import { localizeMarketingHref } from '@/lib/i18n/marketing-locale-switch';
import type { AppLocale } from '@/i18n/locales';
import { CANONICAL_PRODUCTION_ORIGIN } from '@/lib/siteOrigin';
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
  answer: string;
  steps: Array<{
    title: string;
    body: string;
    more?: string;
    choices?: Array<[string, string]>;
    link?: [href: string, label: string];
  }>;
  helpTitle: string;
  help: Array<[id: string, heading: string, answer: string]>;
  cta: string;
  href: string;
  related: string[];
};

// A guide can explain a connector and then send the reader straight to the
// existing job. Keep its publishing dependency separate from that final action.
type LessonSource = Omit<AcademyLesson, 'summary'> & { actionHref?: string };
const copy = { en, es, fr } as Record<AppLocale, LessonSource[]>;
const assistants = getMcpPublicationState(mcpPublication);
// A partial translation must never become an English fallback under a localized URL.
const available = new Set(en.filter(lesson =>
  (lesson.group !== 'connect' || (assistants.renderPublicPage && assistants.indexable && isMcpPublicSourcePath(lesson.href))) &&
  isCreatorPublicPathAvailable(lesson.href.split(/[?#]/)[0].replace(/^\/app\//, '/')) &&
  [es, fr].every(translation => translation.some(item => item.id === lesson.id && item.slug === lesson.slug))
).map(lesson => lesson.slug));

export { ACADEMY_REVIEWED as academyReviewed } from '@/config/review-days';

// Only two inline formats are authored, both also used in the portable guide.
export function lessonPlainText(text: string) {
  return text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*([^*]+)\*\*/g, '$1');
}

export function linkAvailable(href: string, slugs: ReadonlySet<string>) {
  const match = /^\/(?:fr\/|es\/)?academy\/([a-z0-9-]+)(?:$|[?#])/.exec(href);
  return !match || slugs.has(match[1]);
}

export function visibleLinks(text: string, slugs: ReadonlySet<string>) {
  return text.replace(/\[([^\]]+)\]\(([^)]+)\)/g,
    (link, label, href) => linkAvailable(href, slugs) ? link : label);
}

export function academyLessons(locale: AppLocale): AcademyLesson[] {
  // New tutorials can join an earlier topic without renumbering existing URLs or films.
  const ordered = academyTopics.flatMap(topic => copy[locale].filter(lesson =>
    lesson.group === topic && available.has(lesson.slug)));
  return ordered.map(lesson => {
    const { actionHref, ...source } = lesson;
    const study = filmStudy(lesson.id, locale);
    const aliases = study ? [...new Set([...(lesson.aliases ?? []), study.film, study.model, study.title])] : lesson.aliases;
    return {
      ...source, aliases, href: actionHref ?? source.href,
      summary: lessonPlainText(source.answer),
      answer: visibleLinks(source.answer, available),
      steps: source.steps.map(step => ({
        ...step, body: visibleLinks(step.body, available),
        more: step.more && visibleLinks(step.more, available),
        choices: step.choices?.map(([title, body]) => [title, visibleLinks(body, available)]),
        link: step.link && linkAvailable(step.link[0], available) ? step.link : undefined,
      })),
      help: source.help.map(([key, title, text]) => [key, title, visibleLinks(text, available)]),
    };
  });
}

export function academyPath(lesson?: Pick<AcademyLesson, 'slug'>) {
  return lesson ? `/academy/${lesson.slug}` : '/academy';
}

const posterEditions = new Map([
  ['07', 'guides-20261225'],
  ['08', 'guides-20261226'],
  ['19', 'guides-20261226'],
  ['33', 'guides-20261226'],
]);

export function lessonPoster(id: string) {
  const edition = posterEditions.get(id) ?? 'guides-20261220';
  return `/academy-media/${edition}-${id}/poster.webp`;
}

export function isAcademyWorkspaceAction(href: string) {
  return /^\/app(?:[/?]|$)/.test(href);
}

export function academyAction(locale: AppLocale, href: string) {
  // Copied links and the downloadable guide have no same-origin referrer.
  if (href.startsWith('/app/tools/')) {
    const target = new URL(href, CANONICAL_PRODUCTION_ORIGIN);
    target.searchParams.set('lang', locale);
    return target.pathname + target.search + target.hash;
  }
  return href === '/billing' || href === '/jobs' || isAcademyWorkspaceAction(href) ? href : localizeMarketingHref(href, locale);
}
