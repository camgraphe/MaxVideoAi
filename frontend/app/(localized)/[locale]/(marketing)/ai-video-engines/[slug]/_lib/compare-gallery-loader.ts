import { listWatchablePlaylistVideos } from '@/server/videos';
import { applyHappyWanReviewComparison } from '@/server/happywan-gallery-review';
import type { EngineCatalogEntry } from './compare-page-types';
import { selectCompareGalleryVideos, type CompareGalleryVideo } from './compare-gallery-data';

export async function loadCompareGallery(entry: EngineCatalogEntry, isPrelaunch: boolean): Promise<CompareGalleryVideo[]> {
  if (isPrelaunch) return [];
  try {
    const videos = await listWatchablePlaylistVideos(`examples-${entry.modelSlug}`, 12);
    const reviewed = await applyHappyWanReviewComparison(entry.modelSlug, videos);
    return selectCompareGalleryVideos(reviewed, entry.modelSlug, entry.engineId, 4);
  } catch {
    // Optional public media must not make an otherwise valid comparison unavailable.
    return [];
  }
}
