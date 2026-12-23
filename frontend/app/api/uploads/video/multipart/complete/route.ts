import { referenceRightsResponse } from '@/server/reference-rights';
import { createUploadedMediaReadAccess } from '@/server/media-library/upload-read-access';
import { NextRequest, NextResponse } from 'next/server';
import { isRecastAudioFile } from '@/lib/character-studio-recast';
import { canonicalMediaAssetFields } from '@/lib/media-identity';
import { getRouteAuthContext } from '@/lib/supabase-ssr';
import { ensureReusableAsset } from '@/server/media-library';
import { readVideoUploadMetadata } from '../../_lib/video-upload-metadata';
import { prepareVideoUploadPoster } from '../../_lib/video-upload-poster';
import {
  deleteStorageObjectKey,
  getStorageObjectBuffer,
  recordUserAsset,
  uploadFileBufferToKey,
} from '@/server/storage';
import {
  getMaxVideoUploadMB,
  isSupportedVideoMime,
  videoUploadLimitBytes,
} from '../../_lib/video-upload-limits';
import {
  isValidFinalUploadKey,
  isValidPartUploadKey,
  isValidUploadId,
  readSize,
  readString,
  readUploadedVideoParts,
  readUploadFileName,
  readUploadMime,
  type UploadedVideoPart,
  uploadJsonError,
} from '../_lib';

export const runtime = 'nodejs';
export const maxDuration = 60;

type CompleteMultipartVideoUploadPayload = {
  uploadId?: unknown;
  key?: unknown;
  kind?: unknown;
  fileName?: unknown;
  mime?: unknown;
  size?: unknown;
  parts?: unknown;
};

async function cleanupParts(parts: UploadedVideoPart[]) {
  const results = await Promise.allSettled(parts.map((part) => deleteStorageObjectKey(part.key)));
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      console.warn('[upload] failed to delete temporary video chunk', {
        key: parts[index]?.key,
        error: result.reason,
      });
    }
  });
}

export async function POST(req: NextRequest) {
  const { userId } = await getRouteAuthContext(req);
  if (!userId) {
    return uploadJsonError('UNAUTHORIZED', 401);
  }

  const required = await referenceRightsResponse(req, userId);
  if (required) return required;
  const payload = (await req.json().catch(() => null)) as CompleteMultipartVideoUploadPayload | null;
  const uploadId = readString(payload?.uploadId);
  const key = readString(payload?.key);
  const fileName = readUploadFileName(payload?.fileName);
  const mime = readUploadMime(payload?.mime);
  const requestedSize = readSize(payload?.size);
  const parts = readUploadedVideoParts(payload?.parts);

  if (!isValidUploadId(uploadId) || !isValidFinalUploadKey({ key, userId })) {
    return uploadJsonError('INVALID_UPLOAD_KEY', 400);
  }

  const audio = payload?.kind === 'audio';
  if (audio ? !isRecastAudioFile({ name: fileName, type: mime, size: requestedSize }) : !isSupportedVideoMime(mime)) {
    return uploadJsonError('UNSUPPORTED_TYPE', 415);
  }

  if (requestedSize <= 0) {
    return uploadJsonError('EMPTY_FILE', 400);
  }

  if (!parts || parts.length > 10_000) {
    return uploadJsonError('INVALID_PARTS', 400);
  }

  if (parts.some((part) => !isValidPartUploadKey({ key: part.key, uploadId, userId }))) {
    return uploadJsonError('INVALID_PARTS', 400);
  }

  const maxVideoMB = getMaxVideoUploadMB();
  const maxBytes = audio ? 15 * 1024 * 1024 : videoUploadLimitBytes(maxVideoMB);
  if (requestedSize > maxBytes) {
    return uploadJsonError('FILE_TOO_LARGE', 413, { maxMB: maxVideoMB });
  }

  const buffers: Buffer[] = [];
  let totalSize = 0;

  try {
    for (const part of parts) {
      const buffer = await getStorageObjectBuffer(part.key);
      if (buffer.length !== part.size) {
        return uploadJsonError('INVALID_PARTS', 400);
      }
      totalSize += buffer.length;
      if (totalSize > maxBytes) {
        return uploadJsonError('FILE_TOO_LARGE', 413, { maxMB: maxVideoMB });
      }
      buffers.push(buffer);
    }
  } catch (error) {
    console.warn('[upload] chunked video upload part is missing', {
      uploadId,
      key,
      userId,
      error,
    });
    return uploadJsonError('UPLOAD_NOT_FOUND', 404);
  }

  if (totalSize <= 0) {
    return uploadJsonError('EMPTY_FILE', 400);
  }

  if (totalSize !== requestedSize) {
    return uploadJsonError('SIZE_MISMATCH', 400);
  }

  try {
    const bytes = Buffer.concat(buffers, totalSize);
    if (audio) {
      const { storeAudioUpload } = await import('@/server/uploads/store-media-upload');
      const stored = await storeAudioUpload({userId, fileName, declaredMime: mime, bytes, referenceEligibility:'workspace'});
      await cleanupParts(parts);
      return NextResponse.json({ok:true,asset:{...await createUploadedMediaReadAccess(userId,{assetId:stored.assetId,legacyAssetId:stored.legacyAssetId,url:stored.storageUrl,kind:'audio'}),id:stored.legacyAssetId, ...canonicalMediaAssetFields(stored.assetId,'audio'),
        mediaFacts:stored.mediaFacts,url:stored.storageUrl,size:stored.sizeBytes,mime:stored.mimeType,name:fileName}}, {headers:{'Cache-Control':'private, no-store'}});
    }
    const measured = await readVideoUploadMetadata(bytes, fileName, mime);
    if (!measured) return uploadJsonError('METADATA_UNVERIFIED', 422);
    const uploadResult = await uploadFileBufferToKey({
      key,
      data: bytes,
      mime,
    });

    const thumbUrl = await prepareVideoUploadPoster(bytes, userId);
    const assetId = await recordUserAsset({
      userId,
      url: uploadResult.url,
      mime,
      width: measured.width,
      height: measured.height,
      size: totalSize,
      source: 'upload',
      metadata: { originalName: fileName, kind: 'video', chunkedUpload: true, ...(thumbUrl ? { thumbUrl } : {}),
        durationSec: measured.durationSec, mediaFacts: measured.mediaFacts },
    });

    const canonicalAsset = await ensureReusableAsset({
      thumbUrl,
      allowRemoteThumbnailFallback: false,
      userId,
      url: uploadResult.url,
      kind: 'video',
      source: 'upload',
      mimeType: mime,
      sizeBytes: totalSize,
      width: measured.width,
      height: measured.height,
      durationSec: measured.durationSec,
      metadata: { originalName: fileName, mediaFacts: measured.mediaFacts },
    }).catch((error) => {
      console.warn('[upload] failed to mirror chunked video into media_assets', error);
    });

    await cleanupParts(parts);

    return NextResponse.json({
      ok: true,
      asset: {
        ...await createUploadedMediaReadAccess(userId, { assetId: canonicalAsset?.publicId, legacyAssetId: assetId, url: uploadResult.url, kind: 'video' }),
        id: assetId,
        legacyAssetId: assetId,
        ...canonicalMediaAssetFields(canonicalAsset?.publicId, 'video'),
        url: uploadResult.url,
        ...measured,
        size: totalSize,
        mime,
        name: fileName,
        thumbUrl: canonicalAsset ? canonicalAsset.thumbUrl ?? null : thumbUrl,
      },
    }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('[upload] failed to complete chunked video upload', {
      uploadId,
      key,
      fileName,
      mime,
      size: totalSize,
      userId,
      error,
    });
    return uploadJsonError('STORE_FAILED', 500);
  }
}
