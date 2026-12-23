import published from '@/config/gallery-public-links.json';
import { buildVideoWatchPath } from '@/lib/video-seo-canonical';

// Outbound links only. The watch route and sitemaps still check live eligibility.
// Refresh the public snapshot using pnpm seo:gallery-links --write.
const gallerySlugs = new Map(Object.entries(published.watchSlugs));

export function galleryWatchPath(id: string) {
  return buildVideoWatchPath(id, gallerySlugs.get(id));
}
