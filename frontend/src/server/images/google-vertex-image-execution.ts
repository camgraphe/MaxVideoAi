import { GOOGLE_IMAGE_MODERATION_MESSAGES, localizeGoogleImageModerationMessage } from '@/lib/generation-failure-messages';
import { NANO21_ENGINE_ID, NANO21_MODEL_ID } from '@/lib/nano-banana-2-1';
import {
  NANO_BANANA_3_ENGINE_ID, NANO_BANANA_3_MAX_REFERENCE_BYTES, NANO_BANANA_3_MODEL_ID, NANO_BANANA_3_REFERENCE_MIME_TYPES,
} from '@/lib/image/nano-banana-3';
import { NANO_BANANA_3_RATES_CHECKED_AT } from '@/lib/image/nano-banana-3-pricing';
import { normalizeMediaUrl } from '@/lib/media';
import type { BillingProductKey, JobSurface } from '@/types/billing';
import type { EngineCaps, PricingSnapshot } from '@/types/engines';
import type { GeneratedImage, ImageGenerationMode, ImageGenerationResponse } from '@/types/image-generation';
import { maybeAutoRefundWalletCharge } from '@/server/fal-webhook-refunds';
import {
  createSignedDownloadUrl,
  extractStorageKeyFromUrl,
  isStorageConfigured,
  uploadImageToStorage,
} from '@/server/storage';
import { createImageThumbnailBatch, prepareImageRenditions } from '@/server/image-thumbnails';
import { uploadGoogleVertexGcsObject } from '@/server/video-providers/google-vertex-gcs';
import { GoogleVertexImageClient, isGoogleVertexImageConfigured } from './google-vertex-image-client';
import { GoogleVertexImageError } from './google-vertex-image-error';
import { buildGoogleVertexImagePayload, type GoogleVertexReferenceImage } from './google-vertex-image-payload';
import {
  extractGoogleVertexImages,
  summarizeGoogleVertexImageResponse,
  parseGoogleVertexImageUsage,
} from './google-vertex-image-response';
import { markImageProviderOutcomeAmbiguous } from './image-provider-failure-policy';
import { persistCompletedImageGeneration } from './image-generation-completion';
import { persistFailedImageGeneration } from './image-generation-failure';
import type { PendingReceipt } from './image-generation-receipts';
import { ImageGenerationExecutionError } from './image-generation-error';
import { getNanoBanana3EditorialReference, matchesNanoBanana3EditorialReference } from './nano-banana-3-reference';

const SIGNED_REFERENCE_URL_TTL_SECONDS = 60 * 60;
const REFERENCE_FETCH_TIMEOUT_MS = 30_000;
const GOOGLE_VERTEX_IMAGE_PROVIDER_MODE = 'google_vertex_image_direct';
const GOOGLE_VERTEX_IMAGE_SAFETY_BLOCK = 'google_vertex_image_safety_block';
const MAX_INLINE_REFERENCE_BYTES = 7 * 1024 * 1024;

export function assertGoogleVertexImageAvailable(engine: EngineCaps): void {
  if (engine.providerMeta?.provider !== 'google_vertex_image') return;
  if (!engine.providerMeta.modelSlug || !isGoogleVertexImageConfigured()) {
    throw new ImageGenerationExecutionError('Google Vertex image generation is unavailable.', {
      code: 'google_vertex_image_unavailable',
      status: 503,
      extras: { engineId: engine.id, engineLabel: engine.label },
    });
  }
}

async function signReferenceUrl(url: string): Promise<string> {
  const key = extractStorageKeyFromUrl(url);
  if (!key || !isStorageConfigured()) return url;
  try {
    return await createSignedDownloadUrl(key, { expiresInSeconds: SIGNED_REFERENCE_URL_TTL_SECONDS });
  } catch (error) {
    console.warn('[images] failed to sign Google Vertex reference image URL', error);
    return url;
  }
}

async function fetchReferenceImage(url: string, client: GoogleVertexImageClient, engineId: string): Promise<GoogleVertexReferenceImage> {
  const editorial = engineId === NANO_BANANA_3_ENGINE_ID ? getNanoBanana3EditorialReference(url) : undefined;
  const signedUrl = editorial ? url : await signReferenceUrl(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REFERENCE_FETCH_TIMEOUT_MS);
  try {
    const response = await fetch(signedUrl, { signal: controller.signal, ...(editorial ? { redirect: 'error' } : {}) });
    if (!response.ok) {
      throw new GoogleVertexImageError(`Google Vertex reference image fetch failed (${response.status}).`, {
        code: 'GOOGLE_GEMINI_REFERENCE_FETCH_FAILED',
        status: 400,
      });
    }
    const data = Buffer.from(await response.arrayBuffer());
    if (!data.length) {
      throw new GoogleVertexImageError('Google Vertex reference image is empty.', {
        code: 'GOOGLE_GEMINI_REFERENCE_EMPTY',
        status: 400,
      });
    }
    const mimeType = response.headers.get('content-type')?.split(';')[0]?.trim() || 'image/png';
    if (editorial && !matchesNanoBanana3EditorialReference(data, editorial)) {
      throw new GoogleVertexImageError('The selected example source does not match the reviewed original.', {
        code: 'GOOGLE_GEMINI_REFERENCE_INVALID', status: 400,
      });
    }
    const invalidReference = data.length > 7_000_000 ||
      !['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif'].includes(mimeType);
    if (engineId === NANO21_ENGINE_ID && invalidReference) {
      throw new GoogleVertexImageError('Nano Banana 2.1 reference format or size is unsupported.', { code: 'NANO21_REFERENCE_INVALID', status: 400 });
    }
    if (engineId === NANO_BANANA_3_ENGINE_ID && (data.length > NANO_BANANA_3_MAX_REFERENCE_BYTES
      || !NANO_BANANA_3_REFERENCE_MIME_TYPES.some(type => type === mimeType))) {
      throw new GoogleVertexImageError('Nano Banana 3 reference format or size is unsupported.', { code: 'GOOGLE_GEMINI_REFERENCE_INVALID', status: 400 });
    }
    if (data.length <= MAX_INLINE_REFERENCE_BYTES) return { data: data.toString('base64'), mimeType };
    if (process.env.NODE_ENV === 'development' && process.env.GOOGLE_VERTEX_IMAGE_INLINE_ONLY === '1') {
      throw new GoogleVertexImageError('This local preview accepts reference images up to 7 MiB.', {
        code: 'REFERENCE_TOO_LARGE', status: 400,
      });
    }
    const prefix = process.env.GOOGLE_VERTEX_INPUT_GCS_URI ?? process.env.GOOGLE_VERTEX_VEO_INPUT_GCS_URI;
    const fileUri = await uploadGoogleVertexGcsObject({
      prefix: prefix ?? '',
      data,
      mime: mimeType,
      extension: extensionFromMime(mimeType),
      accessToken: await client.accessToken(),
      objectNamespace: 'image-inputs',
    });
    return { fileUri, mimeType };
  } finally {
    clearTimeout(timer);
  }
}

function extensionFromMime(mimeType: string): string {
  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') return 'jpg';
  if (mimeType === 'image/webp') return 'webp';
  return 'png';
}

async function uploadInlineImages(params: {
  images: ReturnType<typeof extractGoogleVertexImages>;
  jobId: string;
  userId: string;
}): Promise<GeneratedImage[]> {
  if (!isStorageConfigured()) {
    throw new GoogleVertexImageError('Storage is required for Google Vertex inline image outputs.', {
      code: 'GOOGLE_GEMINI_IMAGE_STORAGE_MISSING',
      status: 503,
    });
  }

  return Promise.all(
    params.images.map(async (image, index) => {
      const upload = await uploadImageToStorage({
        data: image.data,
        mime: image.mimeType,
        userId: params.userId,
        prefix: 'renders/images',
        fileName: `${params.jobId}-${index + 1}.${extensionFromMime(image.mimeType)}`,
      });
      return {
        url: normalizeMediaUrl(upload.url) ?? upload.url,
        width: upload.width,
        height: upload.height,
        mimeType: upload.mime,
        ...(typeof prepareImageRenditions === 'function' ? await prepareImageRenditions({ data: image.data, imageUrl: normalizeMediaUrl(upload.url) ?? upload.url, jobId: params.jobId, userId: params.userId, index }).catch(() => ({})) : {}),
      };
    })
  );
}

export async function executeGoogleVertexImageGeneration(params: {
  billingProductKey: BillingProductKey | null;
  characterReferenceCount: number;
  combinedImageUrls: string[];
  costBreakdownJson: string | null;
  effectivePrompt: string;
  enableWebSearch: boolean;
  engine: EngineCaps;
  engineEntry: {
    id: string;
    marketingName: string;
  };
  indexable: boolean;
  jobId: string;
  jobSurface: JobSurface;
  limitGenerations: boolean;
  maskUrl: string | null;
  mode: ImageGenerationMode;
  normalizedSeed: number | null;
  numImages: number;
  outputFormat: string | null;
  background?: string | null;
  pendingReceipt: PendingReceipt;
  priceOnlyReceipts: boolean;
  pricing: PricingSnapshot;
  pricingSnapshotJson: string;
  quality: string | null;
  refundDescription: string;
  resolvedAspectRatio: string | null;
  resolution: string;
  thinkingLevel: string | null;
  maxOutputTokens?: number;
  systemInstruction?: string;
  enableImageSearch?: boolean;
  userId: string;
  vendorAccountId: string | null;
  visibility: 'public' | 'private';
}): Promise<ImageGenerationResponse> {
  const modelId = params.engine.providerMeta?.modelSlug ?? params.engine.id;
  const isNanoBanana3 = modelId === NANO_BANANA_3_MODEL_ID;
  const singlePost = isNanoBanana3 || modelId === NANO21_MODEL_ID;
  let providerJobId: string | null = null;
  let lastProviderResponse: unknown = null;
  let receivedImage = false;
  const readProviderUsage = () => singlePost ? {
    providerUsage: parseGoogleVertexImageUsage(lastProviderResponse, isNanoBanana3 ? NANO_BANANA_3_RATES_CHECKED_AT : undefined),
  } : {};

  try {
    assertGoogleVertexImageAvailable(params.engine);
    const client = new GoogleVertexImageClient();

    const referenceImages =
      params.mode === 'i2i'
        ? await Promise.all(params.combinedImageUrls.map(url => fetchReferenceImage(url, client, params.engine.id)))
        : [];
    const requestedImages = isNanoBanana3 ? 1 : Math.max(1, Math.round(params.numImages));
    const inlineImages = [];
    for (let index = 0; index < requestedImages; index += 1) {
      const payload = buildGoogleVertexImagePayload({
        modelId,
        prompt: params.effectivePrompt,
        maxOutputTokens: params.maxOutputTokens, systemInstruction: params.systemInstruction, enableImageSearch: params.enableImageSearch,
        referenceImages,
        aspectRatio: params.resolvedAspectRatio,
        imageSize: params.resolution,
        thinkingLevel: singlePost || modelId === 'gemini-3.1-flash-image' ? params.thinkingLevel : null,
        background: params.background,
        outputFormat: params.outputFormat,
        enableWebSearch: params.enableWebSearch,
      });
      const providerResponse = await client.generateContent(modelId, payload);
      lastProviderResponse = providerResponse;
      const responseSummary = summarizeGoogleVertexImageResponse(providerResponse);
      providerJobId = providerJobId ?? responseSummary.responseId;
      if (responseSummary.blockedForSafety) {
        const outputBlocked = responseSummary.finishReasons.some(
          (reason) => /^(?:FINISH_REASON_)?IMAGE_(?:SAFETY|PROHIBITED_CONTENT)$/i.test(reason)
        );
        throw new GoogleVertexImageError(
          outputBlocked ? GOOGLE_IMAGE_MODERATION_MESSAGES.output : GOOGLE_IMAGE_MODERATION_MESSAGES.request,
          {
            code: GOOGLE_VERTEX_IMAGE_SAFETY_BLOCK,
            status: 422,
            detail: responseSummary,
          }
        );
      }
      const images = extractGoogleVertexImages(providerResponse, payload.generationConfig.imageConfig?.imageOutputOptions?.mimeType);
      receivedImage ||= images.length > 0;
      inlineImages.push(...images);
    }

    if (!inlineImages.length) {
      throw new GoogleVertexImageError('Google Vertex did not return images.', {
        code: 'GOOGLE_VERTEX_IMAGE_EMPTY_RESPONSE',
        status: 502,
        detail: summarizeGoogleVertexImageResponse(lastProviderResponse),
      });
    }

    const storedImages = await uploadInlineImages({
      images: inlineImages.slice(0, requestedImages),
      jobId: params.jobId,
      userId: params.userId,
    });
    const thumbUrls = typeof prepareImageRenditions === 'function' ? storedImages.map(image => image.thumbUrl ?? null) : await createImageThumbnailBatch({
      jobId: params.jobId,
      userId: params.userId,
      imageUrls: storedImages.map((image) => image.url),
    });
    const normalizedImagesWithThumbs = storedImages.map((image, index) => ({
      ...image,
      thumbUrl: thumbUrls[index] ?? null,
    }));

    const { heroThumb } = await persistCompletedImageGeneration({
      billingProductKey: params.billingProductKey,
      characterReferenceCount: params.characterReferenceCount,
      costBreakdownJson: params.costBreakdownJson,
      description: null,
      enableWebSearch: params.enableWebSearch,
      engineId: params.engine.id,
      engineLabel: params.engine.label,
      images: normalizedImagesWithThumbs,
      indexable: params.indexable,
      jobId: params.jobId,
      jobSurface: params.jobSurface,
      limitGenerations: params.limitGenerations,
      maskUrl: params.maskUrl,
      mode: params.mode,
      normalizedSeed: params.normalizedSeed,
      numImages: params.numImages,
      outputFormat: params.outputFormat,
      pricing: params.pricing,
      pricingSnapshotJson: params.pricingSnapshotJson,
      providerJobId,
      providerMode: GOOGLE_VERTEX_IMAGE_PROVIDER_MODE,
      ...readProviderUsage(),
      quality: params.quality,
      resolvedAspectRatio: params.resolvedAspectRatio,
      resolution: params.resolution,
      thinkingLevel: params.thinkingLevel,
      userId: params.userId,
      vendorAccountId: params.vendorAccountId,
      visibility: params.visibility,
    });

    return {
      ok: true,
      jobId: params.jobId,
      mode: params.mode,
      images: normalizedImagesWithThumbs,
      description: null,
      requestId: providerJobId ?? undefined,
      providerJobId: providerJobId ?? undefined,
      engineId: params.engineEntry.id,
      engineLabel: params.engineEntry.marketingName,
      durationMs: undefined,
      pricing: params.pricing,
      paymentStatus: 'paid_wallet',
      thumbUrl: heroThumb,
      aspectRatio: params.resolvedAspectRatio,
      resolution: params.resolution,
    } satisfies ImageGenerationResponse;
  } catch (error) {
    console.error('[images] Google Vertex image generation failed', error);
    if ((isNanoBanana3 || params.engine.id === NANO21_ENGINE_ID) && (receivedImage
      || (error instanceof GoogleVertexImageError && error.submissionState === 'uncertain'))) {
      if (error instanceof GoogleVertexImageError) providerJobId ??= error.responseId;
      const message = 'The image request outcome is uncertain. Keep this job ID for support; do not resubmit.';
      // This is the actual reserved direct-provider owner. Its caller's fallback
      // catch does not surround this call, so persist here before returning ambiguity.
      try {
        await markImageProviderOutcomeAmbiguous(params.jobId, providerJobId ?? undefined, {
          providerMode: GOOGLE_VERTEX_IMAGE_PROVIDER_MODE, userId: params.userId, message, strict: true,
        });
      } catch (persistenceError) {
        // Never refund an uncertain submitted outcome because a status write failed.
        // The original job/receipt remain the recovery identity, not a new POST.
        console.warn('[images] unable to persist Vertex outcome evidence', { jobId: params.jobId, providerJobId }, persistenceError);
      }
      throw new ImageGenerationExecutionError(message, {
        mode: params.mode, status: 503, code: 'provider_outcome_ambiguous',
        extras: { jobId: params.jobId, providerJobId: providerJobId ?? undefined, paymentStatus: 'paid_wallet' },
      });
    }
    const moderationRefusal = error instanceof GoogleVertexImageError && error.code === GOOGLE_VERTEX_IMAGE_SAFETY_BLOCK;
    const { message, providerBody, providerStatus } = await persistFailedImageGeneration({
      characterReferenceCount: params.characterReferenceCount,
      enableWebSearch: params.enableWebSearch,
      engineId: params.engine.id,
      error,
      falModelId: modelId,
      jobId: params.jobId,
      limitGenerations: params.limitGenerations,
      maskUrl: params.maskUrl,
      mode: params.mode,
      normalizedSeed: params.normalizedSeed,
      numImages: params.numImages,
      outputFormat: params.outputFormat,
      pendingReceipt: params.pendingReceipt,
      priceOnlyReceipts: params.priceOnlyReceipts,
      pricing: params.pricing,
      providerJobId,
      providerMode: GOOGLE_VERTEX_IMAGE_PROVIDER_MODE,
      ...readProviderUsage(),
      quality: params.quality,
      referenceImageUrls: params.combinedImageUrls,
      refundOnFailure: !moderationRefusal,
      failedPaymentStatus: moderationRefusal ? null : undefined,
      refundDescription: params.refundDescription,
      resolvedAspectRatio: params.resolvedAspectRatio,
      resolution: params.resolution,
      thinkingLevel: params.thinkingLevel,
    });

    const moderationRefunded = moderationRefusal && await maybeAutoRefundWalletCharge(params.jobId, {
      providerJobId,
      failureMessage: message,
      failureOrigin: GOOGLE_VERTEX_IMAGE_SAFETY_BLOCK,
      refundDescription: `${params.refundDescription.replace(/\b1 images\b/g, '1 image')} - ${message}`,
    }).catch((settlementError) => {
      console.warn('[images] could not confirm Google moderation refund', settlementError);
      return false;
    });
    const publicMessage = moderationRefunded
      ? localizeGoogleImageModerationMessage(message, 'en', true) ?? message
      : message;
    throw new ImageGenerationExecutionError(publicMessage, {
      mode: params.mode,
      code: error instanceof GoogleVertexImageError ? error.code : 'google_vertex_image_error',
      status:
        error instanceof GoogleVertexImageError && error.status != null
          ? error.status
          : 502,
      detail: { providerStatus, providerBody },
      extras: {
        engineId: params.engineEntry.id,
        engineLabel: params.engineEntry.marketingName,
        jobId: params.jobId,
        paymentStatus: moderationRefusal && !moderationRefunded ? 'paid_wallet' : 'refunded_wallet',
      },
    });
  }
}
