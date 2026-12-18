import { isSeedance25EngineId, isSeedance26EngineId, seedance26RequiresOwnedMedia } from '@/lib/seedance-model-variants';
import { inspectOwnedFluxLtxSource } from '@/server/video-excerpts/flux-ltx-source';
import { AgentApiError } from '@/server/agent-api/errors';
import { inspectOwnedH3Source } from '@/server/video-excerpts/h3-relight';
import { isLumaSourceVideoMode } from '@/lib/luma-source-video';
import { videoDuration } from '@/lib/generated-video-media-facts';
import { isSeedance2TokenPricing } from '@/lib/seedance-2-pricing';
import type { MinimaxH3MaxPricingReference } from '@/lib/minimax-h3-max-pricing';
import { query } from '@/lib/db';
import {
  hasFieldSpecificMediaConstraint,
  resolveEngineMediaFieldConstraint,
  resolveMediaFieldMinDuration,
  validateMediaFileAgainstConstraint,
  validateImageAspectRatio,
} from '@/lib/media-field-constraints';
import type { ReferenceBudgetMediaItem } from '@/lib/reference-budget';
import { getFalEngineById } from '@/config/falEngines';
import { getPrivateRuntimeEngineById } from '@/server/video-generation/private-engine-registry';
import type { EngineInputSchema, Mode } from '@/types/engines';
import type { NormalizedAttachment } from './generation-attachment-types';
import { MINIMAX_H3_ENGINE } from '@/src/config/fal-engines/minimax-h3';
import { isMinimaxH3EngineId } from '@/lib/minimax-h3';
import { detectMediaDuration, detectVideoDimensions, detectVideoMetadata } from '@/server/media/detect-has-audio';
import { isManagedStorageUrl } from '@/server/provider-output-policy';
import type { ResolvedReference } from '@/server/agent-api/reference-types';
import { isWan3EngineId } from '@/lib/wan3-pricing';
import { getWanReferenceValidationMessage } from '@/lib/wan-image-failure-messages';
import { isHappyWanEngineId, isHappyWanSourceDuration } from '@/lib/happywan';
import { inspectOwnedHappyWanAudio, inspectOwnedHappyWanObject, inspectOwnedHappyWanVideo, isHappyWanVideoFrameRate } from '@/server/video-generation/happywan-owned-media';

type QueryFn = <T = unknown>(sql: string, params?: readonly unknown[]) => Promise<T[]>;

export type StoredMediaMetadataRow = {
  asset_id: string;
  public_asset_id?: string | null;
  url: string;
  origin_url: string | null;
  original_name: string | null;
  mime_type: string | null;
  size_bytes: string | number | null;
  duration_sec?: string | number | null;
  media_metadata?: Record<string, unknown>;
  width?: string | number | null;
  height?: string | number | null;
};

type MediaConstraintError =
  | 'RATE_LIMITED'
  | 'MEDIA_METADATA_UNVERIFIED'
  | 'MEDIA_FILE_TOO_LARGE'
  | 'MEDIA_FORMAT_UNSUPPORTED'
  | 'MEDIA_DIMENSIONS_UNVERIFIED'
  | 'MEDIA_DIMENSIONS_TOO_SMALL'
  | 'MEDIA_ASPECT_RATIO_UNSUPPORTED'
  | 'MEDIA_DURATION_UNVERIFIED'
  | 'MEDIA_DURATION_UNSUPPORTED'
  | 'MEDIA_COMBINED_DURATION_EXCEEDED';

export type GenerationMediaConstraintValidationResult =
  | { ok: true; trustedDurationSecByField?: Record<string, number[]>; trustedMediaReferences?: MinimaxH3MaxPricingReference[] }
  | {
      ok: false;
      status: 422 | 429;
      body: {
        ok: false;
        error: MediaConstraintError;
        retryable?: boolean;
        message: string;
        field: string;
        maxMB?: number;
        acceptedFormats?: string[];
        minDurationSec?: number;
        maxDurationSec?: number;
        durationSec?: number;
        actualWidth?: number;
        actualHeight?: number;
        minimumPixelCount?: number;
        minimumSidePx?: number;
      };
      metric: {
        errorCode: MediaConstraintError;
        meta: Record<string, unknown>;
      };
    };

function normalizeUrl(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length ? value.trim() : null;
}

function normalizeSizeBytes(value: string | number | null): number | null {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0
    ? parsed
    : null;
}

function normalizeDurationSec(value: string | number | null | undefined): number | null {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0
    ? parsed
    : null;
}

function normalizeDimension(value: string | number | null | undefined): number | null {
  const parsed = typeof value === 'string' ? Number(value) : value;
  return typeof parsed === 'number' && Number.isFinite(parsed) && parsed > 0
    ? Math.round(parsed)
    : null;
}

function inferredAudioMime(name: string): string {
  const clean = name.split(/[?#]/, 1)[0]?.toLowerCase() ?? '';
  if (clean.endsWith('.wav')) return 'audio/wav';
  if (clean.endsWith('.mp3')) return 'audio/mpeg';
  return '';
}

function failure(params: {
  error: MediaConstraintError;
  fieldId: string;
  message: string;
  maxMB?: number;
  acceptedFormats?: string[];
  minDurationSec?: number;
  maxDurationSec?: number;
  durationSec?: number;
  actualWidth?: number;
  actualHeight?: number;
  minimumPixelCount?: number;
  minimumSidePx?: number;
}): GenerationMediaConstraintValidationResult {
  return {
    ok: false,
    status: 422,
    body: {
      ok: false,
      error: params.error,
      message: params.message,
      field: params.fieldId,
      ...(typeof params.maxMB === 'number' ? { maxMB: params.maxMB } : {}),
      ...(params.acceptedFormats?.length ? { acceptedFormats: params.acceptedFormats } : {}),
      ...(typeof params.minDurationSec === 'number' ? { minDurationSec: params.minDurationSec } : {}),
      ...(typeof params.maxDurationSec === 'number' ? { maxDurationSec: params.maxDurationSec } : {}),
      ...(typeof params.durationSec === 'number' ? { durationSec: params.durationSec } : {}),
      ...(typeof params.actualWidth === 'number' ? { actualWidth: params.actualWidth } : {}),
      ...(typeof params.actualHeight === 'number' ? { actualHeight: params.actualHeight } : {}),
      ...(typeof params.minimumPixelCount === 'number' ? { minimumPixelCount: params.minimumPixelCount } : {}),
      ...(typeof params.minimumSidePx === 'number' ? { minimumSidePx: params.minimumSidePx } : {}),
    },
    metric: {
      errorCode: params.error,
      meta: {
        field: params.fieldId,
        ...(typeof params.maxMB === 'number' ? { maxMB: params.maxMB } : {}),
        ...(params.acceptedFormats?.length ? { acceptedFormats: params.acceptedFormats } : {}),
        ...(typeof params.minDurationSec === 'number' ? { minDurationSec: params.minDurationSec } : {}),
        ...(typeof params.maxDurationSec === 'number' ? { maxDurationSec: params.maxDurationSec } : {}),
        ...(typeof params.durationSec === 'number' ? { durationSec: params.durationSec } : {}),
        ...(typeof params.actualWidth === 'number' ? { actualWidth: params.actualWidth } : {}),
        ...(typeof params.actualHeight === 'number' ? { actualHeight: params.actualHeight } : {}),
        ...(typeof params.minimumPixelCount === 'number' ? { minimumPixelCount: params.minimumPixelCount } : {}),
        ...(typeof params.minimumSidePx === 'number' ? { minimumSidePx: params.minimumSidePx } : {}),
      },
    },
  };
}

export async function validateGenerationMediaConstraints(params: {
  engineId: string;
  mode: Mode;
  userId: string;
  inputSchema?: EngineInputSchema | null;
  attachments: readonly NormalizedAttachment[];
  referenceMediaItems: readonly ReferenceBudgetMediaItem[];
  trustedResolvedReferences?: readonly ResolvedReference[];
  deps?: {
    inspectFluxLtxSourceFn?: typeof inspectOwnedFluxLtxSource;
    inspectH3SourceFn?: typeof inspectOwnedH3Source;
    queryFn?: QueryFn;
    detectVideoDimensionsFn?: typeof detectVideoDimensions;
    detectMediaDurationFn?: typeof detectMediaDuration;
    detectVideoMetadataFn?: typeof detectVideoMetadata;
    inspectHappyWanVideoFn?: typeof inspectOwnedHappyWanVideo;
    inspectHappyWanAudioFn?: typeof inspectOwnedHappyWanAudio;
    inspectHappyWanObjectFn?: typeof inspectOwnedHappyWanObject;
  };
}): Promise<GenerationMediaConstraintValidationResult> {
  const engine =
    getFalEngineById(params.engineId)?.engine ??
    getPrivateRuntimeEngineById(params.engineId) ??
    (isMinimaxH3EngineId(params.engineId) ? MINIMAX_H3_ENGINE : undefined);
  if (!engine) return { ok: true };
  const isHappyWan = isHappyWanEngineId(params.engineId);
  if (isLumaSourceVideoMode(params.engineId, params.mode)) {
    const sources = params.attachments.filter((attachment) =>
      attachment.kind === 'video' || attachment.slotId?.trim() === 'video_url');
    if (sources.length !== 1 || sources[0].kind !== 'video'
      || sources[0].slotId?.trim() !== 'video_url' || !normalizeUrl(sources[0].url)) {
      return failure({ error: 'MEDIA_METADATA_UNVERIFIED', fieldId: 'video_url',
        message: 'Select exactly one owned source video in the source video field and remove other video inputs.' });
    }
  }
  const fluxLtxOperation = params.engineId==='flux-3' && params.mode==='v2v' ? 'flux-fast-edit' as const : params.engineId==='ltx-2-3' && params.mode==='reframe' ? 'ltx23-reframe' as const : undefined;
  const h3Operation = params.engineId === 'minimax-h3-max' && params.mode === 'v2v'
    ? (params.inputSchema?.required?.some(field=>field.id==='reference_image_url') ? 'h3-relight' : 'h3-recast') : undefined;
  const combinedModes = params.inputSchema?.constraints?.combinedDurationModes;
  const applyCombinedLimits = !Array.isArray(combinedModes) || combinedModes.includes(params.mode);
  const requiresExactOwnedMedia = isHappyWan || (isSeedance25EngineId(params.engineId) && params.mode === 'v2v')
    || seedance26RequiresOwnedMedia(params.engineId, params.mode);
  const requiresOwnedMedia = requiresExactOwnedMedia || params.inputSchema?.constraints?.ownedAssetModes?.includes(params.mode) === true;

  const constrainedFields = [
    ...(params.inputSchema?.required ?? []),
    ...(params.inputSchema?.optional ?? []),
  ].filter(
    (field) =>
      (field.type === 'image' || field.type === 'video' || field.type === 'audio') &&
      (!field.modes?.length || field.modes.includes(params.mode)) &&
      (hasFieldSpecificMediaConstraint(field) ||
        (() => {
          const constraint = resolveEngineMediaFieldConstraint({ engine, field });
          return typeof constraint.maxSizeMB === 'number'
            || constraint.acceptedMimeTypes.length > 0
            || constraint.acceptedFileExtensions.length > 0;
        })() ||
        requiresOwnedMedia ||
        (field.type === 'image' && typeof params.inputSchema?.constraints?.minImageSidePx === 'number') ||
        (field.type === 'video' &&
          typeof params.inputSchema?.constraints?.minVideoPixelCount === 'number') ||
        typeof resolveMediaFieldMinDuration(field, params.mode) === 'number' ||
        typeof field.maxDurationSec === 'number')
  );
  if (!constrainedFields.length) return { ok: true };

  const fieldsById = new Map(constrainedFields.map((field) => [field.id, field]));
  // Extension payloads preserve repeated clips, so every occurrence consumes time.
  const keepRepeatedVideos = isSeedance25EngineId(params.engineId) && params.mode === 'extend';
  const candidates = params.referenceMediaItems
    .filter((item) => fieldsById.has(item.fieldId) && item.url.trim().length > 0)
    .filter(
      (item, index, items) =>
        isHappyWan || (keepRepeatedVideos && item.kind === 'video') ||
        items.findIndex(
          (candidate) =>
            candidate.fieldId === item.fieldId && candidate.url.trim() === item.url.trim()
        ) === index
    )
    .map((item, index) => {
      const url = item.url.trim();
      const occurrence = params.attachments[index];
      const attachment = isHappyWan ? (occurrence?.url?.trim() === url && occurrence.slotId?.trim() === item.fieldId
        && occurrence.kind === item.kind ? occurrence : undefined) : params.attachments.find(
        (candidate) => candidate.url?.trim() === url && candidate.slotId?.trim() === item.fieldId
      ) ?? params.attachments.find((candidate) => candidate.url?.trim() === url);
      return { fieldId: item.fieldId, kind: item.kind, url, assetId: attachment?.assetId?.trim() || null };
    });
  if (!candidates.length) return { ok: true };

  const assetIds = Array.from(new Set(candidates.map((candidate) => candidate.assetId).filter(Boolean))) as string[];
  const urls = Array.from(new Set(candidates.map((candidate) => candidate.url)));
  const detectVideoDimensionsFn =
    params.deps?.detectVideoDimensionsFn ?? detectVideoDimensions;
  let rows: StoredMediaMetadataRow[];
  if (params.trustedResolvedReferences !== undefined) {
    rows = candidates.flatMap((candidate) => {
      if (!candidate.assetId) return [];
      const matches = params.trustedResolvedReferences!.filter((resolved) =>
        resolved.assetId === candidate.assetId
        && resolved.storageUrl === candidate.url
        && resolved.mediaKind === candidate.kind);
      if (!matches.length || (!isHappyWan && matches.length !== 1)) return [];
      const resolved = matches[0]!;
      return [{
        asset_id: resolved.assetId,
        url: resolved.storageUrl,
        origin_url: null,
        original_name: resolved.originalName ?? null,
        mime_type: resolved.mimeType,
        size_bytes: resolved.sizeBytes ?? null,
        duration_sec: resolved.durationSec,
        width: resolved.width,
        height: resolved.height,
      } satisfies StoredMediaMetadataRow];
    });
  } else try {
    const queryFn = params.deps?.queryFn ?? query;
    rows = await queryFn<StoredMediaMetadataRow>(
      `SELECT asset_id::text AS asset_id,
              NULL::text AS public_asset_id,
              url,
              metadata->>'originUrl' AS origin_url,
              metadata->>'originalName' AS original_name,
              mime_type,
              size_bytes,
              metadata->>'durationSec' AS duration_sec,
              metadata AS media_metadata,
              width,
              height
         FROM user_assets
        WHERE user_id = $1
          AND (
            asset_id = ANY($2::text[])
            OR url = ANY($3::text[])
            OR metadata->>'originUrl' = ANY($3::text[])
          )
        UNION ALL
       SELECT id::text AS asset_id,
              public_id::text AS public_asset_id,
              url,
              metadata->>'originUrl' AS origin_url,
              metadata->>'originalName' AS original_name,
              mime_type,
              size_bytes,
              metadata->>'durationSec' AS duration_sec,
              metadata AS media_metadata,
              width,
              height
         FROM media_assets
        WHERE user_id = $1
          AND deleted_at IS NULL
          ${isHappyWan ? "AND status = 'ready'" : ''}
          AND (
            id = ANY($2::text[])
            OR public_id = ANY($2::text[])
            OR url = ANY($3::text[])
            OR metadata->>'originUrl' = ANY($3::text[])
          )`,
      [params.userId, assetIds, urls]
    );
  } catch {
    rows = [];
  }

  const trustedMediaReferences: MinimaxH3MaxPricingReference[] = [];
  const durationByKindAndUrl = new Map<string, { kind: 'video' | 'audio'; durationSec: number; fieldId: string }>();
  const happyWanObjectProbes = new Map<string, Awaited<ReturnType<typeof inspectOwnedHappyWanObject>>>();
  const happyWanVideoProbes = new Map<string, Awaited<ReturnType<typeof inspectOwnedHappyWanVideo>>>();
  const happyWanAudioProbes = new Map<string, Awaited<ReturnType<typeof inspectOwnedHappyWanAudio>>>();
  for (const candidate of candidates) {
    const requiresExactSource = Boolean(h3Operation || fluxLtxOperation) || (requiresOwnedMedia && candidate.fieldId === 'video_url') || requiresExactOwnedMedia || (isLumaSourceVideoMode(params.engineId, params.mode) && candidate.kind === 'video');
    const matchingRows = rows.filter((row) => {
      const rowUrl = normalizeUrl(row.url);
      const originUrl = normalizeUrl(row.origin_url);
      return rowUrl === candidate.url || (!requiresExactSource && originUrl === candidate.url);
    });
    const stored =
      (candidate.assetId
        ? matchingRows.find((row) => row.asset_id === candidate.assetId || row.public_asset_id === candidate.assetId)
        : undefined) ?? (requiresExactSource && candidate.assetId ? undefined : matchingRows[0]);
    let sizeBytes = stored ? normalizeSizeBytes(stored.size_bytes) : null;
    let ownedMime: string | undefined;
    if (stored && isHappyWan && (sizeBytes === null || !stored.mime_type)) {
      if (!happyWanObjectProbes.has(stored.url)) happyWanObjectProbes.set(stored.url,
        await (params.deps?.inspectHappyWanObjectFn ?? inspectOwnedHappyWanObject)(stored.url, params.userId));
      const object = happyWanObjectProbes.get(stored.url);
      sizeBytes = object?.bytes ?? sizeBytes;
      ownedMime = object?.mime;
    }
    if (!stored || sizeBytes == null || (isHappyWan && !candidate.assetId)) {
      if (candidate.kind === 'image' && isWan3EngineId(params.engineId)) {
        return failure({ error: 'MEDIA_DIMENSIONS_UNVERIFIED', fieldId: candidate.fieldId,
          message: getWanReferenceValidationMessage({ engineId: params.engineId, field: candidate.fieldId,
            error: 'MEDIA_DIMENSIONS_UNVERIFIED' })! });
      }
      if (candidate.kind === 'image' && !requiresOwnedMedia) continue;
      return failure({
        error: 'MEDIA_METADATA_UNVERIFIED',
        fieldId: candidate.fieldId,
        message: `This ${candidate.kind} reference could not be verified in your media library. Upload it again before generating.`,
      });
    }

    const field = fieldsById.get(candidate.fieldId)!;
    const constraint = resolveEngineMediaFieldConstraint({ engine, field });
    const trustedName = normalizeUrl(stored.original_name) ?? normalizeUrl(stored.origin_url) ?? stored.url;
    const trustedMime = ownedMime ?? normalizeUrl(stored.mime_type) ?? inferredAudioMime(trustedName);
    if (requiresOwnedMedia && !trustedMime.startsWith(`${candidate.kind}/`)) {
      return failure({ error: 'MEDIA_FORMAT_UNSUPPORTED', fieldId: candidate.fieldId, message: 'The stored media type does not match this reference field.' });
    }
    const validation = validateMediaFileAgainstConstraint({
      name: trustedName,
      mimeType: trustedMime,
      sizeBytes,
      constraint,
    });
    if (!validation.ok && validation.reason === 'size') {
      return failure({
        error: 'MEDIA_FILE_TOO_LARGE',
        fieldId: candidate.fieldId,
        message: `Each ${field.type} reference must be ${validation.maxSizeMB} MB or smaller.`,
        maxMB: validation.maxSizeMB,
      });
    }
    if (!validation.ok) {
      return failure({
        error: 'MEDIA_FORMAT_UNSUPPORTED',
        fieldId: candidate.fieldId,
        message: `${field.type[0]?.toUpperCase()}${field.type.slice(1)} references must use ${validation.acceptedFileExtensions?.map((format) => format.toUpperCase()).join(' or ')}.`,
        acceptedFormats: validation.acceptedFileExtensions,
      });
    }

    const trustedReference: MinimaxH3MaxPricingReference = {
      kind: candidate.kind,
      fieldId: candidate.fieldId,
      url: candidate.url,
      width: normalizeDimension(stored.width),
      height: normalizeDimension(stored.height),
      durationSec: candidate.kind === 'video'
        ? videoDuration(stored.media_metadata ?? {}, stored.url, normalizeDurationSec(stored.duration_sec))
        : normalizeDurationSec(stored.duration_sec),
    };
    if (h3Operation && candidate.kind === 'video' && candidate.fieldId === 'video_url') {
      try {
        const measured = await (params.deps?.inspectH3SourceFn ?? inspectOwnedH3Source)(stored.url,h3Operation,params.userId);
        Object.assign(trustedReference,{durationSec:measured.durationSec,width:measured.width,height:measured.height,fps:measured.fps,decodedFrameCount:measured.decodedFrameCount,constantFrameRate:measured.constantFrameRate,sourceSha256:measured.sourceSha256});
      } catch (error) {
        if (error instanceof AgentApiError && error.retryable) return {ok:false,status:429,body:{ok:false,error:'RATE_LIMITED',message:error.message,field:candidate.fieldId,retryable:true},metric:{errorCode:'RATE_LIMITED',meta:{field:candidate.fieldId}}};
        return failure({error:'MEDIA_DURATION_UNVERIFIED',fieldId:candidate.fieldId,message:'This source could not be qualified for the selected H3 operation. Relight needs constant 24 fps and 17n+5 decoded frames; prepare a compatible copy.'});
      }
    }
    if (fluxLtxOperation && candidate.kind==='video' && candidate.fieldId==='video_url') {
      try { const measured=await (params.deps?.inspectFluxLtxSourceFn??inspectOwnedFluxLtxSource)(stored.url,fluxLtxOperation,params.userId);
        Object.assign(trustedReference,{durationSec:measured.durationSec,width:measured.width,height:measured.height,sizeBytes:measured.sizeBytes,mimeType:measured.mimeType,sourceSha256:measured.sourceSha256});
      } catch (error) {
        if(error instanceof AgentApiError&&error.retryable) return {ok:false,status:429,body:{ok:false,error:'RATE_LIMITED',retryable:true,message:error.message,field:candidate.fieldId},metric:{errorCode:'RATE_LIMITED',meta:{field:candidate.fieldId}}};
        return failure({error:'MEDIA_DURATION_UNVERIFIED',fieldId:candidate.fieldId,message:'This owned source does not satisfy the selected operation. Prepare a compatible copy and review its timing.'});}
    }
    trustedMediaReferences.push(trustedReference);
    // Source operations already inspect owned original bytes. Their measured dimensions
    // also qualify reused outputs whose older stored metadata is missing or stale.
    const trustedWidth = normalizeDimension(trustedReference.width);
    const trustedHeight = normalizeDimension(trustedReference.height);
    const imageRatio = validateImageAspectRatio(field, trustedWidth, trustedHeight);
    if (imageRatio !== 'valid') {
      return failure({
        error: imageRatio === 'unverified' ? 'MEDIA_DIMENSIONS_UNVERIFIED' : 'MEDIA_ASPECT_RATIO_UNSUPPORTED',
        fieldId: candidate.fieldId,
        message: imageRatio === 'unverified'
          ? 'This image reference has no trusted dimension metadata. Upload it again before generating.'
          : `This image is ${trustedWidth} x ${trustedHeight} px. ${engine.label} requires an image width/height ratio between ${field.imageAspectRatio!.min} and ${field.imageAspectRatio!.max}. Crop or pad the image before generating.`,
      });
    }
    if (
      requiresOwnedMedia
      && !(requiresExactOwnedMedia && field.type === 'video')
      && (field.type === 'image' || field.type === 'video')
      && (trustedWidth == null || trustedHeight == null)
    ) {
      return failure({
        error: 'MEDIA_DIMENSIONS_UNVERIFIED',
        fieldId: candidate.fieldId,
        message: `This ${field.type} reference has no trusted dimension metadata. Upload it again before generating.`,
      });
    }

    const minimumSidePx = field.type === 'image'
      ? params.inputSchema?.constraints?.minImageSidePx
      : undefined;
    if (typeof minimumSidePx === 'number' && Number.isFinite(minimumSidePx) && minimumSidePx > 0) {
      const width = trustedWidth;
      const height = trustedHeight;
      if (width == null || height == null) {
        return failure({
          error: 'MEDIA_DIMENSIONS_UNVERIFIED',
          fieldId: candidate.fieldId,
          message: getWanReferenceValidationMessage({ engineId: params.engineId, field: candidate.fieldId,
            error: 'MEDIA_DIMENSIONS_UNVERIFIED' })
            ?? 'This image reference has no trusted dimension metadata. Upload it again before generating.',
          minimumSidePx,
        });
      }
      if (width < minimumSidePx || height < minimumSidePx) {
        return failure({
          error: 'MEDIA_DIMENSIONS_TOO_SMALL',
          fieldId: candidate.fieldId,
          message: getWanReferenceValidationMessage({ engineId: params.engineId, field: candidate.fieldId,
            error: 'MEDIA_DIMENSIONS_TOO_SMALL', actualWidth: width, actualHeight: height, minimumSidePx })
            ?? `This image is ${width} x ${height} px. ${engine.label} requires each side to be at least ${minimumSidePx} px.`,
          actualWidth: width,
          actualHeight: height,
          minimumSidePx,
        });
      }
    }

    const minimumPixelCount =
      field.type === 'video'
        ? params.inputSchema?.constraints?.minVideoPixelCount
        : undefined;
    if (
      field.type === 'video' &&
      typeof minimumPixelCount === 'number' &&
      Number.isFinite(minimumPixelCount) &&
      minimumPixelCount > 0
    ) {
      let width = trustedWidth;
      let height = trustedHeight;
      if ((!requiresOwnedMedia || requiresExactOwnedMedia) && (width == null || height == null)) {
        const detected = await detectVideoDimensionsFn(stored.url).catch(() => null);
        width = normalizeDimension(detected?.width);
        height = normalizeDimension(detected?.height);
      }
      if (width == null || height == null) {
        return failure({
          error: 'MEDIA_DIMENSIONS_UNVERIFIED',
          fieldId: candidate.fieldId,
          message: 'This video reference has no trusted dimension metadata. Upload it again before generating.',
          minimumPixelCount,
        });
      }
      if (width * height < minimumPixelCount) {
        return failure({
          error: 'MEDIA_DIMENSIONS_TOO_SMALL',
          fieldId: candidate.fieldId,
          message: `This video is ${width} x ${height} px. ${engine.label} requires at least ${minimumPixelCount} total pixels. Choose a larger video and try again.`,
          actualWidth: width,
          actualHeight: height,
          minimumPixelCount,
        });
      }
      trustedReference.width = width;
      trustedReference.height = height;
    }

    const combinedDurationLimit =
      !applyCombinedLimits ? undefined : field.type === 'video'
        ? params.inputSchema?.constraints?.maxCombinedVideoDurationSec
        : field.type === 'audio'
          ? params.inputSchema?.constraints?.maxCombinedAudioDurationSec
          : undefined;
    const minDurationSec = resolveMediaFieldMinDuration(field, params.mode);
    const requiresTrustedDuration =
      (field.type === 'video' || field.type === 'audio') &&
      (typeof minDurationSec === 'number' ||
        typeof field.maxDurationSec === 'number' ||
        typeof combinedDurationLimit === 'number');
    if ((field.type === 'video' || field.type === 'audio') && requiresTrustedDuration) {
      // Start from the qualified projection: source probes above supersede stored timing.
      let durationSec = trustedReference.durationSec ?? null;
      if (isHappyWan && field.type === 'video') {
        const resolved = params.trustedResolvedReferences?.find(reference => reference.assetId === candidate.assetId
          && reference.storageUrl === stored.url && reference.mediaKind === 'video');
        if (!isHappyWanVideoFrameRate(resolved?.fps) || !isHappyWanSourceDuration(resolved?.durationSec)) {
          if (!happyWanVideoProbes.has(stored.url)) happyWanVideoProbes.set(stored.url,
            await (params.deps?.inspectHappyWanVideoFn ?? inspectOwnedHappyWanVideo)(stored.url, params.userId));
          const facts = happyWanVideoProbes.get(stored.url);
          if (!facts || !isHappyWanVideoFrameRate(facts.fps) || !isHappyWanSourceDuration(facts.durationSec)) {
            return failure({ error: 'MEDIA_DURATION_UNVERIFIED', fieldId: candidate.fieldId,
              message: 'HappyWan requires a verified 2–45-second video at 24–60 fps.' });
          }
          trustedReference.width = facts.width;
          trustedReference.height = facts.height;
          durationSec = facts.durationSec;
        } else {
          durationSec = resolved!.durationSec;
        }
      }
      if (isHappyWan && field.type === 'audio') {
        if (!happyWanAudioProbes.has(stored.url)) happyWanAudioProbes.set(stored.url,
          await (params.deps?.inspectHappyWanAudioFn ?? inspectOwnedHappyWanAudio)(stored.url, params.userId));
        durationSec = happyWanAudioProbes.get(stored.url) ?? null;
      }
      // Older web uploads have no measured duration. Only probe an owned storage
      // original, never an arbitrary browser URL or a claimed client duration.
      if (durationSec == null && (isSeedance25EngineId(params.engineId) || isSeedance26EngineId(params.engineId)) && field.type === 'video') {
        const probe = params.deps?.detectMediaDurationFn;
        // Ownership was established by the scoped metadata query above. Keep
        // this read-only path independent from storage upload/schema writers.
        if (probe || isManagedStorageUrl(stored.url)) {
          durationSec = normalizeDurationSec(
            await (probe ?? detectMediaDuration)(stored.url, { timeoutMs: 12_000 }, 'v').catch(() => null)
          );
        }
      }
      if (durationSec == null) {
        return failure({
          error: 'MEDIA_DURATION_UNVERIFIED',
          fieldId: candidate.fieldId,
          message: `This ${field.type} reference has no trusted duration metadata. Upload it again before generating.`,
        });
      }
      // Pricing consumes these references, including facts measured above.
      trustedReference.durationSec = durationSec;
      const belowMinimum =
        typeof minDurationSec === 'number' && durationSec < minDurationSec;
      const aboveMaximum =
        typeof field.maxDurationSec === 'number' && durationSec > field.maxDurationSec;
      if (belowMinimum || aboveMaximum) {
        return failure({
          error: 'MEDIA_DURATION_UNSUPPORTED',
          fieldId: candidate.fieldId,
          message: `Each ${field.type} reference must be between ${minDurationSec ?? 0} and ${field.maxDurationSec ?? 'the provider maximum'} seconds.`,
          minDurationSec,
          maxDurationSec: field.maxDurationSec,
          durationSec,
        });
      }
      const durationKey = isHappyWan || (keepRepeatedVideos && field.type === 'video')
        ? `${field.type}:${candidate.url}:${durationByKindAndUrl.size}`
        : `${field.type}:${candidate.url}`;
      durationByKindAndUrl.set(durationKey, {
        kind: field.type,
        durationSec,
        fieldId: candidate.fieldId,
      });
    }
  }

  const combinedLimits = {
    video: applyCombinedLimits ? params.inputSchema?.constraints?.maxCombinedVideoDurationSec : undefined,
    audio: applyCombinedLimits ? params.inputSchema?.constraints?.maxCombinedAudioDurationSec : undefined,
  } as const;
  for (const kind of ['video', 'audio'] as const) {
    const maxDurationSec = combinedLimits[kind];
    if (typeof maxDurationSec !== 'number' || !Number.isFinite(maxDurationSec)) continue;
    const matching = [...durationByKindAndUrl.values()].filter((entry) => entry.kind === kind);
    const durationSec = matching.reduce((total, entry) => total + entry.durationSec, 0);
    if (durationSec <= maxDurationSec + (isHappyWan ? 1e-8 : 0)) continue;
    return failure({
      error: 'MEDIA_COMBINED_DURATION_EXCEEDED',
      fieldId: matching[0]?.fieldId ?? (kind === 'video' ? 'video_urls' : 'audio_urls'),
      message: `Combined ${kind} references must be ${maxDurationSec} seconds or shorter.`,
      maxDurationSec,
      durationSec,
    });
  }

  const trustedDurationSecByField = [...durationByKindAndUrl.values()].reduce<Record<string, number[]>>(
    (result, entry) => {
      (result[entry.fieldId] ??= []).push(entry.durationSec);
      return result;
    },
    {},
  );
  return {
    ok: true,
    ...(Object.keys(trustedDurationSecByField).length ? { trustedDurationSecByField } : {}),
    ...(requiresOwnedMedia
      || isLumaSourceVideoMode(params.engineId, params.mode)
      || params.engineId === 'minimax-h3-max'
      || isSeedance2TokenPricing(engine.pricingDetails)
      || typeof params.inputSchema?.constraints?.maxSourcePlusOutputDurationSec === 'number'
      ? { trustedMediaReferences } : {}),
  };
}
