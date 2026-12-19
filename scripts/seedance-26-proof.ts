import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
import type { MarketingMediaFile } from '../frontend/lib/marketing-media';
import type { MarketingRow } from '../frontend/server/marketing-media/store';
import { measuredEditRuntime } from '../frontend/server/marketing-media/measured-edit-runtime';
import { isMarketingCopy, marketingUrl, reviewedFilm, filmRegistry, displayId, approved, reviewedSource, type ReviewedFilm } from '../frontend/server/seedance-26/reviewed-films';
import { configuredCamgraphOwner } from '../frontend/server/seedance-26/camgraph-owner';
import { productionShot } from '../frontend/server/seedance-26/production-references';
import { plannedShots, type Shot } from '../frontend/server/seedance-26/shot-list';
import { readLocalSelection } from '../frontend/server/seedance-26/review';
import { seedanceOutputDimensions } from '../frontend/lib/seedance-output-dimensions';
import { verifyPublicMediaHttp } from '../frontend/server/media/public-http-readiness';
import { getRuntimeModelById } from '../frontend/config/model-runtime';
import { isLocalPublicExamplesEnabled } from '../frontend/server/local-public-examples';
import { cinemaShot, prepareChapters } from './seedance-26-cinema';
import edition from '../docs/model-launch/seedance-2-6/cinema.json';
import scenes from '../docs/model-launch/seedance-2-6/storyboards.json';

const registry = 'frontend/config/seedance-26-reviewed-films.json';
const displays = 'frontend/config/model-cinematic-hero-displays.json';
const digest = (data: Buffer | string) => createHash('sha256').update(data).digest('hex');
const frontend = createRequire(join(process.cwd(), 'frontend/package.json'));

function exactFile(row: MarketingRow, url: unknown, kind: 'video' | 'image') {
  const file = row.files.find(f => f.url === url);
  assert(file && /^[a-f0-9]{64}$/.test(file.sha256), 'Missing public copy');
  const ext = file.url.split('.').pop()!;
  assert(kind === 'video' ? ext === 'mp4' && file.mime === 'video/mp4'
    : /^(jpg|jpeg|png|webp|avif)$/.test(ext) && file.mime.startsWith('image/'), 'Wrong public media type');
  const publicUrl = marketingUrl(row.copy_id, { sha256: file.sha256, ext });
  assert(isMarketingCopy(file.url, publicUrl), 'Review requires a content-addressed public copy');
  return { file, ext, publicUrl };
}

/** Only after the gallery and account checks. No request goes to an original owner URL. */
export function proofCandidate(row: MarketingRow, shot: Shot, owner: string) {
  const selection = shot.id === 'every-floor' || shot.id === 'the-drowned-heir' ? edition[shot.id] : undefined;
  const slot = selection?.slot ?? scenes.find(s => s.id === shot.id && s.model === shot.engineId)?.kind ??
    (shot.category === 'launch' && shot.copy && ['relais', 'taxi'].includes(shot.id) ? 'hero' : null);
  assert(slot && owner && owner === row.source_user_id && row.state === 'ready' && !row.tombstone, 'Missing approved owner or copy');
  assert(/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(row.copy_id), 'Malformed copy');
  const { publication, recreation_snapshot: recipe } = row;
  const source = row.source_record?.job as Record<string, unknown> | undefined;
  assert(source && source.job_id === row.video_id && source.user_id === owner && source.status === 'completed'
    && source.provider === 'byteplus_modelark' && source.engine_id === shot.engineId && source.prompt === shot.prompt
    && (row.copied_by === owner || row.permission_confirmed === true), 'Expected the original authorized Camgraph job');
  const core = recipe.core as Record<string, unknown>, refs = recipe.refs as Record<string, unknown>;
  const measured = shot.mode === 'v2v' ? measuredEditRuntime(row.source_record) : undefined;
  assert(publication.duration_sec === shot.durationSec && core.durationSec === source.duration_sec &&
    (measured ?? core.durationSec) === shot.durationSec, 'Wrong measured runtime or receipt');
  assert(shot.resolution && shot.durationSec && recipe.engineId === shot.engineId && recipe.inputMode === shot.mode
    && recipe.prompt === shot.prompt && publication.engine_id === shot.engineId && publication.prompt === shot.prompt
    && core.aspectRatio === shot.aspectRatio && core.resolution === shot.resolution
    && core.audio === shot.generateAudio && publication.has_audio === shot.generateAudio, 'Wrong model, prompt or settings');
  const dimensions = seedanceOutputDimensions(shot.engineId, shot.resolution, shot.aspectRatio);
  assert(dimensions && dimensions.width === publication.marketing_output_width && dimensions.height === publication.marketing_output_height,
    'Verify the actual output dimensions first');
  assert((!refs.imageUrl || !refs.firstFrameUrl || refs.imageUrl === refs.firstFrameUrl)
    && (!refs.endImageUrl || !refs.lastFrameUrl || refs.endImageUrl === refs.lastFrameUrl), 'Ambiguous frame inputs');
  const frames = [refs.imageUrl || refs.firstFrameUrl, refs.endImageUrl || refs.lastFrameUrl].filter(Boolean);
  function urls(key: string) {
    const values = refs[key] ?? [];
    assert(Array.isArray(values) && values.every(value => typeof value === 'string' && value.length > 0),
      'Invalid source array');
    return values as string[];
  }
  const clips = urls('videoUrls');
  const references = urls('referenceImages');
  const mixed = shot.category === 'later';
  assert(!refs.audioUrl && !urls('audioUrls').length && clips.length === (mixed ? 1 : 0)
    && (shot.mode === 'ref2v' && !mixed
      ? selection ? references.length === selection.stills.length : slot === 'hero' && references.length >= 1 && references.length <= 2
      : references.length === (shot.mode === 'ref2v' ? shot.requires.length - 1 : 0))
    && frames.length === (shot.mode === 'i2v' ? shot.requires.length : 0)
    && (!frames.length || (refs.imageUrl || refs.firstFrameUrl)), 'Unexpected media roles');
  const sourceUrls = [...frames, ...references];
  assert(new Set(sourceUrls).size === sourceUrls.length, 'Duplicate inputs');
  const sourceClip = clips.length ? exactFile(row, clips[0], 'video') : null;
  const images = [publication.thumb_url, ...sourceUrls].map(url => exactFile(row, url, 'image'));
  const video = exactFile(row, publication.video_url, 'video');
  const select = (metadata: { width: number; height: number }[]) => {
    assert.equal(metadata.length, images.length);
    const [poster, ...inputs] = images.map(({ file, ext }, i) => ({ sha256: file.sha256, ext, ...metadata[i] }));
    const { engineId, mode, prompt, durationSec, resolution, aspectRatio, generateAudio: audio } = shot;
    return reviewedFilm.parse({ engineId, slot, jobId: row.video_id, copyId: row.copy_id, sha256: video.file.sha256,
      prompt, mode, durationSec, resolution, aspectRatio, audio, poster, inputs, reviewed: true,
      ...(sourceClip ? { sourceSha256: sourceClip.file.sha256 } : {}),
      ...(selection && { titles: selection.titles }),
      ...(!selection && slot === 'hero' && shot.copy && { titles: { en: shot.copy.en.title, fr: shot.copy.fr.title, es: shot.copy.es.title } }),
    });
  };
  return { video, images, sourceClip, select };
}

async function still(file: MarketingMediaFile, url: string) {
  assert(file.sizeBytes > 0 && file.sizeBytes <= 32 * 1024 ** 2, 'Out-of-range public image');
  const response = await fetch(url, { signal: AbortSignal.timeout(20000), redirect: 'error' });
  assert(response.ok && Number(response.headers.get('content-length')) === file.sizeBytes &&
    response.headers.get('content-type')?.split(';')[0] === file.mime, 'Public image unavailable');
  const bytes = Buffer.from(await response.arrayBuffer());
  assert(bytes.length === file.sizeBytes && digest(bytes) === file.sha256, 'Public still mismatch');
  const { width, height } = await frontend('sharp')(bytes).metadata();
  return { bytes, width, height };
}

export function nextRegistry(current: string, film: ReviewedFilm) {
  const prior = filmRegistry.parse(JSON.parse(current));
  assert(!prior.some(f => f.engineId === film.engineId && f.slot === film.slot), 'Slot already in use');
  return JSON.stringify(filmRegistry.parse([...prior, film]), null, 2) + '\n';
}

async function prepare() {
  const [id, jobId, flag, approval, ...rest] = process.argv.slice(2);
  assert(id && jobId && (!flag || (flag === '--approve' && approval)) && !rest.length,
    'Usage: scripts/seedance-26-proof.ts <shot> <public-job> [--approve <preview-sha256>]');
  const owner = configuredCamgraphOwner();
  assert(owner && !process.env.CI && process.env.MARKETING_MEDIA_ENABLED === '1', 'Local Camgraph review only');
  assert(!isLocalPublicExamplesEnabled(), 'Select a live curated gallery before promoting a film');
  const shot = cinemaShot(id) ?? productionShot(readLocalSelection() ?? plannedShots(), id);
  assert(shot && getRuntimeModelById(shot.engineId)?.publication.model.published, 'Select an available shot on its own model');
  const { listModelExamplePlaylist, getPublicVideoIds } = await import('../frontend/server/videos');
  const { readMarketingRow } = await import('../frontend/server/marketing-media/store');
  const playlist = await listModelExamplePlaylist('examples-' + shot.engineId, 200);
  const clip = playlist.videos.find(v => v.id === jobId && v.engineId === shot.engineId);
  assert(playlist.managed && clip && (await getPublicVideoIds([jobId])).has(jobId), 'Missing live, curated gallery clip');
  const row = await readMarketingRow(jobId);
  assert(row && row.video_id === jobId);
  const { video, images, sourceClip, select } = proofCandidate(row, shot, owner);
  assert(isMarketingCopy(clip.videoUrl, video.publicUrl) && isMarketingCopy(clip.thumbUrl, images[0].publicUrl)
    && clip.generationMode === shot.mode && clip.hasAudio === shot.generateAudio && clip.prompt === shot.prompt
    && clip.aspectRatio === shot.aspectRatio && clip.durationSec === shot.durationSec, 'Gallery does not match');
  await verifyPublicMediaHttp(video.publicUrl, { bytes: video.file.sizeBytes, mime: video.file.mime });
  const assets = await Promise.all(images.map(i => still(i.file, i.publicUrl)));
  const film = select(assets.map(({ width, height }) => ({ width, height })));
  if (sourceClip) {
    const parent = reviewedSource(film, approved);
    const original = parent && playlist.videos.find(v => v.id === parent.jobId && v.engineId === film.engineId);
    assert(parent && original && (await getPublicVideoIds([parent.jobId])).has(parent.jobId)
      && isMarketingCopy(original.videoUrl, marketingUrl(parent.copyId, { ...parent, ext: 'mp4' }))
      && isMarketingCopy(original.thumbUrl, marketingUrl(parent.copyId, parent.poster)),
      'Publish and review the exact original for this same model before the derived take');
    await verifyPublicMediaHttp(sourceClip.publicUrl, { bytes: sourceClip.file.sizeBytes, mime: sourceClip.file.mime });
  }
  const old = readFileSync(registry, 'utf8');
  const next = nextRegistry(old, film);
  const hash = digest(next);
  console.log(JSON.stringify({ shot: id, candidate: film, approval: hash }, null, 2));
  if (!flag) return;
  assert(hash === approval && readFileSync(registry, 'utf8') === old, 'Review the current candidate before approval');
  const previous = readFileSync(displays);
  // Only local files. The hero uses the site's existing, hash-checked responsive preparation.
  const dir = mkdtempSync(join(tmpdir(), 'seedance-26-hero-'));
  try {
    if (film.slot === 'prompt') await prepareChapters(film, video.publicUrl, video.file.sizeBytes, dir);
    writeFileSync(registry, next);
    if (film.slot === 'hero') {
      const file = join(dir, 'poster.' + film.poster.ext);
      writeFileSync(file, assets[0].bytes);
      execFileSync(process.execPath, ['frontend/scripts/prepare-cinematic-hero-images.mjs',
        '--source=' + displayId(film) + '=' + file, '--write'], { stdio: 'inherit' });
    }
  } catch (error) {
    if (readFileSync(registry, 'utf8') === next) writeFileSync(registry, old);
    if (film.slot === 'hero') writeFileSync(displays, previous);
    throw error;
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

if (require.main === module) {
  prepare().catch(error => {
    console.error(error instanceof assert.AssertionError ? error.message : 'Check the local configuration, approved marketing media and live gallery.');
    process.exitCode = 1;
  });
}
