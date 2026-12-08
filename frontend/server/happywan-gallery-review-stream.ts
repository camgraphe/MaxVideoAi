import type { HappyWanReviewPart } from './happywan-gallery-review';
import { happyWanReviewReferenceFormat } from './happywan-gallery-review-references';
import { createSignedDownloadUrl } from './storage-read';

const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Referrer-Policy': 'no-referrer',
};
type Method = 'GET' | 'HEAD';
type Media = { key: string; kind: HappyWanReviewPart; size?: number } | { key: string; kind: 'reference'; size: number; mime: string };
type Transport = { sign: (key: string, method: Method) => Promise<string>; fetch: typeof fetch };
const defaultTransport: Transport = {
  sign: (key, method) => createSignedDownloadUrl(key, { method, expiresInSeconds: 30 }),
  fetch: (url, init) => fetch(url, init),
};

export function happyWanGalleryReviewError(status: number, size?: number) {
  return new Response(null, { status, headers: { ...privateHeaders,
    ...(status === 416 && size ? { 'Accept-Ranges': 'bytes', 'Content-Range': `bytes */${size}` } : {}),
  } });
}

export async function streamHappyWanGalleryReviewMedia(
  request: Request, method: Method, media: Media, transport = defaultTransport,
) {
  const rawRange = method === 'GET' ? request.headers.get('range') : null;
  const requested = rawRange?.match(/^bytes=(?:(\d{1,12})-(\d{0,12})|-(\d{1,12}))$/);
  if (rawRange && !requested) return happyWanGalleryReviewError(416, media.size);
  const referenceFormat = media.kind === 'reference' ? happyWanReviewReferenceFormat(media.mime) : null;
  if (media.kind === 'reference' && !referenceFormat) return happyWanGalleryReviewError(404);
  const mime = media.kind === 'reference' ? media.mime : media.kind === 'poster' ? 'image/jpeg' : 'video/mp4';
  const maxBytes = referenceFormat?.maxSize ?? (media.kind === 'original' ? 100 * 1024 * 1024 : 2 * 1024 * 1024);
  const matchesSize = (size: number) => Number.isSafeInteger(size) && size > 0 && size <= maxBytes && (media.size === undefined || size === media.size);
  try {
    const url = await transport.sign(media.key, method);
    const upstream = await transport.fetch(url, { method, cache: 'no-store', redirect: 'error',
      ...(rawRange ? { headers: { Range: rawRange } } : {}),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]),
    });
    const received = upstream.headers.get('content-range');
    const size = Number(upstream.headers.get('content-length'));
    const wrongResponse = async () => { await upstream.body?.cancel(); return happyWanGalleryReviewError(502); };
    if (requested && upstream.status === 416) {
      const sourceSize = Number(received?.match(/^bytes \*\/(\d{1,12})$/)?.[1]);
      await upstream.body?.cancel();
      return matchesSize(sourceSize) ? happyWanGalleryReviewError(416, sourceSize) : happyWanGalleryReviewError(502);
    }
    if (upstream.headers.get('content-type')?.split(';')[0].trim() !== mime || (method === 'GET' && !upstream.body)) return wrongResponse();
    if (requested) {
      const bounds = received?.match(/^bytes (\d{1,12})-(\d{1,12})\/(\d{1,12})$/);
      if (upstream.status !== 206 || !bounds) return wrongResponse();
      const [, startText, endText, totalText] = bounds;
      const start = Number(startText), end = Number(endText), total = Number(totalText);
      const expectedStart = requested[3] === undefined ? Number(requested[1]) : Math.max(0, total - Number(requested[3]));
      const expectedEnd = requested[2] ? Math.min(total - 1, Number(requested[2])) : total - 1;
      if (!matchesSize(total) || start !== expectedStart || end !== expectedEnd || end < start || size !== end - start + 1) return wrongResponse();
    } else if (upstream.status !== 200 || !matchesSize(size) || received) return wrongResponse();
    return new Response(method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers: {
      ...privateHeaders, 'Content-Type': mime, 'Content-Length': String(size), 'Accept-Ranges': 'bytes',
      ...(received ? { 'Content-Range': received } : {}),
    } });
  } catch { return happyWanGalleryReviewError(502); }
}
