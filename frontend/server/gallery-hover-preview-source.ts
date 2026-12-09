import { createHash } from 'node:crypto';
import catalogPreviews from '@/config/gallery-hover-catalog.generated.json';
import { GALLERY_HOVER_PROFILE } from '@/lib/gallery-hover-preview';

const registered: Readonly<Record<string, string>> = catalogPreviews;
export const GALLERY_HOVER_MEDIA_ORIGIN = 'https://media.maxvideoai.com';
const COPY_ORIGINAL = /^(\/marketing-media\/[a-f0-9-]+\/)[a-f0-9]{64}\.(?:mp4|mov|webm)$/i;
const PUBLIC_SOURCE_PATH = /^\/(?:renders|media-assets|marketing-media|user-assets|authored|editorial\/public)\//;

function unsignedHttpsUrl(value: unknown): URL | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.search && !url.hash && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

export function isPublicGalleryHoverSource(original: unknown): original is string {
  const source = unsignedHttpsUrl(original);
  return Boolean(source?.origin === GALLERY_HOVER_MEDIA_ORIGIN &&
    PUBLIC_SOURCE_PATH.test(source.pathname) && !source.pathname.startsWith('/renders/previews/'));
}

export function publicGalleryHoverObjectKey(original: string, digest: string): string | undefined {
  if (!isPublicGalleryHoverSource(original) || !/^[a-f0-9]{64}$/.test(digest)) return undefined;
  const copy = new URL(original).pathname.match(COPY_ORIGINAL)?.[1];
  if (copy) return copy.slice(1) + GALLERY_HOVER_PROFILE.version + '/' + digest + '.mp4';
  const identity = createHash('sha256').update(original).digest('hex');
  return `marketing/gallery-hover/${GALLERY_HOVER_PROFILE.version}/${identity}/${digest}.mp4`;
}

export function isCatalogGalleryHoverUrl(original: string, url: string): boolean {
  const served = unsignedHttpsUrl(url);
  const digest = served?.pathname.split('/').at(-1)?.replace(/\.mp4$/, '') ?? '';
  const key = publicGalleryHoverObjectKey(original, digest);
  return Boolean(key && url === `${GALLERY_HOVER_MEDIA_ORIGIN}/${key}`);
}

/** Refresh membership while retaining verified clips from earlier processing batches. */
export function projectPublishedGalleryHoverCatalog(
  publicSources: ReadonlySet<string>,
  previous: Readonly<Record<string, string>>,
  verified: ReadonlyArray<readonly [string, string]>,
): Record<string, string> {
  const merged = new Map<string, string>();
  for (const [source, url] of [...Object.entries(previous), ...verified]) {
    if (publicSources.has(source) && isCatalogGalleryHoverUrl(source, url)) merged.set(source, url);
  }
  return Object.fromEntries([...merged].sort(([a], [b]) => a.localeCompare(b)));
}

/** A prepared clip belongs to its exact public original, independent of placement. */
export function resolveGalleryHoverPreview(original: string | null | undefined, prepared: unknown): string | undefined {
  const source = unsignedHttpsUrl(original);
  if (!source || !original) return undefined;

  if (prepared && typeof prepared === 'object' && 'sourceUrl' in prepared && prepared.sourceUrl === original && 'url' in prepared) {
    const preview = unsignedHttpsUrl(prepared.url);
    const copy = source.pathname.match(COPY_ORIGINAL)?.[1];
    if (preview && copy && preview.origin === source.origin) {
      const prefix = copy + GALLERY_HOVER_PROFILE.version + '/';
      if (preview.pathname.startsWith(prefix) && /^[a-f0-9]{64}\.mp4$/.test(preview.pathname.slice(prefix.length))) {
        return preview.href;
      }
    }
  }

  return Object.hasOwn(registered, original) ? registered[original] : undefined;
}
