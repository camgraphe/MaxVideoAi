import { createHash } from 'node:crypto';
import { query } from '@/lib/db';
import type { LibraryMediaReference } from '@/lib/media-library-organization';
import type { MediaReadAccess } from '@/lib/media-read-access';
import { extractStorageKeyFromUrl, legacyLibraryMediaKeyForUrl, ownedMediaStorageKeyForUrl, type LibraryMediaRole } from '../storage-read';
import { normalizeMediaAssetSource, type MediaAssetRecord } from '../media-library-records';
import { assetProjection, legacyProjection, outputProjection, legacyKindSql, libraryLegacyAssetSourceSql, librarySavedAssetSourceSql } from './organization-source-sql';
import { unavailableOrganizationSourceUrls, type OrganizationSource } from './organization-sources';
import { LibraryOrganizationError, validateLibraryReference, requireLibraryOwner } from './organization-validation';

export function libraryReadRevision(asset: Pick<MediaAssetRecord, 'url' | 'thumbUrl' | 'previewUrl' | 'metadata'>): string {
  return 'ra_' + createHash('sha256').update(JSON.stringify([asset.url, asset.thumbUrl ?? null, asset.previewUrl ?? null, asset.metadata.playbackVideoUrl ?? null])).digest('hex');
}

export type LibraryReadAsset = Pick<MediaAssetRecord, 'id' | 'publicId' | 'kind' | 'source' | 'url' | 'thumbUrl' | 'previewUrl' | 'metadata'>;

export function historicalOriginalRole(asset: LibraryReadAsset): LibraryMediaRole | undefined {
  if (asset.kind === 'image') return 'image-original';
  return asset.source === 'saved_job_output' && asset.kind === 'video' ? 'video-original' : undefined;
}

function canGrantLibraryRead(userId: string, asset: LibraryReadAsset, reference?: LibraryMediaReference): boolean {
  if (asset.source === 'upload') {
    return Boolean(extractStorageKeyFromUrl(asset.url) || ownedMediaStorageKeyForUrl({ userId, url: asset.url }));
  }
  const role = historicalOriginalRole(asset);
  if (role && (asset.source === 'saved_job_output' || asset.source === 'character')
    && legacyLibraryMediaKeyForUrl({ userId, url: asset.url, role })) return true;
  const ownedImport = (asset.source === 'angle' && asset.kind === 'image')
    || (asset.source === 'import' && (asset.kind === 'image' || asset.kind === 'video'));
  if (asset.source !== 'saved_job_output' && !ownedImport) return false;
  if (ownedMediaStorageKeyForUrl({ userId, url: asset.url })) return true;

  // Older ready outputs can have a provider original and private local variants.
  // Keep the original unchanged. Only sign independently verified owned variants.
  if (reference?.type !== 'job-output' || reference.kind !== 'video' || asset.kind !== 'video'
    || asset.source !== 'saved_job_output' || !asset.thumbUrl || !ownedMediaStorageKeyForUrl({ userId, url: asset.thumbUrl })) return false;
  try {
    const url = new URL(asset.url);
    return url.protocol === 'https:' && !url.username && !url.password && !url.port && !url.hash
      && (url.hostname === 'fal.media' || url.hostname.endsWith('.fal.media'));
  } catch {
    return false;
  }
}

/** Same canonical descriptor for browse, renewal and successful upload serialization. */
export function libraryMediaReadDescriptor(userId: string, asset: LibraryReadAsset, reference?: LibraryMediaReference): MediaReadAccess {
  if (!canGrantLibraryRead(userId, asset, reference)) return {};
  const sourceRef = reference ?? { type: asset.publicId ? 'asset' : 'legacy', assetId: asset.publicId ?? asset.id, kind: asset.kind };
  const readAccessRef: LibraryMediaReference = sourceRef.type === 'job-output'
    ? { type: sourceRef.type, jobId: sourceRef.jobId, outputId: sourceRef.outputId, kind: sourceRef.kind }
    : { type: sourceRef.type, assetId: sourceRef.assetId, kind: sourceRef.kind };
  return { readAccessOwnerId: userId, readAccessRef, readAccessRevision: libraryReadRevision(asset) };
}

/** Exact source authorization, deliberately independent of organization proof/visibility.
 * Same source projections and storage fences as mutation discovery, without grouping,
 * alias materialization, schema writes or client-supplied URLs. */
export async function loadLibraryMediaReadAsset(userId: string, reference: unknown) {
  requireLibraryOwner(userId);
  if (!validateLibraryReference(reference) || reference.sourceRevision !== undefined) {
    throw new LibraryOrganizationError('INVALID_READ_REFERENCE');
  }
  const ref: LibraryMediaReference = reference;
  type Row = OrganizationSource & { thumbUrl: string | null; previewUrl: string | null; metadata: Record<string, unknown>; source: string };
  const rows = ref.type === 'asset'
    ? await query<Row>(`SELECT ${assetProjection},m.thumb_url AS "thumbUrl",m.preview_url AS "previewUrl",m.metadata,${librarySavedAssetSourceSql} AS source
        FROM media_assets m WHERE m.user_id=$1 AND m.public_id=$2 AND m.kind=$3`, [userId, ref.assetId, ref.kind])
    : ref.type === 'legacy'
      ? await query<Row>(`SELECT ${legacyProjection},u.metadata->>'thumbUrl' AS "thumbUrl",u.metadata->>'previewUrl' AS "previewUrl",u.metadata,
          CASE WHEN (${libraryLegacyAssetSourceSql})='saved_job_output' THEN 'saved_job_output' ELSE 'upload' END AS source
          FROM user_assets u WHERE u.user_id=$1 AND u.asset_id=$2 AND ${legacyKindSql()}=$3`, [userId, ref.assetId, ref.kind])
      : await query<Row>(`SELECT ${outputProjection},o.thumb_url AS "thumbUrl",o.preview_url AS "previewUrl",o.metadata,'saved_job_output'::text AS source
          FROM job_outputs o JOIN app_jobs j ON j.job_id=o.job_id AND j.user_id=$1 AND NOT j.hidden
          WHERE o.user_id=$1 AND o.id=$2 AND o.job_id=$3 AND o.kind=$4`, [userId, ref.outputId, ref.jobId, ref.kind]);
  const row = rows[0];
  if (!row?.available || (await unavailableOrganizationSourceUrls([row], { query }, false)).has(row.url)) {
    throw new LibraryOrganizationError('SOURCE_UNAVAILABLE', 404);
  }
  const asset = { ...row, userId, source: normalizeMediaAssetSource(row.source), metadata: row.metadata ?? {} };
  return { asset, reference: ref };
}
