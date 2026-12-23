import modelRoster from '@/config/model-roster.json';
import { SITEMAP_MANUAL_TIMESTAMPS } from '@/config/sitemap-timestamps';
import { editorialDay as formatLastModified, latestEditorialDay } from '@/lib/seo/iso-date';
import { getVideoWatchSitemapEntries } from '@/server/sitemaps/video-watch-entries';
import { buildModelRouteEntriesFromRoster } from './model-routes';

export { formatLastModified };

const MANUAL_SITEMAP_DATES = new Map<string, string>(Object.entries(SITEMAP_MANUAL_TIMESTAMPS.sitemaps ?? {}));

export function getSitemapFileName(pathname: string): string {
  const trimmed = pathname.replace(/^\/+/, '');
  return trimmed || 'sitemap.xml';
}

export function getManualSitemapLastModified(name: string): string | undefined {
  return formatLastModified(MANUAL_SITEMAP_DATES.get(name));
}

export function getLatestEntryDate(entries: { lastModified?: string }[]): string | undefined {
  return latestEditorialDay(...entries.map((entry) => entry.lastModified));
}

// Both video files are projections of the same approved watch inventory.
export async function getVideoSitemapLastModified(): Promise<string | undefined> {
  const { listEligibleSeoWatchVideos } = await import('@/server/video-seo');
  return getLatestEntryDate(getVideoWatchSitemapEntries(await listEligibleSeoWatchVideos()));
}

export function getModelsSitemapLastModified(): string | undefined {
  return getLatestEntryDate(buildModelRouteEntriesFromRoster(modelRoster));
}
