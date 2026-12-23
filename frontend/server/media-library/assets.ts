import { parseImageDisplay } from '@/lib/image-display';
import { readGeneratedVideoFacts } from '@/lib/generated-video-media-facts';
import { prepareOwnedImageThumbnail } from './owned-image-thumbnail';
import { adoptFinalOutputPoster } from './saved-output-poster';
import { resolveOwnedGeneratedVideo } from './generated-video-source';
import { randomUUID } from 'crypto';
import { persistLibraryAssetWithOrganization } from './organization-promotion';
import { readMediaFacts } from '@/lib/media-identity';
import { query } from '@/lib/db';
import { ensureMediaLibrarySchema } from '@/lib/schema';
import { recordUserAsset } from '@/server/storage';
import {
  buildMediaAssetInsert,
  inferMimeFromUrl,
  mapAssetRow,
  mapOutputRow,
  normalizeMediaAssetSource,
  normalizeMetadata,
  normalizeString,
  resolveLibraryAssetIdentity,
  type DbJobOutputRow,
  type DbMediaAssetRow,
  type MediaAssetRecord,
  type MediaKind,
} from '../media-library-records';
import {
  findLibraryAssetByOrigin as findLibraryAssetByOriginFromListing,
  listLibraryAssetPage as listLibraryAssetPageFromListing,
  type MediaLibraryReadOptions,
} from './asset-listing';
import { copyRemoteMedia, createRemoteVideoAssetThumbnail } from './asset-media';
import { resolveReusableImageDisplay, resolveReusableAssetPreviewUrl, resolveReusableAssetThumbUrl } from './asset-resolvers';
import type { MediaLibraryPage } from './pagination';

export async function listLibraryAssets(params: {
  userId: string;
  kind?: MediaKind | null;
  source?: string | null;
  originUrl?: string | null;
  includeOutputs?: boolean;
  limit?: number;
  cursor?: string | null;
  q?: string | null;
}): Promise<MediaAssetRecord[]> {
  const page = await listLibraryAssetPage({
    userId: params.userId,
    kind: params.kind,
    source: params.source,
    originUrl: params.originUrl,
    includeOutputs: params.includeOutputs,
    limit: params.limit,
    cursor: params.cursor ?? null,
    q: params.q ?? null,
  });
  return page.items;
}

export async function listLibraryAssetPage(params: {
  userId: string;
  kind?: MediaKind | null;
  source?: string | null;
  originUrl?: string | null;
  includeOutputs?: boolean;
  limit?: number;
  cursor?: string | null;
  q?: string | null;
}, options: MediaLibraryReadOptions = {}): Promise<MediaLibraryPage<MediaAssetRecord>> {
  return listLibraryAssetPageFromListing(params, options);
}

export async function findLibraryAssetByOrigin(params: {
  userId: string;
  originUrl: string;
  kind?: MediaKind | null;
  source?: string | null;
}, options: MediaLibraryReadOptions = {}): Promise<MediaAssetRecord | null> {
  return findLibraryAssetByOriginFromListing(params, options);
}

export async function ensureReusableAsset(params: {
  userId: string;
  url: string;
  kind: MediaKind;
  source?: unknown;
  sourceJobId?: string | null;
  sourceOutputId?: string | null;
  label?: string | null;
  mimeType?: string | null;
  width?: number | null;
  height?: number | null;
  sizeBytes?: number | null;
  durationSec?: number | null;
  thumbUrl?: string | null;
  previewUrl?: string | null;
  metadata?: Record<string, unknown> | null;
  allowRemoteThumbnailFallback?: boolean;
}, dependencies: { copyRemoteMediaFn?: typeof copyRemoteMedia } = {}): Promise<MediaAssetRecord> {
  await ensureMediaLibrarySchema();
  const source = normalizeMediaAssetSource(params.source);
  const normalizedUrl = normalizeString(params.url);
  if (!normalizedUrl) throw new Error('URL_REQUIRED');
  const host = new URL(normalizedUrl).host.toLowerCase();
  const shouldCopy = source === 'saved_job_output' || host === 'fal.media' || host.endsWith('.fal.media');
  const measureCopiedAudio = params.kind === 'audio' && shouldCopy;
  const ownedGeneratedVideo = params.kind === 'video' && source === 'saved_job_output' && params.sourceOutputId
    ? await resolveOwnedGeneratedVideo({ userId: params.userId, sourceOutputId: params.sourceOutputId,
        sourceJobId: params.sourceJobId, url: params.url.trim() }) : undefined;
  const suppliedMetadata = { ...(params.metadata ?? {}) };
  delete suppliedMetadata.thumbUrl;
  if (measureCopiedAudio) {
    delete suppliedMetadata.durationSec;
    delete suppliedMetadata.mediaFacts;
  }
  // Generated measurements come only from the verified output or received bytes.
  if (suppliedMetadata.mediaFacts && typeof suppliedMetadata.mediaFacts === 'object' && 'version' in suppliedMetadata.mediaFacts) {
    delete suppliedMetadata.mediaFacts;
  }
  const identity = resolveLibraryAssetIdentity({
    userId: params.userId, kind: params.kind, url: normalizedUrl, source,
    sourceOutputId: params.sourceOutputId ?? null,
  });
  const durationSec =
    !measureCopiedAudio && typeof params.durationSec === 'number' && Number.isFinite(params.durationSec) && params.durationSec > 0
      ? params.durationSec
      : null;
  const mediaWidth =
    typeof params.width === 'number' && Number.isFinite(params.width) && params.width > 0
      ? Math.round(params.width)
      : null;
  const mediaHeight =
    typeof params.height === 'number' && Number.isFinite(params.height) && params.height > 0
      ? Math.round(params.height)
      : null;
  let resolvedThumbUrl = await resolveReusableAssetThumbUrl({
    userId: params.userId,
    kind: params.kind,
    normalizedUrl,
    thumbUrl: params.thumbUrl,
    sourceJobId: params.sourceJobId ?? null,
    sourceOutputId: params.sourceOutputId ?? null,
  });
  const imageDisplay = params.kind === 'image' ? (params.sourceOutputId
    ? await resolveReusableImageDisplay({ userId: params.userId, normalizedUrl, sourceJobId: params.sourceJobId, sourceOutputId: params.sourceOutputId })
    : parseImageDisplay(suppliedMetadata.imageDisplay, normalizedUrl, params.previewUrl)) : undefined;
  delete suppliedMetadata.imageDisplay;
  if (imageDisplay) suppliedMetadata.imageDisplay = imageDisplay;
  const resolvedPreviewUrl = imageDisplay?.url ?? await resolveReusableAssetPreviewUrl({
    userId: params.userId,
    kind: params.kind,
    normalizedUrl,
    previewUrl: params.previewUrl,
    sourceJobId: params.sourceJobId ?? null,
    sourceOutputId: params.sourceOutputId ?? null,
  });

  const existing = await query<DbMediaAssetRow>(
    `SELECT id, public_id, user_id, kind, url, thumb_url, preview_url, mime_type, width, height, size_bytes, source,
            source_job_id, source_output_id, status, metadata, created_at
       FROM media_assets
      WHERE id = $1 AND user_id = $2 AND deleted_at IS NULL
      LIMIT 1`,
    [identity, params.userId]
  );
  const sameOriginal = existing[0] && (existing[0].url === normalizedUrl
    || normalizeMetadata(existing[0].metadata).originUrl === normalizedUrl);
  if (existing[0] && sameOriginal && source === 'saved_job_output' && params.sourceOutputId === existing[0].source_output_id) {
    existing[0] = await adoptFinalOutputPoster(existing[0], normalizedUrl, resolvedThumbUrl);
  }
  const existingMeasuredFacts = existing[0]
    ? readGeneratedVideoFacts(normalizeMetadata(existing[0].metadata).mediaFacts, existing[0].url) : null;
  const shouldRefreshMeasuredCopy = Boolean(sameOriginal && ownedGeneratedVideo?.mediaFacts && !existingMeasuredFacts);
  if (existing[0] && (!ownedGeneratedVideo || (sameOriginal && !shouldRefreshMeasuredCopy))) {
    if (!existing[0].thumb_url && !resolvedThumbUrl && params.kind === 'video' && params.allowRemoteThumbnailFallback !== false) {
      resolvedThumbUrl = await createRemoteVideoAssetThumbnail({
        userId: params.userId,
        url: existing[0].url,
        fileName: params.label ?? existing[0].id,
      });
    }
    const existingFacts = readGeneratedVideoFacts(normalizeMetadata(existing[0].metadata).mediaFacts, existing[0].url);
    const existingDurationSec = existingFacts?.durationSec ?? normalizeMetadata(existing[0].metadata).durationSec;
    const shouldBackfillDuration = Boolean(durationSec && !existingDurationSec);
    const shouldBackfillDimensions = Boolean(mediaWidth && mediaHeight && (!existing[0].width || !existing[0].height));
    const mediaFacts = readMediaFacts(suppliedMetadata.mediaFacts);
    const existingMetadata = normalizeMetadata(existing[0].metadata);
    const existingVersionedFacts = existingMetadata.mediaFacts && typeof existingMetadata.mediaFacts === 'object'
      && 'version' in existingMetadata.mediaFacts;
    const shouldBackfillFacts = Boolean(mediaFacts && !existingVersionedFacts && !readMediaFacts(existingMetadata.mediaFacts)?.durationSec
      && (existing[0].url === normalizedUrl || existingMetadata.originUrl === normalizedUrl)
      && (!params.sourceOutputId || existing[0].source_output_id === params.sourceOutputId));
    if (
      (!existing[0].thumb_url && resolvedThumbUrl) ||
      (!existing[0].preview_url && resolvedPreviewUrl) ||
      shouldBackfillDuration ||
      shouldBackfillDimensions || shouldBackfillFacts
    ) {
      const rows = await query<DbMediaAssetRow>(
        `UPDATE media_assets
            SET thumb_url = COALESCE(thumb_url, $3),
                preview_url = COALESCE(preview_url, $4),
                width = COALESCE(width, $6),
                height = COALESCE(height, $7),
                metadata = COALESCE(metadata, '{}'::jsonb)
                  || jsonb_strip_nulls(jsonb_build_object('thumbUrl', $3::text, 'previewUrl', $4::text, 'durationSec', CASE WHEN metadata->'mediaFacts'->>'version' = '1'
                    THEN NULL ELSE $5::double precision END, 'mediaFacts', $8::jsonb)),
                updated_at = NOW()
          WHERE id = $1
            AND user_id = $2
            AND deleted_at IS NULL
            AND ($8::jsonb IS NULL OR url = $9 OR metadata->>'originUrl' = $9)
          RETURNING id, public_id, user_id, kind, url, thumb_url, preview_url, mime_type, width, height, size_bytes, source,
                    source_job_id, source_output_id, status, metadata, created_at`,
        [identity, params.userId, existing[0].thumb_url ?? resolvedThumbUrl, resolvedPreviewUrl, durationSec, mediaWidth, mediaHeight,
          shouldBackfillFacts ? JSON.stringify(mediaFacts) : null, normalizedUrl]
      );
      return mapAssetRow(rows[0] ?? existing[0]);
    }
    return mapAssetRow(existing[0]);
  }

  const copied = shouldCopy
    ? await (dependencies.copyRemoteMediaFn ?? copyRemoteMedia)({
        userId: params.userId,
        url: normalizedUrl,
        kind: params.kind,
        mimeType: params.mimeType,
        fileName: params.label,
        ownedGeneratedVideo, createThumbnail: !resolvedThumbUrl,
      }).catch((error) => {
        // An optional metadata refresh must not invalidate an already saved original.
        if (shouldRefreshMeasuredCopy && existing[0]) return null;
        throw error;
      })
    : {
        url: normalizedUrl,
        thumbUrl: null,
        mimeType: params.mimeType ?? inferMimeFromUrl(normalizedUrl, params.kind),
        width: mediaWidth,
        height: mediaHeight,
        sizeBytes: params.sizeBytes ?? null,
        mediaFacts: ownedGeneratedVideo?.mediaFacts,
      };
  if (!copied) return mapAssetRow(existing[0]);
  resolvedThumbUrl ??= copied.thumbUrl;
  if (!resolvedThumbUrl && !shouldCopy && params.kind === 'image' && (source === 'angle' || source === 'import')) {
    resolvedThumbUrl = await prepareOwnedImageThumbnail(params.userId, copied.url);
  }
  if (!resolvedThumbUrl && params.kind === 'video' && params.allowRemoteThumbnailFallback !== false) {
    resolvedThumbUrl = await createRemoteVideoAssetThumbnail({
      userId: params.userId,
      url: copied.url,
      fileName: params.label,
    });
  }

  const insert = buildMediaAssetInsert({
    userId: params.userId,
    kind: params.kind,
    url: copied.url,
    thumbUrl: resolvedThumbUrl,
    previewUrl: imageDisplay && copied.url !== normalizedUrl && (!('sourceSha256' in copied) || copied.sourceSha256 !== imageDisplay.sourceSha256) ? null : resolvedPreviewUrl,
    mimeType: copied.mimeType,
    width: copied.width ?? mediaWidth,
    height: copied.height ?? mediaHeight,
    sizeBytes: copied.sizeBytes ?? params.sizeBytes ?? null,
    durationSec: copied.mediaFacts?.durationSec ?? durationSec,
    source,
    sourceJobId: params.sourceJobId ?? null,
    sourceOutputId: params.sourceOutputId ?? null,
    metadata: {
      originUrl: normalizedUrl,
      label: params.label ?? null,
      jobId: params.sourceJobId ?? null,
      sourceOutputId: params.sourceOutputId ?? null,
      thumbUrl: resolvedThumbUrl,
      previewUrl: resolvedPreviewUrl,
      durationSec,
      ...suppliedMetadata,
      ...(imageDisplay ? { imageDisplay: copied.url === normalizedUrl ? imageDisplay
        : ('sourceSha256' in copied && copied.sourceSha256 === imageDisplay.sourceSha256 ? { ...imageDisplay, sourceUrl: copied.url } : undefined) } : {}),
      ...(copied.mediaFacts ? { mediaFacts: copied.mediaFacts } : {}),
    },
  });
  insert.id = identity;

  const rows = await persistLibraryAssetWithOrganization({ userId: params.userId, id: identity, urls: [normalizedUrl, insert.url], sourceJobId: insert.sourceJobId, sourceOutputId: insert.sourceOutputId }, executor => executor.query<DbMediaAssetRow>(
    `INSERT INTO media_assets (
       id, user_id, kind, url, thumb_url, preview_url, mime_type, width, height, size_bytes, source,
       source_job_id, source_output_id, status, metadata
     )
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb)
     ON CONFLICT (id)
     DO UPDATE SET
       deleted_at = NULL,
       url = EXCLUDED.url,
       thumb_url = COALESCE(EXCLUDED.thumb_url, media_assets.thumb_url),
       preview_url = COALESCE(EXCLUDED.preview_url, media_assets.preview_url),
       mime_type = EXCLUDED.mime_type,
       width = EXCLUDED.width,
       height = EXCLUDED.height,
       size_bytes = EXCLUDED.size_bytes,
       source = EXCLUDED.source,
       source_job_id = EXCLUDED.source_job_id,
       source_output_id = EXCLUDED.source_output_id,
       status = EXCLUDED.status,
       metadata = (CASE WHEN media_assets.url IS NOT DISTINCT FROM EXCLUDED.url
                        THEN COALESCE(media_assets.metadata, '{}'::jsonb)
                        ELSE COALESCE(media_assets.metadata, '{}'::jsonb) - 'mediaFacts' END) || EXCLUDED.metadata,
       updated_at = NOW()
     RETURNING id, public_id, user_id, kind, url, thumb_url, preview_url, mime_type, width, height, size_bytes, source,
               source_job_id, source_output_id, status, metadata, created_at`,
    [
      insert.id,
      insert.userId,
      insert.kind,
      insert.url,
      insert.thumbUrl,
      insert.previewUrl,
      insert.mimeType,
      insert.width,
      insert.height,
      insert.sizeBytes,
      insert.source,
      insert.sourceJobId,
      insert.sourceOutputId,
      insert.status,
      JSON.stringify(insert.metadata),
    ]
  ));

  await recordUserAsset({
    assetId: rows[0]?.id ?? randomUUID(),
    userId: params.userId,
    url: rows[0]?.url ?? insert.url,
    mime: rows[0]?.mime_type ?? insert.mimeType ?? inferMimeFromUrl(insert.url, insert.kind),
    width: rows[0]?.width ?? insert.width,
    height: rows[0]?.height ?? insert.height,
    size: rows[0]?.size_bytes == null ? insert.sizeBytes : Number(rows[0].size_bytes),
    source: insert.source === 'saved_job_output' ? 'generated' : insert.source,
    metadata: insert.metadata,
  }).catch((error) => {
    console.warn('[media-library] failed to mirror media asset into user_assets', error);
  });

  return mapAssetRow(rows[0]);
}

export async function saveJobOutputToLibrary(params: {
  userId: string;
  jobId: string;
  outputId: string;
}): Promise<MediaAssetRecord> {
  await ensureMediaLibrarySchema();
  const rows = await query<DbJobOutputRow>(
    `SELECT id, job_id, user_id, kind, url, storage_url, thumb_url, preview_url, mime_type, width, height,
            duration_sec, position, status, metadata, created_at
       FROM job_outputs
      WHERE id = $1 AND job_id = $2 AND user_id = $3
      LIMIT 1`,
    [params.outputId, params.jobId, params.userId]
  );
  if (!rows[0]) throw new Error('OUTPUT_NOT_FOUND');
  const output = mapOutputRow(rows[0]);
  // External adoption already owns an uploaded durable asset. Reuse its public identity;
  // never copy it again or relabel it as an application-generated asset.
  if (output.metadata.origin === 'external_fal_import') {
    const assets = await query<DbMediaAssetRow>(`SELECT * FROM media_assets
      WHERE source_output_id=$1 AND source_job_id=$2 AND user_id=$3 AND url=$4 AND status='ready' AND deleted_at IS NULL`,
      [output.id, output.jobId, params.userId, output.url]);
    if (assets.length !== 1) throw new Error('IMPORTED_OUTPUT_ASSET_UNAVAILABLE');
    return mapAssetRow(assets[0]);
  }
  const outputFacts = output.metadata.mediaFacts;
  // Versioned generated facts must keep their original-byte provenance through the copy path.
  const mediaFacts = outputFacts && typeof outputFacts === 'object' && 'version' in outputFacts
    ? undefined : readMediaFacts(outputFacts);
  return ensureReusableAsset({
    userId: params.userId,
    url: output.url,
    kind: output.kind,
    source: 'saved_job_output',
    sourceJobId: output.jobId,
    sourceOutputId: output.id,
    mimeType: output.mimeType,
    width: output.width,
    height: output.height,
    durationSec: output.durationSec,
    thumbUrl: output.thumbUrl,
    previewUrl: output.previewUrl,
    metadata: {
      ...(mediaFacts ? { mediaFacts } : {}),
      ...(typeof output.metadata.playbackVideoUrl === 'string' ? { playbackVideoUrl: output.metadata.playbackVideoUrl } : {}),
      ...(output.metadata.imageDisplay ? { imageDisplay: output.metadata.imageDisplay } : {}),
      ...(output.metadata.lastFrame ? { lastFrame: output.metadata.lastFrame } : {}),
      ...(output.metadata.role === 'last_frame' ? { role: 'last_frame', sourceVideoUrl: output.metadata.sourceVideoUrl,
        sourceVideoOutputId: output.metadata.sourceVideoOutputId, sha256: output.metadata.sha256, sizeBytes: output.metadata.sizeBytes } : {}),
    },
  });
}
export async function readOwnedLibraryAssetsByIds(params: {
  userId: string;
  assetIds: readonly string[];
}): Promise<MediaAssetRecord[]> {
  const assetIds = Array.from(new Set(params.assetIds.map((assetId) => assetId.trim()).filter(Boolean))).slice(0, 200);
  if (!assetIds.length) return [];
  await ensureMediaLibrarySchema();
  const rows = await query<DbMediaAssetRow>(
    `SELECT id, user_id, kind, url, thumb_url, preview_url, mime_type, width, height, size_bytes, source,
            source_job_id, source_output_id, status, metadata, created_at
       FROM media_assets
      WHERE user_id = $1
        AND id = ANY($2::text[])
        AND deleted_at IS NULL
        AND status <> 'deleted'`,
    [params.userId, assetIds]
  );
  return rows.map(mapAssetRow);
}
