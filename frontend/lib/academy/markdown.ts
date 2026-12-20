import { localeLabels, type AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { CANONICAL_PRODUCTION_ORIGIN } from '@/lib/siteOrigin';
import { academyAction, academyLessons, academyPath, academyReviewed, linkAvailable, visibleLinks, type AcademyLesson } from './catalog';
import { academyCopy } from './copy';
import { academyQuestions, questionHeadings } from './questions';
import { lessonReading, readingTitle } from './reading';
import { stepVisuals } from './visuals';
import { filmStudy } from './studies';

function label(text: string) {
  return text.replace(/[\\[\]]/g, match => '\\' + match);
}

export function buildAcademyMarkdown(locale: AppLocale, lessons: AcademyLesson[] = academyLessons(locale)) {
  const copy = academyCopy[locale];
  const localized = (path: string) => CANONICAL_PRODUCTION_ORIGIN + localizePathFromEnglish(locale, path);
  const link = (lesson: AcademyLesson) => `[${lesson.id}. ${label(lesson.title)}](${localized(academyPath(lesson))})`;
  const byId = new Map(lessons.map(lesson => [lesson.id, lesson]));
  const slugs = new Set(lessons.map(lesson => lesson.slug));
  const portable = (body: string) => visibleLinks(body, slugs)
    .replace(/\]\((\/(?!\/)[^)]+)\)/g, (_, href) => '](' + CANONICAL_PRODUCTION_ORIGIN + href + ')');
  const blocks = [
    `# ${copy.guideName} · ${localeLabels[locale]}`,
    `${copy.reviewed} ${academyReviewed} · ${copy.all} (${lessons.length})`,
    `[${copy.guideName}](${localized(academyPath())}) · [${copy.docs}](${localized('/docs')})`,
    copy.intro,
  ];

  const questions = academyQuestions(locale, lessons);
  if (questions.length) {
    blocks.push('## ' + questionHeadings[locale]);
    for (const { question, answer, path, anchor } of questions) {
      blocks.push('**[' + label(question) + '](' + localized(academyPath()) + '#' + anchor + ')**', answer, path.map(link).join(' → '));
    }
  }

  for (const [index, lesson] of lessons.entries()) {
    if (lesson.group !== lessons[index - 1]?.group) blocks.push('## ' + copy.groups[lesson.group]);
    const related = lesson.related.flatMap(id => {
      const match = byId.get(id);
      return match ? [link(match)] : [];
    });
    const action = CANONICAL_PRODUCTION_ORIGIN + academyAction(locale, lesson.href);
    blocks.push(
      '### ' + link(lesson),
      portable(lesson.answer),
      lesson.steps.map((step, index) => [
        `${index + 1}. **[${label(step.title)}](${localized(academyPath(lesson))}#step-${index + 1})**` +
          (step.body ? ' ' + portable(step.body) : ''),
        ...(step.choices ?? []).map(([title, body]) => `   - **${title}** ${portable(body)}`),
        ...(step.more ? ['\n   ' + portable(step.more)] : []),
        ...(step.link && linkAvailable(step.link[0], slugs)
          ? ['\n   [' + label(step.link[1]) + '](' + CANONICAL_PRODUCTION_ORIGIN + step.link[0] + ')'] : []),
        ...stepVisuals(lesson.id, index + 1, locale).flatMap(view => view.type === 'audio' ? [
          '\n   **' + view.title + '**', '\n   ' + view.caption, '\n   > ' + view.transcript.replaceAll('\n', '\n   > '),
        ] : []),
        ...(lesson.id === '43' && index === 0 ? [`\n   [${label(lesson.cta)}](${action})`] : []),
        ...(lesson.id === '48' && index === 1 ? ['\n   [' + copy.planner + '](' + localized(academyPath(lesson)) + '#planner)'] : []),
      ].join('\n')).join('\n\n'),
      ...(lesson.id === '43' ? [] : [`[${label(lesson.cta)}](${action})`]),
      '#### ' + lesson.helpTitle,
      ...lesson.help.flatMap(([key, title, body]) => [
        '**[' + label(title) + '](' + localized(academyPath(lesson)) + '#help-' + key + ')**',
        portable(body),
      ]),
    );
    const study = filmStudy(lesson.id, locale);
    if (study) {
      blocks.push(
        '**[' + label(study.title) + '](' + localized(academyPath(lesson)) + '#case-study)**',
        study.model + ' · ' + study.film, study.body,
        study.frames.map(frame => '[' + label(frame.caption) + '](' + CANONICAL_PRODUCTION_ORIGIN + frame.src + ')').join(' · '),
        study.tip, '[' + label(study.sourceLabel) + '](' + CANONICAL_PRODUCTION_ORIGIN + study.source + ')',
      );
    }
    const reading = lessonReading(locale, lesson).map(item =>
      '[' + label(item.label) + '](' + CANONICAL_PRODUCTION_ORIGIN + item.href + ')');
    if (reading.length) blocks.push('**' + readingTitle[locale] + '** · ' + reading.join(' · '));
    if (related.length) blocks.push(`**${copy.related}** · ${related.join(' · ')}`);
  }
  return blocks.join('\n\n') + '\n';
}
