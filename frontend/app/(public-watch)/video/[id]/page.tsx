import type { Metadata } from 'next';
import { cookies } from 'next/headers';
import { cache } from 'react';
import { notFound, permanentRedirect } from 'next/navigation';
import { isHappyWanGalleryReviewId } from '@/lib/happywan-gallery-review-paths';
import { readHappyWanReviewWatch } from '@/server/happywan-gallery-review-watch';
import { getVideoWatchPageDataById } from '@/server/video-seo';
import { prepareExampleWatchDetailContext } from '@/server/example-watch-detail-loader';
import { getVideoCanonicalRedirectPath } from '@/lib/video-seo-canonical';
import { LOCALE_COOKIE } from '@/lib/i18n/constants';
import { resolveCookieLocale } from '@/lib/i18n/cookie-locale';
import { VideoUnavailableState } from './_components/VideoUnavailableState';
import { VideoWatchContent } from './_components/VideoWatchContent';
import { buildMetaTitle, isRenderable } from './_lib/video-watch-page-utils';
import { buildVideoWatchMetadata } from './_lib/video-watch-metadata';

type PageProps = { params: Promise<{ id: string }> };

const getWatchPageData = cache(async (id: string) => getVideoWatchPageDataById(id, { includeRelated: false }));
const getReviewWatchData = cache(async (id: string) => {
  const cookieStore = await cookies();
  const locale = resolveCookieLocale(cookieStore.get(LOCALE_COOKIE)?.value, cookieStore.get('NEXT_LOCALE')?.value);
  return readHappyWanReviewWatch(id, undefined, locale);
});

export const revalidate = 1800;

export async function generateMetadata(props: PageProps): Promise<Metadata> {
  const params = await props.params;
  if (isHappyWanGalleryReviewId(params.id)) {
    const review = await getReviewWatchData(params.id);
    return {
      title: { absolute: buildMetaTitle(review?.title ?? 'HappyWan Preview') },
      robots: { index: false, follow: false }, alternates: null, openGraph: null, twitter: null,
    };
  }
  const page = await getWatchPageData(params.id);
  return buildVideoWatchMetadata(page, params.id);
}

export default async function VideoPage(props: PageProps) {
  const params = await props.params;
  if (isHappyWanGalleryReviewId(params.id)) {
    const review = await getReviewWatchData(params.id);
    if (!review) notFound();
    return <VideoWatchContent review={review} />;
  }
  // Observe rejection now, but only wait or throw after the existing route guards.
  const quotePreparation = prepareExampleWatchDetailContext().then(
    value => ({ value }), error => ({ error }),
  );
  const page = await getWatchPageData(params.id);
  if (!page) notFound();

  const backHref = page.signals.parentPath ?? page.signals.modelPath ?? '/examples';
  if (!isRenderable(page)) {
    return <VideoUnavailableState backHref={backHref} />;
  }

  const redirectPath = getVideoCanonicalRedirectPath({
    requestedIdentifier: params.id,
    videoId: page.video.id,
    canonicalSlug: page.signals.canonicalSlug,
    isEligible: page.isEligible,
    hasPublicPlayback: true,
  });
  if (redirectPath) {
    permanentRedirect(redirectPath);
  }

  const quoteResult = await quotePreparation;
  if ('error' in quoteResult) throw quoteResult.error;
  return <VideoWatchContent page={page} quoteContext={quoteResult.value} deferRelated />;
}
