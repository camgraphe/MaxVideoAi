import { createDecipheriv, createHash } from 'node:crypto';
import records from '@/config/model-cinematic-happywan-demos.json';
import { createSignedDownloadUrl } from '@/server/storage-read';
import { getCinematicEditorialPreviewSize, getHappyWanEditorialPreviewKey } from '@/app/(localized)/[locale]/(marketing)/models/[slug]/_lib/model-page-cinematic-editorial-review';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 30;

const storagePrefix = 'editorial/previews/happywan-modes/encrypted/';
const previewPrefix = '/api/preview-media/happywan/modes/';
const envelopeBytes = 28;
const mediaTypes = { webp: 'image/webp', mp4: 'video/mp4', m4a: 'audio/mp4' } as const;
const modeAssets: Readonly<Record<string, { kind: string; src: string }>> = records.assets;
const reviewedModeVideoPaths = new Set(Object.values(records.models)
  .flatMap(modes => Object.values(modes))
  .filter(mode => 'reviewed' in mode && mode.reviewed === true)
  .flatMap(mode => [...mode.sources, mode.result])
  .flatMap(id => modeAssets[id]?.kind === 'video' ? [modeAssets[id].src] : []));
const privateHeaders = {
  'Cache-Control': 'private, no-store',
  'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
};
type Context = { params: Promise<{ asset: string }> };
type MediaExtension = keyof typeof mediaTypes;

function parseRange(value: string, size: number) {
  const match = /^(?:bytes=(\d{1,12})-(\d{0,12})|bytes=-(\d{1,12}))$/.exec(value);
  if (!match) return null;
  const start = match[3] !== undefined ? Math.max(0, size - Number(match[3])) : Number(match[1]);
  const end = match[2] ? Math.min(size - 1, Number(match[2])) : size - 1;
  return start <= end ? { start, end } : null;
}

async function respond(request: Request, { params }: Context, method: 'GET' | 'HEAD') {
  const reject = (status: number) => new Response(null, { status, headers: privateHeaders });
  const encodedKey = getHappyWanEditorialPreviewKey();
  if (!encodedKey) return reject(404);
  const { asset } = await params;
  const extension = /^[a-f0-9]{64}\.(webp|mp4|m4a)$/.exec(asset)?.[1] as MediaExtension | undefined;
  if (!extension) return reject(404);
  const modeSize = (records.previewSizes as Record<string, number>)[asset];
  const editorialSize = getCinematicEditorialPreviewSize(asset);
  if (modeSize && editorialSize && modeSize !== editorialSize) return reject(404);
  const modeLimit = extension === 'mp4' && reviewedModeVideoPaths.has(previewPrefix + asset) ? 4_000_000 : 2_000_000;
  const size = editorialSize ?? (Number.isSafeInteger(modeSize) && modeSize > 0 && modeSize <= modeLimit ? modeSize : undefined);
  if (!size) return reject(404);
  const rangeHeader = method === 'GET' ? request.headers.get('range') : null;
  const range = rangeHeader ? parseRange(rangeHeader, size) : null;
  if (rangeHeader && !range) return new Response(null, { status: 416, headers: {
    ...privateHeaders, 'Accept-Ranges': 'bytes', 'Content-Range': `bytes */${size}`,
  } });

  try {
    const url = await createSignedDownloadUrl(storagePrefix + asset + '.enc', {
      expiresInSeconds: 30, ...(method === 'HEAD' ? { method } : {}),
    });
    const response = await fetch(url, {
      method, cache: 'no-store', redirect: 'error',
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(25_000)]),
    });
    if (response.status !== 200 || Number(response.headers.get('content-length')) !== size + envelopeBytes
      || response.headers.get('content-type') !== 'application/octet-stream') {
      await response.body?.cancel();
      return reject(502);
    }
    const headers = new Headers({ ...privateHeaders, 'Content-Type': mediaTypes[extension], 'Accept-Ranges': 'bytes',
      'Content-Length': String(range ? range.end - range.start + 1 : size) });
    if (method === 'HEAD') return new Response(null, { headers });

    // The backing bucket permits anonymous reads. Only this protected Preview
    // has the key and can return an authenticated, content-addressed asset.
    const envelope = Buffer.from(await response.arrayBuffer());
    if (envelope.byteLength !== size + envelopeBytes) return reject(502);
    const decipher = createDecipheriv('aes-256-gcm', Buffer.from(encodedKey, 'base64'), envelope.subarray(0, 12));
    decipher.setAAD(Buffer.from(asset));
    decipher.setAuthTag(envelope.subarray(12, envelopeBytes));
    const original = Buffer.concat([decipher.update(envelope.subarray(envelopeBytes)), decipher.final()]);
    if (createHash('sha256').update(original).digest('hex') !== asset.split('.')[0]) return reject(502);
    if (range) headers.set('Content-Range', `bytes ${range.start}-${range.end}/${size}`);
    const body = range ? original.subarray(range.start, range.end + 1) : original;
    return new Response(Uint8Array.from(body), { status: range ? 206 : 200, headers });
  } catch {
    return reject(502);
  }
}

export const GET = (request: Request, context: Context) => respond(request, context, 'GET');
export const HEAD = (request: Request, context: Context) => respond(request, context, 'HEAD');
