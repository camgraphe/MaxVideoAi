import approvedPreviews from '@/config/gallery-hover-previews.json';
import { GALLERY_HOVER_PROFILE } from '@/lib/gallery-hover-preview';

const registered: Readonly<Record<string, string>> = approvedPreviews;

function unsignedHttpsUrl(value: unknown): URL | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.search && !url.hash && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

/** A prepared clip belongs to its exact public original, independent of placement. */
export function resolveGalleryHoverPreview(original: string | null | undefined, prepared: unknown): string | undefined {
  const source = unsignedHttpsUrl(original);
  if (!source || !original) return undefined;

  if (prepared && typeof prepared === 'object' && 'sourceUrl' in prepared && prepared.sourceUrl === original && 'url' in prepared) {
    const preview = unsignedHttpsUrl(prepared.url);
    const copy = source.pathname.match(/^(\/marketing-media\/[a-f0-9-]+\/)[a-f0-9]{64}\.(?:mp4|mov|webm)$/i)?.[1];
    if (preview && copy && preview.origin === source.origin) {
      const prefix = copy + GALLERY_HOVER_PROFILE.version + '/';
      if (preview.pathname.startsWith(prefix) && /^[a-f0-9]{64}\.mp4$/.test(preview.pathname.slice(prefix.length))) {
        return preview.href;
      }
    }
  }

  return Object.hasOwn(registered, original) ? registered[original] : undefined;
}
