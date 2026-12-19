import { localeLabels, type AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { CANONICAL_PRODUCTION_ORIGIN } from '@/lib/siteOrigin';
import { academyAction, academyLessons, academyPath, academyReviewed, type AcademyLesson } from './catalog';
import { academyCopy } from './copy';
import { academyQuestions, questionHeadings } from './questions';
import { academyReferences } from './references';

// Preserve prompt punctuation, dollar signs, blank lines and embedded fences.
function literal(text: string) {
  const ticks = '`';
  const longest = (text.match(/`+/g) ?? []).reduce((n, run) => Math.max(n, run.length), 2);
  const fence = ticks.repeat(longest + 1);
  return [fence + 'text', text, fence].join('\n');
}

function label(text: string) {
  return text.replace(/[\\[\]]/g, match => '\\' + match);
}

export function buildAcademyMarkdown(locale: AppLocale, lessons: AcademyLesson[] = academyLessons(locale)) {
  const copy = academyCopy[locale];
  const localized = (path: string) => CANONICAL_PRODUCTION_ORIGIN + localizePathFromEnglish(locale, path);
  const link = (lesson: AcademyLesson) => `[${lesson.id}. ${label(lesson.title)}](${localized(academyPath(lesson))})`;
  const byId = new Map(lessons.map(lesson => [lesson.id, lesson]));
  const blocks = [
    `# MaxVideoAI Academy · ${localeLabels[locale]}`,
    `${copy.reviewed} ${academyReviewed} · ${copy.all} (${lessons.length})`,
    `[MaxVideoAI Academy](${localized(academyPath())}) · [${copy.docs}](${localized('/docs')})`,
    copy.intro,
  ];

  const questions = academyQuestions(locale, lessons);
  if (questions.length) {
    blocks.push('## ' + questionHeadings[locale]);
    for (const { question, answer, path } of questions) {
      blocks.push('**' + question + '**', answer, path.map(link).join(' → '));
    }
  }

  for (const [index, lesson] of lessons.entries()) {
    if (lesson.group !== lessons[index - 1]?.group) blocks.push('## ' + copy.groups[lesson.group]);
    const related = lesson.related.flatMap(id => {
      const match = byId.get(id);
      return match ? [link(match)] : [];
    });
    const references = academyReferences(lesson.id, locale).map(asset => {
      const url = new URL(asset.href, CANONICAL_PRODUCTION_ORIGIN);
      return '[' + label(asset.alt) + '](' + url.href + ')';
    });
    const kind = lesson.exampleType === 'prompt' ? copy.prompt : copy.example;
    const source = lesson.exampleLanguage && lesson.exampleLanguage !== locale ? ' · ' + localeLabels[lesson.exampleLanguage] : '';
    const action = CANONICAL_PRODUCTION_ORIGIN + academyAction(locale, lesson.href);
    blocks.push(
      '### ' + link(lesson),
      lesson.summary,
      `**${copy.needs}**\n\n${lesson.needs}`,
      lesson.steps.map((step, stepIndex) => `${stepIndex + 1}. **${step.title}** ${step.body}`).join('\n'),
      `**${kind}${source}**`,
      literal(lesson.example),
      ...(references.length ? [references.join(' · ')] : []),
      `**${copy.caution}**\n\n${lesson.caution}`,
      `[${label(lesson.cta)}](${action})`,
    );
    if (related.length) blocks.push(`**${copy.related}** · ${related.join(' · ')}`);
  }
  return blocks.join('\n\n') + '\n';
}
