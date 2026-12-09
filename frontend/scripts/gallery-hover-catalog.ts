import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs, promisify } from 'node:util';
import ffprobe from 'ffprobe-static';
import { PUBLIC_MARKETING_EXAMPLE_CANONICAL_SLUGS } from '@/config/model-families';
import { GALLERY_HOVER_PROFILE as profile } from '@/lib/gallery-hover-preview';
import {
  GALLERY_HOVER_MEDIA_ORIGIN, isCatalogGalleryHoverUrl, isPublicGalleryHoverSource, projectPublishedGalleryHoverCatalog, publicGalleryHoverObjectKey,
} from '@/server/gallery-hover-preview-source';
import { verifyPublicMediaHttp } from '@/server/media/public-http-readiness';
import { encodeGalleryHoverPreview } from '@/server/marketing-media/hover-preview';
import { buildPublicStorageUrl, uploadFileBufferToKey } from '@/server/storage';

const exec = promisify(execFile);
const frontend = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const projection = join(frontend, 'config/gallery-hover-catalog.generated.json');
const publicApi = 'https://maxvideoai.com/api';
// Legacy public cards used by the Dreamina comparison outside the examples galleries.
const comparisonWatchIds = [
  'job_f9e077a0-2568-464e-a4e6-962537320dec',
  'job_f2605150-0d2a-48ad-b1a9-bba8891d568b',
];
const maxInputBytes = 80 * 1024 ** 2;
const manifestMaxAgeMs = 45 * 60_000;

type PublicCard = { id: string; videoUrl?: string; previewVideoUrl?: string };
type Source = { source: string; ids: string[]; pages: string[]; preview: boolean };
type Inventory = { capturedAt: string; sources: Source[]; disallowed: string[]; scopes: { family: string; sort: string; items: number }[] };
type Prepared = { source: string; state: 'ready' | 'published'; key: string; size: number; digest: string; url?: string };
type Result = Prepared | { source: string; state: 'omitted' | 'retry'; reason: string };

const [command, ...args] = process.argv.slice(2);
const { values } = parseArgs({ args, options: {
  'work-dir': { type: 'string' }, limit: { type: 'string' }, workers: { type: 'string' },
  ffmpeg: { type: 'string' }, 'ffprobe': { type: 'string' }, 'retry-omitted': { type: 'boolean' },
} });

function boundedInt(value: string | undefined, fallback: number, max: number) {
  const num = value === undefined ? fallback : Number(value);
  if (!Number.isSafeInteger(num) || num < 1 || num > max) throw new Error(`The value must be between 1 and ${max}.`);
  return num;
}

const work = values['work-dir'] ? resolve(values['work-dir']) : null;
const limit = boundedInt(values.limit, 50, 1000);
const workers = boundedInt(values.workers, 5, 10);
const hash = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const readJson = async <T>(path: string) => JSON.parse(await readFile(path, 'utf8')) as T;
async function saveJson(path: string, value: unknown) {
  await writeFile(path + '.tmp', JSON.stringify(value, null, 2) + '\n');
  await rename(path + '.tmp', path);
}

async function pool<T>(inputs: T[], concurrency: number, processItem: (item: T) => Promise<void>) {
  let index = 0;
  await Promise.all(Array.from({ length: Math.min(inputs.length, concurrency) }, async () => {
    while (index < inputs.length) await processItem(inputs[index++]!);
  }));
}

async function capture(): Promise<Inventory> {
  const sources = new Map<string, { ids: Set<string>; pages: Set<string>; preview: boolean }>();
  const disallowed = new Set<string>();
  const scopes: Inventory['scopes'] = [];
  const record = (card: PublicCard, scope: string) => {
    if (!isPublicGalleryHoverSource(card.videoUrl)) {
      disallowed.add(card.id);
      return;
    }
    const item = sources.get(card.videoUrl) ?? { ids: new Set<string>(), pages: new Set<string>(), preview: false };
    item.ids.add(card.id);
    item.pages.add(scope);
    item.preview ||= Boolean(card.previewVideoUrl);
    sources.set(card.videoUrl, item);
  };
  const requests = ['', ...PUBLIC_MARKETING_EXAMPLE_CANONICAL_SLUGS].flatMap(family =>
    ['playlist', 'date-desc'].map(sort => ({ family, sort })));
  await pool(requests, Math.min(workers, 4), async ({ family, sort }) => {
    const seen = new Set<string>();
    for (let offset = 0, page = 0; ; page++) {
      if (page === 20) throw new Error(`Public catalog pagination did not end for ${family || 'hub'}.`);
      const url = new URL(publicApi + '/examples');
      url.search = new URLSearchParams({ locale: 'en', sort, limit: '120', offset: String(offset), ...(family ? { engine: family } : {}) }).toString();
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(25_000) });
      if (!response.ok) throw new Error(`Public catalog returned HTTP ${response.status} for ${family || 'hub'}.`);
      const payload = await response.json() as { ok?: boolean; cards?: PublicCard[]; hasMore?: boolean };
      if (!payload.ok || !Array.isArray(payload.cards)) throw new Error('Public catalog payload is invalid.');
      for (const card of payload.cards) {
        if (typeof card.id !== 'string' || seen.has(card.id)) continue;
        seen.add(card.id);
        record(card, family || 'hub');
      }
      if (!payload.hasMore || payload.cards.length === 0) break;
      offset += payload.cards.length;
    }
    scopes.push({ family: family || 'hub', sort, items: seen.size });
  });
  await pool(comparisonWatchIds, 2, async id => {
    const response = await fetch(publicApi + '/videos/' + encodeURIComponent(id), {
      redirect: 'error', signal: AbortSignal.timeout(25_000),
    });
    if (response.status === 404) return;
    if (!response.ok) throw new Error(`Public video lookup returned HTTP ${response.status}.`);
    const payload = await response.json() as { ok?: boolean; video?: PublicCard & { visibility?: string; indexable?: boolean } };
    const video = payload.video;
    if (!payload.ok || video?.id !== id) throw new Error('Public video lookup returned a different identity.');
    if (video.visibility === 'public' && video.indexable === true) record(video, 'compare');
  });
  return { capturedAt: new Date().toISOString(), scopes, disallowed: [...disallowed],
    sources: [...sources].sort(([a], [b]) => a.localeCompare(b)).map(([source, item]) =>
      ({ source, ids: [...item.ids], pages: [...item.pages], preview: item.preview })) };
}

async function download(source: string): Promise<Buffer | null> {
  if (!isPublicGalleryHoverSource(source)) throw new Error('Source is outside the public catalog.');
  const response = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(60_000),
    headers: { 'Accept-Encoding': 'identity' } });
  try {
    if (!response.ok || !response.body) throw new Error(`Original returned HTTP ${response.status}.`);
    const mime = response.headers.get('content-type')?.split(';')[0];
    if (!mime || !['video/mp4', 'video/quicktime', 'video/webm', 'application/octet-stream'].includes(mime)) return null;
    const declared = Number(response.headers.get('content-length'));
    if (declared > maxInputBytes) return null;
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of response.body as unknown as AsyncIterable<Uint8Array>) {
      size += chunk.byteLength;
      if (size > maxInputBytes) return null;
      chunks.push(Buffer.from(chunk));
    }
    if (!size || (declared && size !== declared)) throw new Error('Original did not download completely.');
    return Buffer.concat(chunks, size);
  } finally {
    if (!response.body?.locked) await response.body?.cancel().catch(() => undefined);
  }
}

async function prepare(source: string, dir: string): Promise<Result> {
  try {
    const original = await download(source);
    if (!original) return { source, state: 'omitted', reason: 'Unsupported source type or size.' };
    const data = await encodeGalleryHoverPreview(original, AbortSignal.timeout(35_000), values.ffmpeg);
    if (!data) return { source, state: 'omitted', reason: 'Original or encode is outside the hover profile.' };
    const key = hash(source);
    await writeFile(join(dir, key + '.mp4'), data);
    return { source, state: 'ready', key, digest: hash(data), size: data.length };
  } catch (error) {
    const message = error instanceof Error ? error.message.split('\n')[0] : 'Unexpected preparation error.';
    return { source, state: 'retry', reason: message.startsWith('Command failed:') ? 'Media tool failed.' : message };
  }
}

async function inspectPreview(path: string) {
  const { stdout } = await exec(values.ffprobe ?? ffprobe.path!, ['-v', 'error', '-show_entries',
    'stream=codec_type,codec_name,pix_fmt,width,height,avg_frame_rate:format=duration', '-of', 'json', path], { timeout: 10_000 });
  const result = JSON.parse(stdout) as { streams: { codec_type: string; codec_name: string; pix_fmt: string; width: number; height: number; avg_frame_rate: string }[]; format: { duration: string } };
  const [video] = result.streams;
  const [frames, seconds] = video?.avg_frame_rate.split('/').map(Number) ?? [];
  const fps = Number(frames) / Number(seconds);
  const duration = Number(result.format.duration);
  if (result.streams.length !== 1 || video?.codec_type !== 'video' || video.codec_name !== 'h264' ||
      video.pix_fmt !== 'yuv420p' || Math.min(video.width, video.height) < 2 ||
      Math.max(video.width, video.height) > profile.maxEdge || !(fps > 0 && fps <= profile.maxFps) ||
      !(duration > 0 && duration <= profile.durationSec + 0.1))
    throw new Error('Prepared file is outside the silent hover profile.');
  return { width: video.width, height: video.height, fps, duration };
}

async function publish(entry: Prepared, dir: string): Promise<Prepared> {
  const key = publicGalleryHoverObjectKey(entry.source, entry.digest);
  if (!key || entry.key !== hash(entry.source)) throw new Error('Prepared file has an invalid source identity.');
  const url = `${GALLERY_HOVER_MEDIA_ORIGIN}/${key}`;
  if (buildPublicStorageUrl(key) !== url) throw new Error('Configure the verified public MaxVideoAI storage origin before publishing.');
  const path = join(dir, entry.key + '.mp4');
  const data = await readFile(path);
  if (data.length !== entry.size || data.length > profile.maxBytes || hash(data) !== entry.digest)
    throw new Error('Prepared asset differs from its manifest.');
  const media = await inspectPreview(path);
  const signal = AbortSignal.timeout(25_000);
  try {
    const uploaded = await uploadFileBufferToKey({
      key, data, mime: 'video/mp4', cacheControl: 'public, max-age=31536000, immutable', conditionalCreate: true, signal,
    });
    if (uploaded.url !== url || uploaded.key !== key) throw new Error('Storage returned a different object.');
  } catch (error) {
    if ((error as { context?: { code?: string } }).context?.code !== 'precondition-conflict') throw error;
  }
  await verifyPublicMediaHttp(url, { bytes: data.length, mime: 'video/mp4',
    prefix: data.subarray(0, 32), suffix: data.subarray(-32) }, { signal });
  return { ...entry, ...media, state: 'published', url };
}

function check(entries: Record<string, string>) {
  for (const [source, url] of Object.entries(entries)) {
    if (!isCatalogGalleryHoverUrl(source, url)) throw new Error('A catalog preview has an invalid public source or immutable URL.');
  }
}

async function run() {
  if (command === 'check') {
    const entries = await readJson<Record<string, string>>(projection);
    check(entries);
    console.log(`Validated ${Object.keys(entries).length} catalog hover references.`);
    return;
  }
  if (!work || !['inventory', 'prepare', 'publish', 'project'].includes(command ?? ''))
    throw new Error('Use inventory, prepare, publish or project with --work-dir, or check.');
  await mkdir(work, { recursive: true });
  const inventoryPath = join(work, 'inventory.json');
  if (command === 'inventory') {
    const inventory = await capture();
    await saveJson(inventoryPath, inventory);
    console.log(JSON.stringify({ sources: inventory.sources.length, scopes: inventory.scopes.length / 2, outsideOrigin: inventory.disallowed.length }));
    return;
  }
  const inventory = await readJson<Inventory>(inventoryPath);
  const dir = join(work, 'prepared');
  await mkdir(dir, { recursive: true });
  const ordered = inventory.sources.filter(item => isPublicGalleryHoverSource(item.source))
    .sort((a, b) => Number(b.pages.includes('hub')) - Number(a.pages.includes('hub')) || b.pages.length - a.pages.length);
  const readResult = async (source: string) =>
    readJson<Result>(join(dir, hash(source) + '.json')).catch(() => null);
  const resultPath = (source: string) => join(dir, hash(source) + '.json');
  const rows = await Promise.all(ordered.map(async row => ({ ...row, result: await readResult(row.source) })));
  if (command === 'prepare') {
    const selected = rows.filter(row => values['retry-omitted']
      ? row.result?.state === 'omitted'
      : !row.result || row.result.state === 'retry').slice(0, limit);
    let count = 0;
    await pool(selected, workers, async row => {
      await saveJson(resultPath(row.source), await prepare(row.source, dir));
      if (++count % 20 === 0) console.log(`Prepared ${count}/${selected.length} selected originals.`);
    });
    console.log(`Processed ${count} originals.`);
    return;
  }
  const captured = Date.parse(inventory.capturedAt);
  if (!Number.isFinite(captured) || captured > Date.now() || Date.now() - captured > manifestMaxAgeMs)
    throw new Error('Capture the current public inventory again before publishing or projecting.');
  if (command === 'publish') {
    const selected = rows.flatMap(row => row.result?.state === 'ready' && row.result.source === row.source ? [row.result] : []).slice(0, limit);
    let complete = 0;
    const failures: string[] = [];
    await pool(selected, workers, async entry => {
      try {
        await saveJson(resultPath(entry.source), await publish(entry, dir));
        if (++complete % 20 === 0) console.log(`Published and Range-checked ${complete}/${selected.length} selected clips.`);
      } catch (error) {
        const message = error instanceof Error ? error.message.split('\n')[0] : 'Unknown delivery error.';
        failures.push(entry.key.slice(0, 12) + ': ' + message);
      }
    });
    console.log(JSON.stringify({ published: complete, failed: failures }));
    if (failures.length) process.exitCode = 1;
    return;
  }
  const verified = rows.flatMap(row => row.result?.state === 'published' && row.result.source === row.source && row.result.url
    ? [[row.source, row.result.url] as const] : []);
  const previous = await readJson<Record<string, string>>(projection);
  const entries = projectPublishedGalleryHoverCatalog(new Set(ordered.map(row => row.source)), previous, verified);
  check(entries);
  await saveJson(projection, entries);
  console.log(`Projected ${Object.keys(entries).length} verified public clips from ${rows.length} originals.`);
}

run().catch(error => {
  console.error(error instanceof Error ? error.message : 'Gallery hover catalog failed.');
  process.exitCode = 1;
});
