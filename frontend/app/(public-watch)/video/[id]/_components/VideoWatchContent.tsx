import { PageUpdate } from '@/components/seo/PageUpdate';
import { resolveVideoSitemapDates } from '@/server/sitemaps/video-dates';
import { academyCopy } from '@/lib/academy/copy';
import Link from 'next/link';
import { Suspense } from 'react';
import { storyboardStudyLink } from '@/lib/storyboard-examples';
import { academyStudyLink } from '@/lib/academy/entry-links';
import { cookies } from 'next/headers';
import { ExampleReaderContent } from '@/components/examples/ExampleReaderContent';
import { readerCopy } from '@/components/examples/example-reader-copy';
import styles from '@/components/examples/example-reader-styles';
import { buildExampleWatchDetail, type ExampleWatchDetailContext } from '@/server/example-watch-detail-loader';
import type { ExampleWatchDetail } from '@/lib/example-watch-detail';
import { buildOptimizedPosterUrl } from '@/lib/media-helpers';
import { LOCALE_COOKIE } from '@/lib/i18n/constants';
import { resolveCookieLocale } from '@/lib/i18n/cookie-locale';
import { localizeMarketingPathname } from '@/lib/i18n/marketing-locale-switch';
import { videoWatchCopy } from '../_lib/video-watch-copy';
import { FALLBACK_POSTER, FALLBACK_THUMB, SITE, serializeJsonLd, toAbsoluteUrl, toDurationIso, type WatchPageData } from '../_lib/video-watch-page-utils';
import { DeferredVideoWatchRelatedExamples, VideoWatchRelatedExamples } from './VideoWatchRelatedExamples';
import { VideoUnavailableState } from './VideoUnavailableState';

type Props = { page: WatchPageData; quoteContext?: ExampleWatchDetailContext; deferRelated?: boolean; review?: never }
  | { page?: never; quoteContext?: never; deferRelated?: never; review: ExampleWatchDetail };

export async function VideoWatchContent({ page, quoteContext, deferRelated = false, review }: Props) {
  const [detail, cookieStore] = await Promise.all([
    page ? buildExampleWatchDetail(page.video, page.signals, quoteContext) : review,
    cookies(),
  ]);
  const locale = resolveCookieLocale(cookieStore.get(LOCALE_COOKIE)?.value, cookieStore.get('NEXT_LOCALE')?.value);
  const copy = videoWatchCopy(locale);
  if (!detail) return <VideoUnavailableState backHref={localizeMarketingPathname(page?.signals.parentPath ?? '/examples', locale)}/>;
  const eligiblePath = page?.isEligible ? new URL(page.signals.canonicalUrl).pathname : null;
  const study = eligiblePath ? academyStudyLink(locale, eligiblePath) : null;
  const storyboard = eligiblePath ? storyboardStudyLink(locale, eligiblePath) : null;
  const playbackPoster = page
    ? buildOptimizedPosterUrl(page.video.thumbUrl ?? FALLBACK_POSTER, { width: 1200, quality: 72 }) ?? page.video.thumbUrl ?? FALLBACK_POSTER
    : detail.posterUrl;
  const breadcrumbs = page?.signals.breadcrumbs ?? [
    { label: 'Home', href: '/' }, { label: 'Examples', href: '/examples' },
    { label: 'HappyWan', href: '/examples/happywan' }, { label: detail.title },
  ];
  const dates = page?.isEligible ? resolveVideoSitemapDates(page.entry ?? {}, page.video) : null;
  const webPageJsonLd = page?.isEligible && dates?.lastModified ? {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': page.signals.canonicalUrl,
    url: page.signals.canonicalUrl,
    name: page.signals.title,
    dateModified: dates.lastModified,
  } : null;
  const videoJsonLd = page?.isEligible && dates?.publicationDate
    ? {
        '@context': 'https://schema.org',
        '@type': 'VideoObject',
        url: page.signals.canonicalUrl,
        mainEntityOfPage: page.signals.canonicalUrl,
        name: page.signals.videoObjectName,
        description: page.signals.metaDescription,
        thumbnailUrl: [toAbsoluteUrl(page.video.thumbUrl) ?? FALLBACK_THUMB],
        uploadDate: dates.publicationDate,
        duration: toDurationIso(page.signals.durationSec ?? page.video.durationSec),
        contentUrl: toAbsoluteUrl(page.video.videoUrl) ?? page.video.videoUrl ?? page.signals.canonicalUrl,
        publisher: {
          '@type': 'Organization',
          name: 'MaxVideoAI',
          url: SITE,
          logo: {
            '@type': 'ImageObject',
            url: `${SITE}/favicon-512.png`,
          },
        },
      }
    : null;

  const breadcrumbJsonLd = page?.isEligible
    ? {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: page.signals.breadcrumbs.map((item, index) => ({
          '@type': 'ListItem',
          position: index + 1,
          name: item.label,
          ...(item.href ? { item: `${SITE}${item.href === '/' ? '' : item.href}` } : {}),
        })),
      }
    : null;


  return <div className={`${styles.watchPage} mx-auto w-full max-w-[1440px] px-0 pb-16 pt-4 sm:px-6`}>
    {playbackPoster && <link rel="preload" as="image" href={playbackPoster} fetchPriority="high" />}
    <nav aria-label={copy.breadcrumb} className="mb-4 flex flex-wrap items-center gap-2 px-5 text-xs text-text-secondary sm:px-0">
      {breadcrumbs.map((crumb,index) => <span key={`${crumb.label}-${index}`}>
        {index > 0 && <span aria-hidden className="mr-2">›</span>}
        {crumb.href ? <Link href={localizeMarketingPathname(crumb.href, locale)} prefetch={false}>{crumb.href === '/' ? copy.home : crumb.href === '/examples' ? copy.examples : crumb.href === '/models' ? copy.models : crumb.label}</Link> : <span>{crumb.label}</span>}
      </span>)}
    </nav>
    <article className={`${styles.dialog} ${styles.standalone}`}>
      <ExampleReaderContent detail={{...detail,posterUrl:playbackPoster}} copy={readerCopy(locale)} locale={locale} headingLevel="h1"/>
    </article>
    {dates?.lastModified && (
      <p className="mt-3 px-5 sm:px-0">
        <PageUpdate
          day={dates.lastModified}
          locale={locale}
          subject={dates.lastModified === dates.publicationDate?.slice(0, 10) ? 'published' : 'page'}
        />
      </p>
    )}
    {storyboard && <p className="mt-5 px-5 text-sm leading-6 sm:px-0" data-storyboard-guide>
      <Link href={storyboard.href} prefetch={false} className="font-medium underline underline-offset-4 hover:text-brand">
        {storyboard.label}
      </Link>
    </p>}
    {study && <p className="mt-5 px-5 text-sm leading-6 sm:px-0" data-academy-guides="film">
      <span className="text-text-secondary">{academyCopy[locale].guide} · </span>
      <Link href={study.href} prefetch={false} className="font-medium underline underline-offset-4 hover:text-brand">{study.title}</Link>
    </p>}
    {page && (deferRelated ? <Suspense fallback={null}><DeferredVideoWatchRelatedExamples page={page} locale={locale}/></Suspense>
      : page.related.length > 0 && <div className="mt-8 px-5 sm:px-0"><VideoWatchRelatedExamples related={page.related} locale={locale}/></div>)}
    {webPageJsonLd && <script type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(webPageJsonLd)}}/>}
    {videoJsonLd && <script id={`video-jsonld-${detail.id}`} type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(videoJsonLd)}}/>}
    {breadcrumbJsonLd && <script id={`video-breadcrumb-jsonld-${detail.id}`} type="application/ld+json" dangerouslySetInnerHTML={{__html:serializeJsonLd(breadcrumbJsonLd)}}/>}
  </div>;
}
