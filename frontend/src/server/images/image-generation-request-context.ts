import { assertKlingImageV4OutputCount, isKlingImageV4EngineId, KLING_IMAGE_V4_PROMPT_MAX_CHARS } from '@/lib/image/kling-image-v4';
import { NANO21_ENGINE_ID, assertNano21UnsupportedFields } from '@/lib/nano-banana-2-1';
import {
  NANO_BANANA_3_ENGINE_ID, assertNanoBanana3Scenario, assertNanoBanana3UnsupportedFields, normalizeNanoBanana3Settings,
} from '@/lib/image/nano-banana-3';
import { isGptImage26EngineId, normalizeGptImage26Settings } from '@/lib/image/gptImage26';
import { listFalEngines, type FalEngineEntry } from '@/config/falEngines';
import type {
  ImageGenerationMode,
  ImageGenerationRequest,
  ImageGenerationResponse,
} from '@/types/image-generation';
import {
  clampRequestedImageCount,
  resolveRequestedAspectRatio,
} from '@/app/api/images/utils';
import { ImageGenerationExecutionError } from './image-generation-error';

export type ImageEngineEntry = FalEngineEntry;

export type ImageGenerationRequestContext = {
  engineEntry: ImageEngineEntry;
  engine: ImageEngineEntry['engine'];
  mode: ImageGenerationMode;
  modeConfig: ImageEngineEntry['modes'][number];
  resolvedAspectRatio: string | null;
  prompt: string;
  numImages: number;
  durationSec: number;
};

const IMAGE_ENGINE_REGISTRY = listFalEngines().filter((entry) => (entry.category ?? 'video') === 'image');
const IMAGE_ENGINE_MAP = new Map(IMAGE_ENGINE_REGISTRY.map((entry) => [entry.id, entry]));
const DEFAULT_IMAGE_ENGINE_ID = IMAGE_ENGINE_REGISTRY[0]?.id ?? null;

export function resolveImageGenerationRequestContext(
  body: Partial<ImageGenerationRequest>
): ImageGenerationRequestContext {
  const engineEntry = getImageEngine(body.engineId);
  if (!engineEntry) {
    fail('t2i', 'engine_unavailable', 'Image engine unavailable.', 503);
  }

  const engine = engineEntry.engine;
  const fallbackMode = (engineEntry.modes[0]?.mode as ImageGenerationMode | undefined) ?? 't2i';
  const mode = normalizeMode(body.mode, fallbackMode);
  if (isGptImage26EngineId(engineEntry.id)) {
    if (!engineEntry.surfaces.app.enabled) fail(mode, 'engine_unavailable', 'Image engine unavailable.', 503);
    try { normalizeGptImage26Settings(body); }
    catch { fail(mode, 'invalid_parameter', 'Unsupported GPT Image 2.6 setting.', 400); }
  }
  if (engineEntry.id === NANO21_ENGINE_ID) {
    if (!engineEntry.surfaces.app.enabled) fail(mode,'engine_unavailable','Image engine unavailable.',503);
    try { assertNano21UnsupportedFields(body as unknown as Record<string, unknown>); }
    catch (error) { fail(mode, 'invalid_parameter', error instanceof Error ? error.message : 'Unsupported image setting.', 400); }
  }
  if (engineEntry.id === NANO_BANANA_3_ENGINE_ID) {
    if (!engineEntry.surfaces.app.enabled) fail(mode, 'engine_unavailable', 'Image engine unavailable.', 503);
    try {
      assertNanoBanana3UnsupportedFields(body);
      normalizeNanoBanana3Settings(body);
      assertNanoBanana3Scenario({
        mode, prompt: body.prompt, outputCount: body.numImages, aspectRatio: body.aspectRatio,
        referenceImageCount: (body.imageUrls?.length ?? 0) + (body.characterReferences?.length ?? 0),
      });
    } catch (error) {
      fail(mode, 'invalid_parameter', error instanceof Error ? error.message : 'Unsupported Nano Banana 3 scenario.', 400);
    }
  }
  const modeConfig = engineEntry.modes.find((entry) => entry.mode === mode);
  if (!modeConfig?.falModelId) {
    fail(mode, 'mode_unsupported', 'Selected engine does not support this mode.', 400, null, {
      engineId: engineEntry.id,
      engineLabel: engineEntry.marketingName,
    });
  }

  const aspectRatioResult = resolveRequestedAspectRatio(
    engine,
    mode,
    typeof body.aspectRatio === 'string' ? body.aspectRatio : null
  );
  if (!aspectRatioResult.ok) {
    fail(
      mode,
      'aspect_ratio_invalid',
      'Selected aspect ratio is not available for this engine.',
      400,
      { allowed: aspectRatioResult.allowed },
      {
        engineId: engineEntry.id,
        engineLabel: engineEntry.marketingName,
      }
    );
  }

  const prompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
  if (!prompt.length) {
    fail(mode, 'invalid_prompt', 'Prompt is required.', 400, null, {
      engineId: engineEntry.id,
      engineLabel: engineEntry.marketingName,
    });
  }

  if (isKlingImageV4EngineId(engine.id)) {
    if (!engineEntry.surfaces.app.enabled) fail(mode, 'engine_unavailable', 'Image engine unavailable.', 503);
    if (prompt.length > KLING_IMAGE_V4_PROMPT_MAX_CHARS) fail(mode, 'invalid_prompt', 'Prompt exceeds 50,000 characters.', 400);
    try { assertKlingImageV4OutputCount(body.numImages === undefined ? 1 : body.numImages); }
    catch (error) { fail(mode, 'invalid_parameter', (error as Error).message, 400); }
  }

  const requestedImages =
    typeof body.numImages === 'number' && Number.isFinite(body.numImages) ? Math.round(body.numImages) : 1;
  const numImages = clampRequestedImageCount(engine, mode, requestedImages);

  return {
    engineEntry,
    engine,
    mode,
    modeConfig,
    resolvedAspectRatio: aspectRatioResult.value || null,
    prompt,
    numImages,
    durationSec: numImages,
  };
}

function getImageEngine(engineId?: string | null): ImageEngineEntry | null {
  if (engineId) return IMAGE_ENGINE_MAP.get(engineId) ?? null;
  if (DEFAULT_IMAGE_ENGINE_ID && IMAGE_ENGINE_MAP.has(DEFAULT_IMAGE_ENGINE_ID)) {
    return IMAGE_ENGINE_MAP.get(DEFAULT_IMAGE_ENGINE_ID) ?? null;
  }
  return null;
}

function normalizeMode(value: unknown, fallback: ImageGenerationMode = 't2i'): ImageGenerationMode {
  if (value === 't2i' || value === 'i2i') return value;
  if (value === 'generate') return 't2i';
  if (value === 'edit') return 'i2i';
  return fallback;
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
