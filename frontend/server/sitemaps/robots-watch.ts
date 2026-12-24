import { unstable_cache } from 'next/cache';
import { isDatabaseConfigured } from '@/lib/db';
import { ROBOTS_WATCH_CACHE_TAG } from '../video-seo-revalidation';
import { getVideoWatchSitemapEntries } from './video-watch-entries';

// Reuse editorial approval, public visibility, canonicalization and indexability
// from the video sitemaps. Cache only the resulting public URLs.
const readWatchCanonicals = unstable_cache(async () => {
  const { listEligibleSeoWatchVideos } = await import('@/server/video-seo');
  const pages = getVideoWatchSitemapEntries(await listEligibleSeoWatchVideos());
  return pages.map(({ loc }) => loc);
}, [ROBOTS_WATCH_CACHE_TAG], { revalidate: 300, tags: [ROBOTS_WATCH_CACHE_TAG] });

export async function getRobotsWatchCanonicals(): Promise<string[]> {
  if (!isDatabaseConfigured()) return [];
  // A slow or unavailable video inventory must not take robots.txt offline.
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      readWatchCanonicals(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('Video inventory timeout')), 4000);
      }),
    ]);
  } catch {
    console.warn('[robots] Video inventory unavailable, omitting watch allowances');
    return [];
  } finally {
    clearTimeout(timer);
  }
}
