import { createHash } from 'node:crypto';
import { listNanoBanana3EditorialImages } from '@/lib/nano-banana-3-editorial-images';
import { CANONICAL_PRODUCTION_ORIGIN, SITE_ORIGIN } from '@/lib/siteOrigin';
import { NANO_BANANA_3_ENGINE_ID } from '@/lib/image/nano-banana-3';

const examples = listNanoBanana3EditorialImages(NANO_BANANA_3_ENGINE_ID);
const sourceIds = new Set(examples.flatMap(example => example.sourceImageId ? [example.sourceImageId] : []));
const originals = examples.filter(example => sourceIds.has(example.id)).map(example => example.original);

/** Only original files explicitly used by a reviewed recipe can bypass owned uploads. */
export function getNanoBanana3EditorialReference(url: string) {
  let parsed: URL;
  try { parsed = new URL(url); } catch { return undefined; }
  if (url !== `${parsed.origin}${parsed.pathname}`) return undefined;
  const trustedOrigins = [
    CANONICAL_PRODUCTION_ORIGIN,
    SITE_ORIGIN,
    ...[process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].filter(Boolean).map(host => `https://${host}`),
  ];
  const localPreview = process.env.NODE_ENV === 'development' && parsed.protocol === 'http:' &&
    ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname);
  if (!localPreview && !trustedOrigins.includes(parsed.origin)) return undefined;
  return originals.find(original => original.url === parsed.pathname);
}

export function matchesNanoBanana3EditorialReference(bytes: Buffer, original: (typeof originals)[number]): boolean {
  return createHash('sha256').update(bytes).digest('hex') === original.sha256;
}
