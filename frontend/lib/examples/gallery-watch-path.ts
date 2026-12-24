import published from '@/config/gallery-public-links.json';
import { buildVideoWatchPath } from '@/lib/video-seo-canonical';

// Outbound links only. The watch route and sitemaps still check live eligibility.
// Refresh the public snapshot using pnpm seo:gallery-links --write.
const gallerySlugs = new Map(Object.entries(published.watchSlugs));

export function galleryWatchPath(id: string, authoredSlug?: string) {
  return buildVideoWatchPath(id, authoredSlug || gallerySlugs.get(id));
}

// The permanent watch redirect discards ?from. Link straight to that final
// URL, but keep the context on named releases and examples that didn't redirect.
export function directGalleryWatchHref(id: string, href: string) {
  if (!gallerySlugs.has(id)) return href;
  const raw = `/video/${encodeURIComponent(id)}`;
  if (href !== raw && !(href.startsWith(raw + '?from=') && !/[&#]/.test(href))) return href;
  return galleryWatchPath(id);
}
