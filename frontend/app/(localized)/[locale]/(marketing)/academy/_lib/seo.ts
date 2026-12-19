import type { AppLocale } from '@/i18n/locales';
import { academyPath, academyReviewed, lessonPoster, type AcademyLesson } from '@/lib/academy/catalog';
import { getLocalizedUrl, SITE_BASE_URL } from '@/lib/metadataUrls';
import { buildSeoMetadata } from '@/lib/seo/metadata';
import { buildSiteOrganizationReference } from '@/lib/seo/site-organization-schema';
import { academyCopy } from '@/lib/academy/copy';
import type { LessonVideo } from './media';

const name = 'MaxVideoAI Academy';
const publisher = buildSiteOrganizationReference();

export function academyMetadata(locale: AppLocale, featured: AcademyLesson, detail = false) {
  const copy = academyCopy[locale];
  const description = featured.summary.length > 160
    ? featured.summary.match(/^.{60,159}[.!?](?= |$)/u)?.[0] ?? featured.summary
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
    { name, item: getLocalizedUrl(locale, academyPath()) },
    ...(lesson ? [{ name: lesson.title, item: getLocalizedUrl(locale, academyPath(lesson)) }] : []),
  ];
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: links.map((link, index) => ({ '@type': 'ListItem', position: index + 1, ...link })),
  };
}

export function directorySchemas(locale: AppLocale, lessons: AcademyLesson[]) {
  return [trail(locale), {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name,
    description: academyCopy[locale].intro,
    inLanguage: locale,
    url: getLocalizedUrl(locale, academyPath()),
    publisher,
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

export function lessonSchemas(locale: AppLocale, lesson: AcademyLesson, video: LessonVideo | null) {
  const url = getLocalizedUrl(locale, academyPath(lesson));
  const image = `${SITE_BASE_URL}${lessonPoster(lesson.id)}`;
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
    publisher,
  } : null;
  return [trail(locale, lesson), {
    '@context': 'https://schema.org',
    '@type': 'TechArticle',
    headline: lesson.title, description: lesson.summary, inLanguage: locale, image,
    url, mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    isPartOf: { '@type': 'CollectionPage', name, '@id': getLocalizedUrl(locale, academyPath()) },
    author: publisher, publisher,
    dateModified: academyReviewed,
    ...(movie ? { video: movie } : {}),
  }];
}
