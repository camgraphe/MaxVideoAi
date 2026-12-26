import type { AppLocale } from '@/i18n/locales';
import { academyLessons, academyPath, academyReviewed, lessonPlainText, lessonPoster, type AcademyLesson } from '@/lib/academy/catalog';
import { getLocalizedUrl, SITE_BASE_URL } from '@/lib/metadataUrls';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { buildSiteOrganizationReference } from '@/lib/seo/site-organization-schema';
import { academyCopy } from '@/lib/academy/copy';
import { academyQuestions } from '@/lib/academy/questions';
import { lessonReading } from '@/lib/academy/reading';
import { filmStudy } from '@/lib/academy/studies';
import { academyReviewDay } from '@/config/review-days';
import { stepImage } from '@/lib/academy/visuals';
import { chapterLink } from '@/lib/academy/time-link';
import { chapterNames } from './chapters';
import type { LessonVideo } from './media';

const publisher = buildSiteOrganizationReference();

export function academyMetadata(locale: AppLocale, featured: AcademyLesson, detail = false) {
  const copy = academyCopy[locale];
  const description = featured.summary.length > 160
    ? featured.summary.match(/^.{25,159}[.!?](?= |$)/u)?.[0] ?? featured.title
    : featured.summary;
  return buildSeoMetadata({
    locale,
    englishPath: academyPath(detail ? featured : undefined),
    title: detail ? featured.title : copy.title,
    description: detail ? description : copy.intro,
    ogType: detail ? 'article' : 'website',
    image: lessonPoster(featured.id),
    imageAlt: featured.title,
    imageDimensions: { width: 1280, height: 720 },
    robots: { index: true, follow: true, googleBot: { 'max-image-preview': 'large' } },
  });
}

function trail(locale: AppLocale, lesson?: AcademyLesson) {
  const links = [
    { name: 'MaxVideoAI', item: getLocalizedUrl(locale, '/') },
    { name: academyCopy[locale].guideName, item: getLocalizedUrl(locale, academyPath()) },
    ...(lesson ? [{ name: lesson.title, item: getLocalizedUrl(locale, academyPath(lesson)) }] : []),
  ];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: links.map((link, index) => ({ '@type': 'ListItem', position: index + 1, ...link })),
  };
}

export function directorySchemas(locale: AppLocale, lessons: AcademyLesson[]) {
  const url = getLocalizedUrl(locale, academyPath());
  return [trail(locale), {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage', '@id': url,
    name: academyCopy[locale].guideName,
    dateModified: academyReviewed,
    description: academyCopy[locale].intro,
    inLanguage: locale,
    isPartOf: { '@type': 'CollectionPage', '@id': getLocalizedUrl(locale, '/docs'), name: academyCopy[locale].docs },
    url, publisher,
    hasPart: academyQuestions(locale, lessons).map(item => ({
      '@type': 'WebPageElement', '@id': url + '#' + item.anchor,
      url: url + '#' + item.anchor, name: item.question, text: item.answer,
    })),
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: lessons.length,
      itemListElement: lessons.map((lesson, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: lesson.title,
        url: getLocalizedUrl(locale, academyPath(lesson)),
      })),
    },
  }];
}

export function keyMoments(locale: AppLocale, lesson: AcademyLesson, url: string, video: LessonVideo) {
  const labels = chapterNames(locale, lesson, video);
  if (video.duration < 30 || video.chapters.length !== labels.length) return [];
  return video.chapters.flatMap((time, index) => {
    const startOffset = Math.floor(time);
    const endOffset = Math.floor(video.chapters[index + 1] ?? video.duration);
    return endOffset > startOffset ? [{
      '@type': 'Clip', name: labels[index], startOffset, endOffset, url: url + chapterLink(time),
    }] : [];
  });
}

export function lessonSchemas(locale: AppLocale, lesson: AcademyLesson, video: LessonVideo | null) {
  const url = getLocalizedUrl(locale, academyPath(lesson));
  const image = `${SITE_BASE_URL}${lessonPoster(lesson.id)}`;
  const directory = getLocalizedUrl(locale, academyPath());
  const available = academyLessons(locale);
  const related = lesson.related.flatMap(id => {
    const item = available.find(candidate => candidate.id === id);
    return item ? [getLocalizedUrl(locale, academyPath(item))] : [];
  });
  const relatedLink = [...related, ...lessonReading(locale, lesson).map(item => SITE_BASE_URL + item.href)];
  const study = filmStudy(lesson.id, locale);
  const studyUrl = url + '#case-study';
  const steps = lesson.steps.map((step, index) => {
    const part = url + '#step-' + (index + 1);
    const illustration = stepImage(lesson.id, index + 1, locale);
    return {
      '@type': 'WebPageElement', '@id': part, url: part,
      name: step.title, position: index + 1, inLanguage: locale,
      text: lessonPlainText([step.body, ...(step.choices ?? []).flat(), step.more].filter(Boolean).join('\n')),
      ...(illustration ? { image: illustration } : {}),
    };
  });
  const help = lesson.help.map(([key, title, answer]) => ({
    '@type': 'WebPageElement', '@id': url + '#help-' + key, url: url + '#help-' + key,
    name: lessonPlainText(title), text: lessonPlainText(answer), inLanguage: locale,
  }));
  const sections = [...steps, ...help];
  // A review date says nothing about the public upload. Preview media must not
  // become a VideoObject with a private player URL or an invented upload date.
  const movie = video?.uploadedAt ? {
    '@type': 'VideoObject',
    '@id': `${url}#watch`,
    name: lesson.title,
    description: lesson.summary,
    inLanguage: 'en',
    thumbnailUrl: [image],
    contentUrl: `${video.directory}/film.mp4`,
    duration: `PT${Number(video.duration.toFixed(3))}S`,
    width: video.width, height: video.height,
    uploadDate: video.uploadedAt,
    transcript: video.transcripts.en.join(' '),
    hasPart: keyMoments(locale, lesson, url, video),
    publisher,
  } : null;
  return [trail(locale, lesson), {
    '@context': 'https://schema.org',
    '@type': 'TechArticle', '@id': url + '#article',
    headline: lesson.title, description: lesson.summary, inLanguage: locale, image,
    url, articleSection: academyCopy[locale].groups[lesson.group],
    mainEntityOfPage: { '@type': 'WebPage', '@id': url, url, inLanguage: locale, relatedLink },
    isPartOf: { '@type': 'CollectionPage', name: academyCopy[locale].guideName, '@id': directory, url: directory },
    hasPart: study ? [...sections, {
      '@type': 'WebPageElement', '@id': studyUrl, url: studyUrl, name: study.title,
      inLanguage: locale, text: study.text, image: study.frames.map(frame => SITE_BASE_URL + frame.src),
    }] : sections,
    ...(study ? { citation: SITE_BASE_URL + study.source } : {}),
    author: publisher, publisher,
    dateModified: academyReviewDay(lesson.slug),
    ...(movie ? { video: movie } : {}),
  }];
}
