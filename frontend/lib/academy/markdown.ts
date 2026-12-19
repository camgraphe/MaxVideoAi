import { localeLabels, type AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { CANONICAL_PRODUCTION_ORIGIN } from '@/lib/siteOrigin';
import { academyAction, academyLessons, academyPath, academyReviewed, type AcademyLesson } from './catalog';
import { exchangeLabels } from './conversation';
import { academyCopy } from './copy';
import { academyQuestions, questionHeadings } from './questions';
import { lessonComparison } from './comparison';
import { lessonReading, readingTitle } from './reading';
import { filmStudy } from './studies';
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
    const references = academyReferences(lesson.id, locale).map(asset => {
      const url = new URL(asset.href, CANONICAL_PRODUCTION_ORIGIN);
      return '[' + label(asset.alt) + '](' + url.href + ')';
    });
    const comparison = lessonComparison(lesson.id, locale);
    const labels = exchangeLabels[locale];
    const kind = lesson.exchange ? labels.title : lesson.group === 'connect' ? copy.message : lesson.exampleType === 'prompt' ? copy.prompt : copy.example;
    const source = lesson.exampleLanguage && lesson.exampleLanguage !== locale ? ' · ' + localeLabels[lesson.exampleLanguage] : '';
    const action = CANONICAL_PRODUCTION_ORIGIN + academyAction(locale, lesson.href);
    blocks.push(
      '### ' + link(lesson),
      lesson.summary,
      `**${copy.needs}**\n\n${lesson.needs}`,
      lesson.steps.map((step, index) => [
        `${index + 1}. **[${label(step.title)}](${localized(academyPath(lesson))}#step-${index + 1})** ${step.body}`,
        ...(step.choices ?? []).map(([title, body]) => `   - **${title}** ${body}`),
        ...(step.sample ? ['   > ' + step.sample] : []),
        ...(comparison?.step === index + 1 ? comparison.assets.map(asset =>
          '   - [' + label(asset.label + ' · ' + asset.alt) + '](' + CANONICAL_PRODUCTION_ORIGIN + asset.src + ')') : []),
        ...(step.more ? ['\n   ' + step.more] : []),
      ].join('\n')).join('\n\n'),
      ...(lesson.id === '48' ? ['[' + copy.planner + '](' + localized(academyPath(lesson)) + '#planner)'] : []),
      `**${kind}${source}**`,
      ...(lesson.exchange ? [
        '**' + labels.idea + '**', literal(lesson.example),
        '**' + labels.reply + '**', lesson.exchange.reply,
        '**' + labels.followup + '**', literal(lesson.exchange.followup),
      ] : [literal(lesson.example)]),
      ...(references.length ? [references.join(' · ')] : []),
      `**${copy.caution}**\n\n${lesson.caution}`,
      `[${label(lesson.cta)}](${action})`,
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
