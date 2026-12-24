import { assertKlingImageV4ReferenceCount, isKlingImageV4EngineId, KLING_IMAGE_V4_PROMPT_MAX_CHARS } from '@/lib/image/kling-image-v4';
import { NANO21_ENGINE_ID } from '@/lib/nano-banana-2-1';
import { NANO_BANANA_3_ENGINE_ID, assertNanoBanana3Scenario } from '@/lib/image/nano-banana-3';
import { isGptImage26EngineId } from '@/lib/image/gptImage26';
import { getKlingStoryboardFirstFrameParentJobId, isStoryboardBillingSource, STORYBOARD_EDIT_SOURCE, STORYBOARD_IMAGE_ENGINE_ID, STORYBOARD_SOURCE } from '@/lib/storyboard-pricing';
import { prepareOpenAIImageReferenceContext, type OpenAIStoryboardReferenceScope } from './openai-image-references';
import { OpenAIImageError } from './openai-image-error';
import { extractStorageKeyFromUrl, ownedMediaStorageKeyForUrl } from '@/server/storage';
import { canReadMarketingFile } from '@/server/marketing-media/access';
import { query } from '@/lib/db';
import type {
  CharacterReferenceSelection,
  ImageGenerationMode,
  ImageGenerationRequest,
  ImageGenerationResponse,
} from '@/types/image-generation';
import { formatSupportedImageFormatsLabel, getSupportedImageFormats } from '@/lib/image/formats';
import { getReferenceConstraints } from '@/app/api/images/utils';
import {
  getStoredAssetInfoByUrl,
  isReferenceImageSupported,
  normalizeReferenceImageForEngine,
  type StoredAssetInfo,
} from './image-reference-normalization';
import { ImageGenerationExecutionError } from './image-generation-error';
import {
  buildCharacterReferencePrompt,
  sanitizeCharacterReferences,
} from './image-provider-payload';
import type { ImageEngineEntry } from './image-generation-request-context';
import { normalizeImageGenerationMetadata } from './image-generation-normalization';
import { qualifyKlingImageV4References } from './kling-image-v4-references';
import { resolveStoryboardTemplateReferenceUrls } from './storyboard-template-reference';
import { getNanoBanana3EditorialReference } from './nano-banana-3-reference';

export type ImageGenerationReferenceContext = {
  characterReferences: CharacterReferenceSelection[];
  normalizedImageUrls: string[];
  combinedImageUrls: string[];
  effectivePrompt: string;
  storedAssetInfoByUrl: Map<string, StoredAssetInfo>;
  preparedOpenAIReferenceUrls?: string[];
};

export async function prepareImageGenerationReferences({
  userId,
  body,
  engineEntry,
  mode,
  prompt,
}: {
  userId: string;
  body: Partial<ImageGenerationRequest>;
  engineEntry: ImageEngineEntry;
  mode: ImageGenerationMode;
  prompt: string;
}): Promise<ImageGenerationReferenceContext> {
  const engine = engineEntry.engine;
  const isOpenAI = isGptImage26EngineId(engine.id);
  let openAIStoryboard: OpenAIStoryboardReferenceScope | undefined;
  if (engine.id === STORYBOARD_IMAGE_ENGINE_ID && isStoryboardBillingSource(body.source)) {
    const metadata = normalizeImageGenerationMetadata(body.metadata);
    if (body.source === STORYBOARD_EDIT_SOURCE) openAIStoryboard = {
      role: 'edit', fingerprint: body.storyboardOperation?.kind === 'edit' && Boolean(body.storyboardOperation.panels),
    };
    else if (metadata?.storyboard?.role === 'kling_first_frame') {
      openAIStoryboard = { role: 'kling_first_frame', parentJobId: getKlingStoryboardFirstFrameParentJobId(metadata) };
    } else openAIStoryboard = { role: 'board' };
  }
  const rawImageUrls = Array.isArray(body.imageUrls) ? body.imageUrls : [];
  const submittedImageUrls = rawImageUrls
    .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
    .filter((entry) => entry.length);
  const storyboardTemplateReferences =
    body.source === STORYBOARD_SOURCE && (!isOpenAI || openAIStoryboard?.role === 'board')
      ? await resolveStoryboardTemplateReferenceUrls({
          urls: submittedImageUrls,
          userId,
          firstSlotOnly: Boolean(openAIStoryboard),
        })
      : { urls: submittedImageUrls, storedAssetInfoByUrl: new Map<string, StoredAssetInfo>() };
  const imageUrls = storyboardTemplateReferences.urls;
  let characterReferences = sanitizeCharacterReferences(body.characterReferences);
  const characterReferenceUrls = characterReferences.map((entry) => entry.imageUrl);
  let normalizedImageUrls = imageUrls.filter((url) => !characterReferenceUrls.includes(url));
  let combinedImageUrls = [...characterReferenceUrls, ...normalizedImageUrls];
  if (openAIStoryboard) {
    combinedImageUrls = [...imageUrls, ...characterReferenceUrls.filter(url => !imageUrls.includes(url))];
  }
  const effectivePrompt = buildCharacterReferencePrompt(prompt, characterReferences);
  if (isKlingImageV4EngineId(engine.id)) {
    // The slot order is semantic for @ImageN, including character images.
    combinedImageUrls = [...imageUrls, ...characterReferenceUrls.filter(url => !imageUrls.includes(url))];
    try { assertKlingImageV4ReferenceCount(mode, combinedImageUrls.length); }
    catch (error) { fail(mode, 'invalid_parameter', (error as Error).message, 400); }
    if (effectivePrompt.length > KLING_IMAGE_V4_PROMPT_MAX_CHARS) {
      fail(mode, 'invalid_prompt', 'The combined image prompt exceeds 50,000 characters.', 400);
    }
    const reject = () => fail(mode, 'reference_not_qualified',
      'Use owned PNG, JPEG or WebP originals up to 30 MB, at least 300 px on each side, and with an aspect ratio between 2:5 and 5:2.', 400);
    if (!await qualifyKlingImageV4References(userId, combinedImageUrls)) reject();
    return {
      characterReferences, normalizedImageUrls: combinedImageUrls, combinedImageUrls, effectivePrompt,
      storedAssetInfoByUrl: new Map(),
    };
  }
  if (isOpenAI && effectivePrompt.length > 32000) fail(mode, 'invalid_prompt', 'The combined image prompt exceeds 32000 characters.', 400);

  const invalidImageUrl = combinedImageUrls.find((entry) => !/^https?:\/\//i.test(entry));
  if (invalidImageUrl) {
    fail(
      mode,
      'invalid_image_url',
      'Reference images must be absolute URLs (https://...).',
      400,
      { url: invalidImageUrl },
      {
        engineId: engineEntry.id,
        engineLabel: engineEntry.marketingName,
      }
    );
  }

  // A bucket URL identifies an object; it never authorizes signing that object.
  // Check every engine and character reference before normalization or provider access.
  for (const url of new Set(combinedImageUrls)) {
    const key = extractStorageKeyFromUrl(url);
    if (key && !ownedMediaStorageKeyForUrl({ url, userId })
      && !(key.startsWith('marketing-media/') && await canReadMarketingFile(url, userId))) {
      fail(mode, 'reference_not_owned', 'Reference media is unavailable for this account.', 400);
    }
  }

  const isNanoBanana3 = engine.id === NANO_BANANA_3_ENGINE_ID;
  if (isNanoBanana3) {
    try { assertNanoBanana3Scenario({ mode, referenceImageCount: combinedImageUrls.length, prompt: effectivePrompt }); }
    catch (error) { fail(mode, 'invalid_parameter', (error as Error).message, 400); }
  }
  if ((engine.id === NANO21_ENGINE_ID || isNanoBanana3) && combinedImageUrls.length) {
    const uploads = isNanoBanana3
      ? combinedImageUrls.filter(url => !getNanoBanana3EditorialReference(url))
      : combinedImageUrls;
    if (uploads.some(url => !ownedMediaStorageKeyForUrl({ url, userId }))) {
      fail(mode, 'reference_not_owned', 'Import references into your own library before generation.', 400);
    }
    const owned = uploads.length ? await query<{ url: string }>(
      `SELECT url FROM user_assets WHERE user_id = $1 AND url = ANY($2::text[])
       UNION SELECT url FROM media_assets WHERE user_id = $1 AND url = ANY($2::text[]) AND kind = 'image' AND status = 'ready' AND deleted_at IS NULL`,
      [userId, uploads]) : [];
    if (uploads.some(url => !owned.some(row => row.url === url))) {
      fail(mode, 'reference_not_owned', 'Reference media is unavailable for this account.', 400);
    }
  }
  const supportedReferenceFormats = getSupportedImageFormats(engine);
  // Validate original ownership, MIME and size before any optional format conversion.
  let preparedOpenAIReferenceUrls: string[] | undefined;
  let storedAssetInfoByUrl = new Map<string, StoredAssetInfo>();
  if (isOpenAI) {
    try {
      const prepared = await prepareOpenAIImageReferenceContext({ userId, urls: combinedImageUrls, storyboard: openAIStoryboard });
      preparedOpenAIReferenceUrls = prepared.preparedReferenceUrls;
      if (openAIStoryboard) storedAssetInfoByUrl = prepared.storedAssetInfoByUrl;
    } catch (error) {
      if (openAIStoryboard && error instanceof OpenAIImageError) fail(mode, error.code, error.message, error.status);
      throw error;
    }
  }
  // Storyboard's direct path consumes the verified original supplied above.
  if (!openAIStoryboard && supportedReferenceFormats.length && combinedImageUrls.length) {
    storedAssetInfoByUrl = await getStoredAssetInfoByUrl(userId, combinedImageUrls);
    storyboardTemplateReferences.storedAssetInfoByUrl.forEach((value, key) => {
      storedAssetInfoByUrl.set(key, value);
    });
    const normalizedReferenceByUrl = new Map<string, { url: string; mime: string }>();

    for (const referenceUrl of [...new Set(combinedImageUrls)]) {
      if (isReferenceImageSupported(supportedReferenceFormats, referenceUrl, storedAssetInfoByUrl)) {
        continue;
      }

      try {
        const normalizedReference = await normalizeReferenceImageForEngine({
          userId,
          url: referenceUrl,
          supportedFormats: supportedReferenceFormats,
          engineId: engine.id,
        });
        normalizedReferenceByUrl.set(referenceUrl, normalizedReference);
        storedAssetInfoByUrl.set(normalizedReference.url, { mime: normalizedReference.mime });
      } catch (error) {
        const reason = error instanceof Error && error.message ? error.message : 'Unable to normalize reference image.';
        console.warn('[images] failed to normalize reference image for engine', {
          engineId: engine.id,
          url: referenceUrl,
          reason,
        });
        fail(
          mode,
          'image_normalization_failed',
          'Reference image could not be converted to a format supported by this engine.',
          422,
          { allowed: supportedReferenceFormats, url: referenceUrl, reason },
          {
            engineId: engineEntry.id,
            engineLabel: engineEntry.marketingName,
          }
        );
      }
    }

    if (normalizedReferenceByUrl.size) {
      characterReferences = characterReferences.map((entry) => ({
        ...entry,
        imageUrl: normalizedReferenceByUrl.get(entry.imageUrl)?.url ?? entry.imageUrl,
      }));
      normalizedImageUrls = normalizedImageUrls.map(
        (entry) => normalizedReferenceByUrl.get(entry)?.url ?? entry
      );
      const currentCharacterReferenceUrls = new Set(characterReferences.map((entry) => entry.imageUrl));
      combinedImageUrls = [
        ...characterReferences.map((entry) => entry.imageUrl),
        ...normalizedImageUrls.filter((url) => !currentCharacterReferenceUrls.has(url)),
      ];
    }

    const invalidImageFormatUrl = combinedImageUrls.find(
      (entry) => !isReferenceImageSupported(supportedReferenceFormats, entry, storedAssetInfoByUrl)
    );
    if (invalidImageFormatUrl) {
      fail(
        mode,
        'image_format_invalid',
        `Reference images must use ${formatSupportedImageFormatsLabel(supportedReferenceFormats)}.`,
        400,
        { allowed: supportedReferenceFormats, url: invalidImageFormatUrl },
        {
          engineId: engineEntry.id,
          engineLabel: engineEntry.marketingName,
        }
      );
    }
  }

  const referenceConstraints = getReferenceConstraints(engine, mode);
  if (referenceConstraints.min > 0 && combinedImageUrls.length < referenceConstraints.min) {
    const message =
      referenceConstraints.min === 1
        ? 'At least one reference image is required for this request.'
        : `Provide at least ${referenceConstraints.min} reference images for this request.`;
    fail(mode, 'missing_image_urls', message, 400, { minRequired: referenceConstraints.min }, {
      engineId: engineEntry.id,
      engineLabel: engineEntry.marketingName,
    });
  }
  if (combinedImageUrls.length > referenceConstraints.max) {
    fail(
      mode,
      'too_many_image_urls',
      `You can attach up to ${referenceConstraints.max} reference images.`,
      400,
      { maxAllowed: referenceConstraints.max },
      {
        engineId: engineEntry.id,
        engineLabel: engineEntry.marketingName,
      }
    );
  }

  return {
    characterReferences,
    normalizedImageUrls,
    combinedImageUrls,
    effectivePrompt,
    storedAssetInfoByUrl,
    ...(preparedOpenAIReferenceUrls ? { preparedOpenAIReferenceUrls } : {}),
  };
}

function fail(
  mode: ImageGenerationMode,
  code: string,
  message: string,
  status: number,
  detail?: unknown,
  extras?: Partial<ImageGenerationResponse>
): never {
  throw new ImageGenerationExecutionError(message, { mode, code, status, detail, extras });
}
