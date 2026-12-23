import { prepareStoryboardOperation } from './storyboard-operation';
import { isKlingImageV4EngineId } from '@/lib/image/kling-image-v4';
import { NANO21_ENGINE_ID, normalizeNano21Settings, assertNano21UnsupportedFields, assertNano21Scenario } from '@/lib/nano-banana-2-1';
import { NANO_BANANA_3_ENGINE_ID, normalizeNanoBanana3Settings } from '@/lib/image/nano-banana-3';
import { isGptImage26EngineId, normalizeGptImage26Settings } from '@/lib/image/gptImage26';
import { assertOpenAIImageAvailable } from './openai-image-execution';
import { randomUUID } from 'crypto';
import type { ImageGenerationResponse } from '@/types/image-generation';
import { getPlatformFeeCents } from '@maxvideoai/pricing';
import { receiptsPriceOnlyEnabled } from '@/lib/env';
import { ensureUserPreferredCurrency, getUserPreferredCurrency, type Currency } from '@/lib/currency';
import { normalizeMediaUrl } from '@/lib/media';
import { getResultProviderMode } from '@/lib/result-provider';
import { createImageThumbnailBatch, prepareImageRenditions } from '@/server/image-thumbnails';
import {
  getImageFieldValues,
  getImageInputField,
  normalizeFalImageResolution,
  resolveRequestedResolution,
} from '@/app/api/images/utils';
import {
  parseGptImage2SizeKey,
  isGptImage25EngineId,
  isGptImageFamilyEngineId,
  resolveGptImage2AutoInputImageSize,
  validateGptImage2CustomImageSize,
  type GptImage2ImageSize,
} from '@/lib/image/gptImage2';
import { prepareGpt25Payload } from './openai-image-25';
import { STORYBOARD_EDIT_SOURCE, STORYBOARD_INCLUDED_PAYMENT_STATUS } from '@/lib/storyboard-pricing';
import { isLumaAgentsImageEngineId } from '@/lib/luma-agents';
import { buildResponseFromExistingJob } from './existing-image-job-response';
import { failImageGenerationExecution as fail, ImageGenerationExecutionError } from './image-generation-error';
import { createAtomicInitialImageJob } from './image-initial-job';
import { persistCompletedImageGeneration } from './image-generation-completion';
import { persistFailedImageGeneration } from './image-generation-failure';
import { extractImages, parseRequestId } from './image-provider-payload';
import { buildReceiptSnapshot, type PendingReceipt } from './image-generation-receipts';
import { buildDefaultSettingsSnapshot } from './image-generation-settings-snapshot';
import { resolveImageGenerationRequestContext } from './image-generation-request-context';
import { prepareImageGenerationReferences } from './image-generation-references';
import { copyGeneratedImagesToStorage } from './image-output-storage';
import { executeDirectImageProviderIfAvailable } from './image-direct-provider-execution';
import { assertGoogleVertexImageAvailable } from './google-vertex-image-execution';
import {
  normalizeImageGenerationMetadata, normalizeOptionalBoolean, resolveImageEnumSetting,
  resolveImageGenerationOutputSettings, resolveImageMaskUrl, resolveImageSeed,
} from './image-generation-normalization';
import {
  executeImageProviderWithLumaAgentsDirectFallback,
  lumaAgentsImageDirectEnabled,
} from './luma-agents-execution';
import {
  resolveIncludedKlingFirstFrameParentJobId,
  resolveStoryboardRequestBillingIdentity,
} from './storyboard-image-billing';
import { executeAfterInitialJobReservation } from '@/server/generations/initial-job-reservation';
import type { ExecuteImageGenerationOptions } from './image-generation-execution-contract';
import { enqueueKlingImageV4 } from './kling-image-v4-queue';
import { prepareFalImageInput } from './image-fal-generation';
import { isAmbiguousImageProviderFailure, markImageProviderOutcomeAmbiguous, shouldKeepImageProviderOutcomePending } from './image-provider-failure-policy';
import { resolveImageGenerationPricingSnapshot } from './image-generation-pricing';
import { prepareImageGenerationAccounting } from './image-generation-accounting';

export { buildResponseFromExistingJob } from './existing-image-job-response';
export { ImageGenerationExecutionError } from './image-generation-error';
export type { ExecuteImageGenerationOptions } from './image-generation-execution-contract';
const DISPLAY_CURRENCY = 'USD';
const DISPLAY_CURRENCY_LOWER: Currency = 'usd';

export async function executeImageGeneration({
  userId,
  body: requestedBody,
  walletReservation,
  preReservedInitialState,
  trustedQuotedBilling,
  settingsSnapshot,
  jobSurface = 'image',
  billingProductKey = null,
  billingQuantityMultiplier = 1,
  isAdminForDirectProvider = false,
  customerTariffRevision,
  queueSignal,
}: ExecuteImageGenerationOptions): Promise<ImageGenerationResponse> {
  const recovered = await prepareImageGenerationAccounting({ userId, body: requestedBody, walletReservation,
    preReservedInitialState, trustedQuotedBilling });
  if (recovered) return recovered;

  const { engineEntry, engine, mode, modeConfig, resolvedAspectRatio, prompt, numImages, durationSec } =
    resolveImageGenerationRequestContext(requestedBody);
  const requestMetadata = normalizeImageGenerationMetadata(requestedBody.metadata);
  const storyboardBillingIdentity = resolveStoryboardRequestBillingIdentity({
    jobSurface, engine, mode, numImages, body: requestedBody, metadata: requestMetadata,
  });
  const gpt26 = isGptImage26EngineId(engine.id) ? normalizeGptImage26Settings(requestedBody) : null;
  const body = gpt26 ? { ...requestedBody, ...gpt26 } : requestedBody;

  let nano21: ReturnType<typeof normalizeNano21Settings> | null = null;
  if (engine.id === NANO21_ENGINE_ID) {
    try {
      assertNano21UnsupportedFields(body as unknown as Record<string, unknown>);
      nano21 = normalizeNano21Settings(body);
      assertNano21Scenario({ ...nano21, mode, referenceImageCount: (body.imageUrls?.length ?? 0) + (body.characterReferences?.length ?? 0),
        outputCount: body.numImages, aspectRatio: resolvedAspectRatio });
    } catch { fail(mode, 'nano21_settings_invalid', 'Unsupported Nano Banana 2.1 scenario.', 400); }
  }
  assertGoogleVertexImageAvailable(engine);
  assertOpenAIImageAvailable(engine);

  const { characterReferences, normalizedImageUrls, combinedImageUrls, effectivePrompt, storedAssetInfoByUrl, preparedOpenAIReferenceUrls } =
    await prepareImageGenerationReferences({ userId, body, engineEntry, mode, prompt });

  const requestId = typeof body.jobId === 'string' && body.jobId.trim().length ? body.jobId.trim() : null;
  const jobId = requestId ?? `img_${randomUUID()}`;
  if (walletReservation === 'already_reserved' && preReservedInitialState.jobId !== jobId) {
    fail(mode, 'job_charge_conflict', 'The reserved image job does not match this request.', 409, {
      jobId,
      reservedJobId: preReservedInitialState.jobId,
    });
  }
  const engineResponseExtras = { engineId: engineEntry.id, engineLabel: engineEntry.marketingName };

  const resolutionResult = resolveRequestedResolution(
    engine,
    mode,
    typeof body.resolution === 'string' ? body.resolution : null
  );
  if (!resolutionResult.ok) {
    fail(
      mode,
      'resolution_invalid',
      'Selected resolution is not available for this engine.',
      400,
      { allowed: resolutionResult.allowed },
      engineResponseExtras
    );
  }
  const resolution = resolutionResult.resolution;
  const shouldSendResolution = resolutionResult.configurable;
  const parsedResolutionImageSize = isGptImageFamilyEngineId(engine.id) ? parseGptImage2SizeKey(resolution) : null;
  let customImageSize: GptImage2ImageSize | null = gpt26?.customImageSize ?? parsedResolutionImageSize;
  let providerImageSize: string | GptImage2ImageSize | null =
    parsedResolutionImageSize ?? (shouldSendResolution ? normalizeFalImageResolution(resolution) : null);
  if (isGptImageFamilyEngineId(engine.id) && mode === 'i2i' && resolution === 'auto') {
    const storedReferenceSizes = combinedImageUrls
      .map((url) => storedAssetInfoByUrl.get(url))
      .filter((size) => typeof size?.width === 'number' && typeof size.height === 'number');
    const clientReferenceImageSizes = Array.isArray(body.referenceImageSizes) ? body.referenceImageSizes : [];
    customImageSize = resolveGptImage2AutoInputImageSize(
      storedReferenceSizes.length ? storedReferenceSizes : clientReferenceImageSizes
    );
  }

  if (isGptImageFamilyEngineId(engine.id) && resolution === 'custom') {
    const customSizeResult = validateGptImage2CustomImageSize(body.customImageSize);
    if (!customSizeResult.ok) {
      fail(
        mode,
        'image_size_invalid',
        customSizeResult.message,
        400,
        customSizeResult.detail,
        engineResponseExtras
      );
    }
    customImageSize = customSizeResult.size;
    providerImageSize = customSizeResult.size;
  }

  const normalizedSeed = resolveImageSeed(engine, mode, body.seed);
  const { outputFormat, quality, background, style } = resolveImageGenerationOutputSettings({
    engine, mode, body, extras: engineResponseExtras,
  });

  const storyboardOperation = await prepareStoryboardOperation({
    userId, body, urls: combinedImageUrls, facts: storedAssetInfoByUrl, jobSurface, outputSize: customImageSize,
    outputFormat, prompt, engineId: engine.id,
  });
  const maskUrl = resolveImageMaskUrl(engine, mode, body.maskUrl, engineResponseExtras);
  const gpt25Payload = isGptImage25EngineId(engine.id) ? await prepareGpt25Payload({
    userId, engine, mode, prompt: effectivePrompt, numImages, resolution, customImageSize,
    quality, outputFormat, background, referenceUrls: combinedImageUrls, maskUrl,
  }) : undefined;

  const requestedThinking = engine.id === NANO_BANANA_3_ENGINE_ID
    ? normalizeNanoBanana3Settings(body).thinkingLevel
    : nano21?.thinkingLevel.toLowerCase() ?? body.thinkingLevel;
  const thinkingLevelSetting = resolveImageEnumSetting(getImageFieldValues(engine, 'thinking_level', mode), requestedThinking);
  const thinkingLevel = nano21?.thinkingLevel.toLowerCase() ?? thinkingLevelSetting.value;
  if (thinkingLevelSetting.invalid) {
    fail(
      mode,
      'thinking_level_invalid',
      'Selected thinking level is not available for this engine.',
      400,
      { allowed: thinkingLevelSetting.allowed },
      engineResponseExtras
    );
  }

  const enableWebSearch =
    Boolean(getImageInputField(engine, 'enable_web_search', mode)) &&
    normalizeOptionalBoolean(body.enableWebSearch) === true;
  const limitGenerations =
    Boolean(getImageInputField(engine, 'limit_generations', mode)) &&
    normalizeOptionalBoolean(body.limitGenerations) === true;
  const watermark = false;
  const includedKlingFirstFrameParentJobId = await resolveIncludedKlingFirstFrameParentJobId({
    userId, jobId, mode, engineId: engine.id,
    jobSurface, source: body.source, metadata: requestMetadata,
    resolution, quality, referenceImageCount: combinedImageUrls.length,
  });

  let pricingResult: Awaited<ReturnType<typeof resolveImageGenerationPricingSnapshot>>;
  try {
    pricingResult = await resolveImageGenerationPricingSnapshot({
      engine, mode, durationSec, resolution, customImageSize, quality,
      editReferenceSize: storyboardBillingIdentity && body.source === STORYBOARD_EDIT_SOURCE
        ? resolveGptImage2AutoInputImageSize(combinedImageUrls.map((url) => storedAssetInfoByUrl.get(url)))
        : null,
      storyboardRender: storyboardOperation.patch?.render,
      complexity: gpt26?.complexity,
      combinedImageCount: combinedImageUrls.length,
      enableWebSearch, thinkingLevel, ...(nano21 ?? {}), numImages, billingProductKey, billingQuantityMultiplier,
      jobSurface, source: body.source, metadata: requestMetadata,
      includedKlingFirstFrameParentJobId, resolvedAspectRatio,
      trustedQuotedBilling,
      customerTariffRevision,
    });
  } catch (error) {
    if (error instanceof ImageGenerationExecutionError) throw error;
    console.error('[images] failed to compute pricing snapshot', error);
    fail(mode, 'pricing_error', 'Unable to compute pricing.', 500, null, engineResponseExtras);
  }
  const { pricing, membershipTier } = pricingResult;

  const jobAspectRatio = resolvedAspectRatio ?? null;
  const falAspectRatio = resolvedAspectRatio && resolvedAspectRatio !== 'auto' ? resolvedAspectRatio : null;
  const resolutionField = getImageInputField(engine, 'resolution', mode);
  const resolutionEngineParam = resolutionField?.engineParam;
  const billingEngineId = storyboardBillingIdentity?.engineId ?? engine.id;
  const billingEngineLabel = storyboardBillingIdentity?.engineLabel ?? engine.label;

  if (!trustedQuotedBilling) {
    pricing.meta = {
      ...(pricing.meta ?? {}),
      surface: jobSurface,
      billingProductKey,
      engineId: billingEngineId,
      engineLabel: billingEngineLabel,
      ...(storyboardBillingIdentity ? { billingProductLabel: storyboardBillingIdentity.productLabel } : {}),
      request: {
        engineId: billingEngineId,
        engineLabel: billingEngineLabel,
        mode,
        numImages,
        resolution,
        ...(customImageSize ? { customImageSize } : {}),
        ...(storyboardOperation.patch?.render ? { storyboardSelection: storyboardOperation.patch.render } : {}),
        ...(characterReferences.length ? { characterReferenceCount: characterReferences.length } : {}),
        ...(resolvedAspectRatio ? { aspectRatio: resolvedAspectRatio } : {}),
        ...(normalizedSeed != null ? { seed: normalizedSeed } : {}),
        ...(outputFormat ? { outputFormat } : {}),
        ...(quality ? { quality } : {}),
        ...(background ? { background } : {}),
        ...(gpt26 ? { complexity: gpt26.complexity } : {}),
        ...(style ? { style } : {}),
        ...(maskUrl && !gpt25Payload ? { maskUrl } : {}),
        ...(enableWebSearch ? { enableWebSearch } : {}),
        ...(thinkingLevel ? { thinkingLevel } : {}),
        ...(limitGenerations ? { limitGenerations } : {}),
        ...(watermark ? { watermark } : {}),
      },
    };
  }

  const priceOnlyReceipts = trustedQuotedBilling ? false : receiptsPriceOnlyEnabled();
  const receiptSnapshot = priceOnlyReceipts ? buildReceiptSnapshot(pricing) : pricing;
  const pricingSnapshotJson = JSON.stringify(receiptSnapshot);
  const costBreakdownJson =
    !priceOnlyReceipts && pricing.meta?.cost_breakdown_usd ? JSON.stringify(pricing.meta.cost_breakdown_usd) : null;

  const vendorAccountId = pricing.vendorAccountId ?? engine.vendorAccountId ?? null;
  const applicationFeeCents = getPlatformFeeCents(pricing);

  const visibility: 'public' | 'private' = 'private';
  const indexable = false;
  const walletChargeMode = includedKlingFirstFrameParentJobId ? 'included' : 'charge';
  const imagePaymentStatus =
    walletChargeMode === 'included' ? STORYBOARD_INCLUDED_PAYMENT_STATUS : 'paid_wallet';
  const failedPaymentStatus =
    walletChargeMode === 'included' ? STORYBOARD_INCLUDED_PAYMENT_STATUS : 'refunded_wallet';

  const settingsSnapshotJson = JSON.stringify(
    settingsSnapshot ??
      buildDefaultSettingsSnapshot({
        surface: jobSurface,
        nano21Settings: nano21 ?? undefined,
        engineEntry,
        mode,
        prompt,
        numImages,
        resolvedAspectRatio,
        resolution,
        customImageSize,
        normalizedSeed,
        outputFormat,
        quality,
        background,
        complexity: gpt26?.complexity,
        outputCompression: gpt26?.outputCompression,
        style,
        maskUrl,
        enableWebSearch,
        thinkingLevel,
        limitGenerations,
        watermark,
        imageUrls: normalizedImageUrls,
        characterReferences,
        metadata: requestMetadata,
        storyboardSequence: storyboardOperation.sequence,
        storyboardScript: storyboardOperation.script,
        membershipTier,
        visibility,
        indexable,
      })
  );

  const billingProductLabel =
    storyboardBillingIdentity?.productLabel ??
    (pricing.meta && typeof pricing.meta.billingProductLabel === 'string' ? pricing.meta.billingProductLabel : null);
  const description = billingProductLabel
    ? `${billingProductLabel} - ${numImages} image${numImages > 1 ? 's' : ''}`
    : `${billingEngineLabel} - ${numImages} image${numImages > 1 ? 's' : ''}`;
  const refundDescription = billingProductLabel
    ? `Refund ${billingProductLabel} - ${numImages} image${numImages > 1 ? 's' : ''}`
    : `Refund ${billingEngineLabel} - ${numImages} images`;
  const pendingReceipt: PendingReceipt = {
    userId,
    amountCents: pricing.totalCents,
    currency: DISPLAY_CURRENCY,
    description,
    jobId,
    surface: jobSurface,
    billingProductKey,
    snapshot: receiptSnapshot,
    applicationFeeCents: priceOnlyReceipts ? null : applicationFeeCents,
    vendorAccountId,
    stripePaymentIntentId: null,
    stripeChargeId: null,
  };
  const preferredCurrency = trustedQuotedBilling
    ? DISPLAY_CURRENCY_LOWER
    : await getUserPreferredCurrency(userId);
  let shouldEnsurePreferredCurrency =
    !preferredCurrency && walletChargeMode === 'charge' && walletReservation === 'reserve';
  const reserveInitialState = async () => {
    try {
      const initialJobState = await createAtomicInitialImageJob({
        auditPricingSnapshot: pricing,
        userId,
        mode,
        jobId,
        surface: jobSurface,
        billingProductKey,
        description,
        amountCents: pricing.totalCents,
        currency: DISPLAY_CURRENCY,
        pricingSnapshotJson,
        applicationFeeCents: priceOnlyReceipts ? null : applicationFeeCents,
        vendorAccountId,
        engineId: billingEngineId,
        engineLabel: billingEngineLabel,
        durationSec,
        prompt,
        aspectRatio: jobAspectRatio,
        canUpscale: Boolean(engine.upscale4k),
        finalPriceCents: pricing.totalCents,
        costBreakdownJson,
        settingsSnapshotJson,
        visibility,
        indexable,
        preferredCurrency,
        walletReservation,
        walletChargeMode,
        includedPaymentStatus: STORYBOARD_INCLUDED_PAYMENT_STATUS,
      }, { engineId: engine.id, signal: queueSignal });

      if (initialJobState.kind === 'created' && shouldEnsurePreferredCurrency) {
        await ensureUserPreferredCurrency(userId, DISPLAY_CURRENCY_LOWER).catch((error) => {
          console.warn('[images] unable to ensure preferred currency', error);
        });
        shouldEnsurePreferredCurrency = false;
      }
      return initialJobState;
    } catch (error) {
      if (error instanceof ImageGenerationExecutionError) {
        throw error;
      }
      console.error('[images] failed to create provisional image job', error);
      fail(mode, 'job_persist_failed', 'Failed to save job record.', 500);
    }
  };

  return executeAfterInitialJobReservation({
    trustedInitialState: preReservedInitialState,
    reserveInitialState,
    mapExisting: (job) => buildResponseFromExistingJob({
      job, mode, engineId: billingEngineId, engineLabel: billingEngineLabel,
      pricing, resolvedAspectRatio, resolution,
    }),
    submitProvider: async () => {
      let providerMode: string = getResultProviderMode();
      let providerJobId: string | undefined;
      let klingQueueSubmissionStarted = false;

      const directProviderResponse = await executeDirectImageProviderIfAvailable({
        gpt25Payload,
        ...(storyboardOperation.patch ? { storyboardPatch: storyboardOperation.patch } : {}),
        ...(nano21 ?? {}),
        ...(gpt26 ? { outputCompression: gpt26.outputCompression, complexity: gpt26.complexity, background: gpt26.background, customImageSize: gpt26.customImageSize, preparedReferenceUrls: preparedOpenAIReferenceUrls } : {}),
        billingProductKey,
        characterReferenceCount: characterReferences.length,
        combinedImageUrls,
        costBreakdownJson,
        effectivePrompt,
        enableWebSearch,
        engine,
        engineEntry,
        imagePaymentStatus,
        indexable,
        jobId,
        jobSurface,
        limitGenerations,
        maskUrl,
        mode,
        normalizedSeed,
        numImages,
        outputFormat,
        background: gpt26?.background ?? background,
        pendingReceipt,
        priceOnlyReceipts,
        pricing,
        pricingSnapshotJson,
        quality,
        refundDescription,
        resolvedAspectRatio,
        resolution,
        thinkingLevel,
        userId,
        vendorAccountId,
        visibility,
        watermark,
      });
      if (directProviderResponse) {
        return storyboardBillingIdentity
          ? { ...directProviderResponse, engineId: billingEngineId, engineLabel: billingEngineLabel }
          : directProviderResponse;
      }

      try {
        if (isKlingImageV4EngineId(engine.id)) {
          const input = await prepareFalImageInput({
            falModelId: modeConfig.falModelId, effectivePrompt, numImages, mode, combinedImageUrls,
            falAspectRatio, providerImageSize, resolutionEngineParam, normalizedSeed, outputFormat, quality,
            background, maskUrl, enableWebSearch, thinkingLevel, limitGenerations,
          });
          klingQueueSubmissionStarted = true;
          providerMode = 'fal';
          await enqueueKlingImageV4({
            jobId, userId, endpoint: modeConfig.falModelId, input,
            onRequestId(requestId) { providerJobId = requestId; },
          });
          return {
            ok: true, pending: true, jobId, mode, images: [], providerJobId, pricing, paymentStatus: imagePaymentStatus,
            engineId: billingEngineId, engineLabel: billingEngineLabel, aspectRatio: resolvedAspectRatio, resolution,
          } satisfies ImageGenerationResponse;
        }
        const { result, providerJobId: completedProviderJobId, providerMode: completedProviderMode } =
          await executeImageProviderWithLumaAgentsDirectFallback({
          falModelId: modeConfig.falModelId, effectivePrompt, numImages, mode, combinedImageUrls, falAspectRatio,
          providerImageSize, resolutionEngineParam, normalizedSeed, outputFormat, quality, background, maskUrl, enableWebSearch,
          thinkingLevel, limitGenerations, style, engine, engineEntry, jobId, userId, requestId: jobId,
          useLumaDirect:
            isLumaAgentsImageEngineId(engine.id) && lumaAgentsImageDirectEnabled({ isAdmin: isAdminForDirectProvider }),
          onProviderJobId(requestId) { providerJobId = requestId; },
          onProviderMode(nextProviderMode) { providerMode = nextProviderMode; },
        });
        providerMode = completedProviderMode;
        providerJobId = completedProviderJobId ?? providerJobId;

        const images = extractImages(result.data);
        if (!images.length) {
          throw new Error('Fal did not return images');
        }

        const normalizedImages = images.map((image) => ({
          ...image,
          url: normalizeMediaUrl(image.url) ?? image.url,
        }));
        const stableImages = await copyGeneratedImagesToStorage({
          images: normalizedImages, jobId, userId, requireOwnedOutput: true, prepare: prepareImageRenditions,
        });

        const thumbUrls = typeof prepareImageRenditions === 'function' ? stableImages.map(image => image.thumbUrl ?? null) : await createImageThumbnailBatch({
          jobId,
          userId,
          imageUrls: stableImages.map((image) => image.url),
        });
        const normalizedImagesWithThumbs = stableImages.map((image, index) => ({
          ...image,
          thumbUrl: thumbUrls[index] ?? null,
        }));
        const resultDescription = result.data && typeof result.data === 'object'
          ? (result.data as { description?: unknown }).description : null;
        const description = typeof resultDescription === 'string' ? resultDescription : null;
        const providerRequestId = providerJobId ?? parseRequestId(result.data) ?? result.requestId ?? null;
        providerJobId = providerRequestId ?? undefined;

        const { heroThumb } = await persistCompletedImageGeneration({
          billingProductKey,
          characterReferenceCount: characterReferences.length,
          costBreakdownJson,
          description,
          enableWebSearch,
          engineId: engine.id,
          engineLabel: engine.label,
          images: normalizedImagesWithThumbs,
          indexable,
          jobId,
          jobSurface,
          limitGenerations,
          maskUrl,
          mode,
          normalizedSeed,
          numImages,
          outputFormat,
          pricing,
          pricingSnapshotJson,
          paymentStatus: imagePaymentStatus,
          providerJobId: providerJobId ?? null,
          providerMode,
          quality,
          resolvedAspectRatio,
          resolution,
          style,
          thinkingLevel,
          userId,
          vendorAccountId,
          visibility,
        });

        return {
          ok: true,
          jobId,
          mode,
          images: normalizedImagesWithThumbs,
          description,
          requestId: providerJobId ?? result.requestId ?? undefined,
          providerJobId: providerJobId ?? undefined,
          engineId: billingEngineId,
          engineLabel: billingEngineLabel,
          durationMs: undefined,
          pricing,
          paymentStatus: imagePaymentStatus,
          thumbUrl: heroThumb,
          aspectRatio: resolvedAspectRatio,
          resolution,
        } satisfies ImageGenerationResponse;
      } catch (error) {
        console.error('[images] Fal generation failed', error);
        if (klingQueueSubmissionStarted && isAmbiguousImageProviderFailure(error, providerJobId)) {
          await markImageProviderOutcomeAmbiguous(jobId, providerJobId, { providerMode: 'fal', userId });
          return {
            ok: true, pending: true, jobId, mode, images: [], providerJobId, pricing, paymentStatus: imagePaymentStatus,
            engineId: billingEngineId, engineLabel: billingEngineLabel, aspectRatio: resolvedAspectRatio, resolution,
          } satisfies ImageGenerationResponse;
        }
        if (shouldKeepImageProviderOutcomePending({
          walletReservation, hasTrustedQuotedBilling: Boolean(trustedQuotedBilling),
          error, providerJobId,
        })) {
          await markImageProviderOutcomeAmbiguous(jobId, providerJobId);
          fail(
            mode,
            'provider_outcome_ambiguous',
            'Provider acceptance is still being verified.',
            503,
            null,
            {
              engineId: billingEngineId,
              engineLabel: billingEngineLabel,
              jobId,
              providerJobId,
              paymentStatus: imagePaymentStatus,
            },
          );
        }
        const { message, providerBody, providerStatus } = await persistFailedImageGeneration({
          characterReferenceCount: characterReferences.length,
          enableWebSearch,
          engineId: engine.id,
          error,
          falModelId: modeConfig.falModelId,
          jobId,
          limitGenerations,
          maskUrl,
          mode,
          normalizedSeed,
          numImages,
          outputFormat,
          pendingReceipt,
          priceOnlyReceipts,
          pricing,
          refundOnFailure: walletChargeMode === 'charge',
          failedPaymentStatus,
          providerJobId: providerJobId ?? null,
          providerMode,
          quality,
          referenceImageUrls: combinedImageUrls,
          refundDescription,
          resolvedAspectRatio,
          resolution,
          style,
          thinkingLevel,
        });

        fail(mode, 'fal_error', message, 502, { providerStatus, providerBody }, {
          engineId: billingEngineId, engineLabel: billingEngineLabel, jobId,
          paymentStatus: failedPaymentStatus,
        });
      }
    },
  });
}
