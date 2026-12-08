import { createHash } from 'node:crypto';
import { headers } from 'next/headers';
import { query } from '@/lib/db';
import { publicExampleGenerationMode, publicExampleRequestedResolution } from '@/lib/example-recreation';
import { HAPPYWAN_MAX_REFERENCES, isHappyWanEngineId } from '@/lib/happywan';
import { HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX, HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX, isHappyWanGalleryReviewId } from '@/lib/happywan-gallery-review-paths';
import { EXTERNAL_FAL_IMPORT_ORIGIN } from './app-job-origin';
import { HAPPYWAN_EXAMPLE_IMPORT_SCHEMA } from './marketing-media/snapshot';
import { ownedMediaStorageKeyForUrl } from './storage-read';
import { resolveHappyWanReviewReferences, type HappyWanReviewReference } from './happywan-gallery-review-references';
import { listExampleFamilyPage } from './videos';
import { paginateGalleryVideos, sortVideosByPreference, type ExampleSort } from './videos-examples';
import type { GalleryVideo } from './videos-normalization';

export const HAPPYWAN_FAMILY_REVIEW_PLAYLIST = 'review-family-happywan';
export const HAPPYWAN_REVIEW_PLAYLIST_MARKER = 'HappyWan Camgraph protected gallery review';
const previewDatabaseFingerprint = '7a0df203fb17d7c1479abb12169774d3fb5c5a97fbd9ddeb5170a74a67480852';
const publicPlaylists = ['family-happywan', 'examples-happywan', 'examples-happywan-prime'];

export function getHappyWanGalleryReviewOrigin(env = process.env): string | null {
  if (env.VERCEL_ENV !== 'preview' || env.VERCEL_GIT_COMMIT_REF !== 'codex/happywan-launch'
    || env.NEXT_PHASE === 'phase-production-build'
    || !/^maxvideoai-[a-z0-9]+-camgraphes-projects\.vercel\.app$/.test(env.VERCEL_URL ?? '')
    || !/^[A-Za-z0-9+/]{43}=$/.test(env.MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY ?? '')) return null;
  try {
    const database = new URL(env.DATABASE_URL ?? '');
    const host = database.hostname.replace(/^([^.]+)-pooler\./, '$1.');
    if (database.protocol !== 'postgresql:' || createHash('sha256').update(host + database.pathname).digest('hex') !== previewDatabaseFingerprint
      || (database.port && database.port !== '5432') || database.hash
      || [...database.searchParams.keys()].some(key => key !== 'sslmode' && key !== 'channel_binding')) return null;
    return `https://${env.VERCEL_URL}`;
  } catch { return null; }
}

export async function canReadHappyWanGalleryReview(request?: Request) {
  const origin = getHappyWanGalleryReviewOrigin();
  if (!origin) return false;
  // Next can reconstruct the route URL using an internal origin. Check the ingress host.
  return (request?.headers ?? await headers()).get('host') === new URL(origin).host;
}

type ReviewRow = {
  job_id: string; user_id: string; name: string | null; engine_id: string; engine_label: string;
  video_url: string; thumb_url: string; preview_video_url: string; size_bytes: number | string;
  width: number; height: number; duration: string; duration_sec: number; created_at: Date | string;
  has_audio: boolean; aspect_ratio: string | null; matching_public_id: string | null;
  recorded_prompt: string | null; requested_resolution: string | null; generation_mode: string | null;
  recorded_settings: Record<string, unknown> | null; recorded_input_count: number | null;
  recorded_inputs: Parameters<typeof resolveHappyWanReviewReferences>[0];
  recorded_price_cents: number | null; recorded_currency: string | null;
};

async function readReviewRows(slug: string, engineIds: string[], clipHash?: string, includeRecording = false) {
  return query<ReviewRow>(`SELECT j.job_id,j.user_id,j.engine_id,j.engine_label,j.video_url,j.thumb_url,j.preview_video_url,
      j.duration_sec,j.created_at,j.has_audio,j.aspect_ratio,o.width,o.height,
      CASE WHEN $9::boolean AND $8::text IS NOT NULL THEN j.prompt END AS recorded_prompt,
      CASE WHEN $9::boolean AND $8::text IS NOT NULL THEN j.settings_snapshot#>>'{core,resolution}' END AS requested_resolution,
      CASE WHEN $9::boolean AND $8::text IS NOT NULL THEN j.settings_snapshot->>'inputMode' END AS generation_mode,
      CASE WHEN $9::boolean AND $8::text IS NOT NULL AND j.settings_snapshot IS NOT NULL THEN jsonb_build_object(
        'schemaVersion',j.settings_snapshot->'schemaVersion','surface',j.settings_snapshot->'surface',
        'engineId',j.settings_snapshot->'engineId','inputMode',j.settings_snapshot->'inputMode',
        'prompt',j.settings_snapshot->'prompt','negativePrompt',j.settings_snapshot->'negativePrompt',
        'core',jsonb_build_object('durationSec',j.settings_snapshot#>'{core,durationSec}','resolution',j.settings_snapshot#>'{core,resolution}',
          'aspectRatio',j.settings_snapshot#>'{core,aspectRatio}','audio',j.settings_snapshot#>'{core,audio}','fps',j.settings_snapshot#>'{core,fps}'),
        'advanced',jsonb_build_object('seed',j.settings_snapshot#>'{advanced,seed}')) END AS recorded_settings,
      CASE WHEN $9::boolean AND $8::text IS NOT NULL THEN
        CASE COALESCE(jsonb_typeof(j.settings_snapshot#>'{refs,inputs}'),'null')
          WHEN 'array' THEN jsonb_array_length(j.settings_snapshot#>'{refs,inputs}') WHEN 'null' THEN 0 END
      END AS recorded_input_count,
      CASE WHEN $9::boolean AND $8::text IS NOT NULL AND j.payment_status='paid_wallet' THEN j.final_price_cents END AS recorded_price_cents,
      CASE WHEN $9::boolean AND $8::text IS NOT NULL AND j.payment_status='paid_wallet' THEN j.currency END AS recorded_currency,
      recorded_refs.inputs AS recorded_inputs,
      CASE WHEN j.payment_status='external_not_billed' THEN a.size_bytes::text ELSE o.metadata#>>'{mediaFacts,original,sizeBytes}' END AS size_bytes,
      CASE WHEN j.payment_status='external_not_billed' THEN a.metadata->>'label' ELSE o.metadata->>'label' END AS name,
      o.metadata#>>'{mediaFacts,durationSec}' AS duration, public_copy.video_id AS matching_public_id
    FROM playlists p JOIN playlist_items pi ON pi.playlist_id=p.id
    JOIN app_jobs j ON j.job_id=pi.video_id AND j.user_id::text=p.created_by::text
    JOIN job_outputs o ON o.job_id=j.job_id AND o.user_id=j.user_id AND o.kind='video' AND o.position=0 AND o.status='ready'
    LEFT JOIN media_assets a ON a.source_job_id=j.job_id AND a.source_output_id=o.id AND a.user_id=j.user_id
      AND a.public_id=j.settings_snapshot#>>'{externalImport,videoAssetId}'
    LEFT JOIN LATERAL (
      SELECT jsonb_agg(jsonb_build_object('index',saved.position-1,'slotId',saved.input->>'slotId','kind',source.kind,
        'mime',source.mime_type,'size',source.size_bytes,'url',source.url,'durationSec',saved.input->'durationSec') ORDER BY saved.position) AS inputs
      FROM jsonb_array_elements(CASE WHEN $9::boolean AND $8::text IS NOT NULL
        AND jsonb_typeof(j.settings_snapshot#>'{refs,inputs}')='array' THEN j.settings_snapshot#>'{refs,inputs}' ELSE '[]'::jsonb END)
        WITH ORDINALITY AS saved(input,position)
      JOIN media_assets source ON source.user_id=j.user_id AND source.public_id=saved.input->>'assetId'
        AND source.url=saved.input->>'url' AND source.kind=saved.input->>'kind' AND source.mime_type=saved.input->>'type'
        AND source.status='ready' AND source.deleted_at IS NULL
      WHERE saved.position<=$10
    ) recorded_refs ON $9::boolean AND $8::text IS NOT NULL
    LEFT JOIN LATERAL (
      SELECT m.video_id FROM marketing_media m
      JOIN playlist_items public_item ON public_item.video_id=m.video_id
      JOIN playlists public_list ON public_list.id=public_item.playlist_id AND public_list.is_public
      CROSS JOIN LATERAL jsonb_array_elements(m.files) file
      WHERE public_list.slug=ANY($5::text[]) AND m.state='ready' AND NOT m.tombstone
        AND m.source_record->>'schemaVersion'=$6 AND m.publication->>'engine_id'=j.engine_id
        AND m.publication->>'visibility'='public' AND m.publication->>'indexable'='true'
        AND file->>'mime'='video/mp4' AND file->>'url'=m.publication->>'video_url'
        AND file->>'sha256'=j.settings_snapshot#>>'{externalImport,videoSha256}'
      ORDER BY m.video_id LIMIT 1
    ) public_copy ON TRUE
    WHERE p.slug=$1 AND NOT p.is_public AND p.description=$2 AND j.engine_id=ANY($3::text[])
      AND j.status='completed' AND j.surface='video' AND j.visibility='private' AND j.indexable IS FALSE AND NOT j.hidden
      AND j.provider='fal' AND j.video_url=o.url AND j.video_url=COALESCE(o.storage_url,o.url)
      AND j.thumb_url=o.thumb_url AND j.preview_video_url=o.preview_url
      AND (
        (j.payment_status='external_not_billed' AND j.settings_snapshot->>'origin'=$4
          AND o.metadata->>'origin'=$4 AND o.metadata#>>'{externalImport,videoAssetId}'=a.public_id
          AND a.kind='video' AND a.source='upload' AND a.status='ready' AND a.deleted_at IS NULL AND a.mime_type='video/mp4'
          AND j.video_url=a.url AND j.thumb_url=a.thumb_url AND j.preview_video_url=a.preview_url)
        OR ($1=$7 AND j.payment_status='paid_wallet' AND j.settings_snapshot->>'origin' IS NULL
          AND o.metadata->>'origin' IS NULL AND o.mime_type='video/mp4'
          AND o.metadata#>>'{mediaFacts,version}'='1' AND o.metadata#>>'{mediaFacts,source}'='probe'
          AND o.metadata#>>'{mediaFacts,original,url}'=j.video_url
          AND o.metadata#>>'{mediaFacts,original,sha256}' ~ '^[0-9a-f]{64}$')
      )
      AND ($8::text IS NULL OR left(encode(sha256(convert_to(j.job_id::text,'UTF8')),'hex'),32)=$8)
      AND EXISTS (SELECT 1 FROM playlists family JOIN playlist_items members ON members.playlist_id=family.id
        WHERE family.slug=$7 AND NOT family.is_public AND family.description=$2 AND family.created_by=p.created_by AND members.video_id=j.job_id)
    ORDER BY pi.order_index DESC, j.job_id`,
  [slug, HAPPYWAN_REVIEW_PLAYLIST_MARKER, engineIds, EXTERNAL_FAL_IMPORT_ORIGIN, publicPlaylists, HAPPYWAN_EXAMPLE_IMPORT_SCHEMA, HAPPYWAN_FAMILY_REVIEW_PLAYLIST, clipHash ?? null, includeRecording, HAPPYWAN_MAX_REFERENCES]);
}

export type HappyWanReviewPart = 'original' | 'loop' | 'poster';
export type HappyWanReviewClip = {
  video: GalleryVideo;
  matchingPublicId: string | null;
  assets: Record<HappyWanReviewPart, { key: string; kind: HappyWanReviewPart; size?: number }>;
  recording: { durationSec: number; inputCount: number | null; references: HappyWanReviewReference[] } | null;
};

function reviewClip(row: ReviewRow): HappyWanReviewClip | null {
  const { user_id: userId } = row;
  const title = row.name?.trim();
  const size = Number(row.size_bytes);
  const duration = Number(row.duration || row.duration_sec);
  if (!title || !isHappyWanEngineId(row.engine_id) || !Number.isSafeInteger(size) || size <= 0 || size > 100 * 1024 * 1024
    || !Number.isFinite(duration) || duration <= 0 || row.width < 1 || row.height < 1) return null;
  const [original, poster, loop] = [row.video_url, row.thumb_url, row.preview_video_url].map(url => ownedMediaStorageKeyForUrl({ url, userId }));
  if (!original?.endsWith('.mp4') || !poster?.endsWith('.jpg') || !loop?.endsWith('.mp4') || original === loop) return null;
  const id = 'hwr_' + createHash('sha256').update(row.job_id).digest('hex').slice(0, 32);
  const src = HAPPYWAN_GALLERY_REVIEW_MEDIA_PREFIX + id;
  return {
    video: { id, userId: null, engineId: row.engine_id, engineLabel: row.engine_label, durationSec: Math.round(duration),
      prompt: row.recorded_prompt ?? '', promptExcerpt: title, thumbUrl: `${src}/poster`, previewVideoUrl: `${src}/loop`, videoUrl: `${src}/original`,
      requestedResolution: publicExampleRequestedResolution(row.requested_resolution) ?? undefined,
      generationMode: publicExampleGenerationMode(row.generation_mode),
      settingsSnapshot: row.recorded_settings ?? undefined,
      finalPriceCents: row.recorded_price_cents ?? undefined, currency: row.recorded_currency ?? undefined,
      previewReviewHref: HAPPYWAN_GALLERY_REVIEW_WATCH_PREFIX + id, aspectRatio: row.aspect_ratio ?? undefined,
      outputWidth: row.width, outputHeight: row.height, createdAt: new Date(row.created_at).toISOString(),
      visibility: 'private', indexable: false, hasAudio: row.has_audio, canUpscale: false },
    matchingPublicId: row.matching_public_id,
    assets: { original: { key: original, kind: 'original', size }, poster: { key: poster, kind: 'poster' }, loop: { key: loop, kind: 'loop' } },
    recording: row.recorded_settings ? { durationSec: duration, inputCount: row.recorded_input_count,
      references: resolveHappyWanReviewReferences(row.recorded_inputs, row.generation_mode, userId) } : null,
  };
}

export function mergeHappyWanGalleryReview<T extends { id: string; previewVideoUrl?: string }>(
  publicVideos: readonly T[], review: readonly { video: T; matchingPublicId: string | null }[],
): T[] {
  const overlays = new Map(review.flatMap(clip => clip.matchingPublicId ? [[clip.matchingPublicId, clip.video.previewVideoUrl] as const] : []));
  const seen = new Set(publicVideos.map(video => video.id));
  return [...publicVideos.map(video => {
    const loop = overlays.get(video.id);
    return loop ? { ...video, previewVideoUrl: loop } : video;
  }), ...review.flatMap(({ video, matchingPublicId }) => {
    if (seen.has(video.id) || (matchingPublicId && seen.has(matchingPublicId))) return [];
    seen.add(video.id);
    return [video];
  })];
}

async function readReviewPlaylist(slug: string, engines: string[], clipHash?: string, includeRecording = false): Promise<HappyWanReviewClip[]> {
  return (await readReviewRows(slug, engines, clipHash, includeRecording)).flatMap(row => {
    const clip = reviewClip(row);
    return clip ? [clip] : [];
  });
}

export async function readHappyWanReviewFamilyPage(family: string | null, sort: ExampleSort, limit: number, offset: number) {
  if (family !== 'happywan' || !await canReadHappyWanGalleryReview()) return null;
  try {
    const review = await readReviewPlaylist(HAPPYWAN_FAMILY_REVIEW_PLAYLIST, ['happywan', 'happywan-prime']);
    if (!review.length) return null;
    const publicPage = await listExampleFamilyPage('happywan', { sort: 'playlist', limit: 30, offset: 0, includeVersionSamples: true });
    if (publicPage.hasMore) return null;
    return { ...paginateGalleryVideos(sortVideosByPreference(mergeHappyWanGalleryReview(publicPage.items, review), sort), limit, offset),
      versionSamples: publicPage.versionSamples };
  } catch {
    console.warn('[happywan-gallery-review] family preview unavailable');
    return null;
  }
}

export async function applyHappyWanReviewComparison(model: string, videos: GalleryVideo[]) {
  if (!isHappyWanEngineId(model) || !await canReadHappyWanGalleryReview()) return videos;
  try {
    const review = await readReviewPlaylist(`review-examples-${model}`, [model]);
    return mergeHappyWanGalleryReview(videos, review);
  } catch {
    console.warn('[happywan-gallery-review] comparison preview unavailable');
    return videos;
  }
}

export async function findHappyWanReviewClip(id: string, { includeRecording = false } = {}) {
  if (!getHappyWanGalleryReviewOrigin() || !isHappyWanGalleryReviewId(id)) return null;
  const [clip] = await readReviewPlaylist(HAPPYWAN_FAMILY_REVIEW_PLAYLIST, ['happywan', 'happywan-prime'], id.slice(4), includeRecording);
  return clip ?? null;
}
