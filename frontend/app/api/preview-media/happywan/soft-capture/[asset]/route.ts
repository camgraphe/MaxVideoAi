import { Buffer } from 'node:buffer';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const videoBytes = 45_212_343;
const maxPosterBytes = 32_768;
const responseHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
};
type RouteContext = { params: Promise<{ asset: string }> };

function reviewVideoUrl(): URL | null {
  const value = process.env.MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_VIDEO_URL;
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && url.hostname.endsWith('.fal.media')
      && !url.username && !url.password && !url.port && !url.hash && !url.search
      && url.pathname.endsWith('.mp4') ? url : null;
  } catch {
    return null;
  }
}

function reviewPoster(): ArrayBuffer | null {
  const first = process.env.MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_POSTER_B64;
  if (!first) return null;
  const value = first + (process.env.MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW_POSTER_B64_TAIL ?? '');
  if (value.length > Math.ceil(maxPosterBytes / 3) * 4 || !/^[\w+/]+={0,2}$/.test(value)) return null;
  const bytes = Buffer.from(value, 'base64');
  if (bytes.length < 12 || bytes.length > maxPosterBytes || bytes.toString('base64') !== value
    || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WEBP'
    || bytes.readUInt32LE(4) + 8 !== bytes.length) return null;
  return Uint8Array.from(bytes).buffer;
}

function hasExpectedMp4Headers(response: Response, range: string | null) {
  const length = Number(response.headers.get('content-length'));
  if (response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'video/mp4'
    || !Number.isSafeInteger(length) || length < 1) return false;
  if (!range) return response.status === 200 && length === videoBytes;
  const match = response.headers.get('content-range')?.match(/^bytes (\d+)-(\d+)\/(\d+)$/);
  if (!match || response.status !== 206) return false;
  const [start, end, size] = match.slice(1).map(Number);
  return size === videoBytes && start < size && end < size && end - start + 1 === length;
}

function invalidRange() {
  return new Response(null, {
    status: 416,
    headers: { ...responseHeaders, 'Accept-Ranges': 'bytes', 'Content-Range': 'bytes */' + videoBytes },
  });
}

async function respond(request: Request, { params }: RouteContext, method: 'GET' | 'HEAD') {
  const reject = (status: number) => new Response(null, { status, headers: responseHeaders });
  if (process.env.VERCEL_ENV !== 'preview' || process.env.MAXVIDEOAI_HAPPYWAN_SOFT_CAPTURE_PREVIEW !== '1') {
    return reject(404);
  }
  const { asset } = await params;
  if (asset === 'poster') {
    const poster = reviewPoster();
    if (!poster) return reject(404);
    return new Response(method === 'HEAD' ? null : poster, {
      headers: { ...responseHeaders, 'Content-Type': 'image/webp', 'Content-Length': String(poster.byteLength) },
    });
  }
  if (asset !== 'video') return reject(404);
  const url = reviewVideoUrl();
  if (!url) return reject(404);
  const range = request.headers.get('range');
  if (range && !/^bytes=(?:\d{1,12}-\d{0,12}|-\d{1,12})$/.test(range)) return invalidRange();

  try {
    const upstream = await fetch(url, {
      method,
      headers: range ? { Range: range } : undefined,
      cache: 'no-store',
      redirect: 'error',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(55_000)]),
    });
    if (upstream.status === 416) {
      await upstream.body?.cancel();
      return invalidRange();
    }
    if (!hasExpectedMp4Headers(upstream, range) || (method === 'GET' && !upstream.body)) {
      await upstream.body?.cancel();
      return reject(502);
    }
    const headers = new Headers({
      ...responseHeaders,
      'Accept-Ranges': 'bytes',
      'Content-Length': upstream.headers.get('content-length')!,
      'Content-Type': 'video/mp4',
    });
    const contentRange = upstream.headers.get('content-range');
    if (range && contentRange) headers.set('Content-Range', contentRange);
    return new Response(method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers });
  } catch {
    return reject(502);
  }
}

export function GET(request: Request, context: RouteContext) {
  return respond(request, context, 'GET');
}

export function HEAD(request: Request, context: RouteContext) {
  return respond(request, context, 'HEAD');
}
