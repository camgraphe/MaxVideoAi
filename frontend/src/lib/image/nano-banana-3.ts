import type { AspectRatio } from '@/types/engines';

export const NANO_BANANA_3_ENGINE_ID = 'nano-banana-3';
export const NANO_BANANA_3_MODEL_ID = 'gemini-nano-banana-3';
export const NANO_BANANA_3_RESOLUTIONS = ['1k', '2k', '4k'] as const;
export const NANO_BANANA_3_ASPECT_RATIOS = [
  '1:1', '3:2', '2:3', '4:3', '3:4', '4:5', '5:4', '16:9', '9:16', '21:9', '4:1', '1:4', '8:1', '1:8',
] as const satisfies readonly AspectRatio[];
export const NANO_BANANA_3_MAX_REFERENCES = 14;
export const NANO_BANANA_3_MAX_REFERENCE_BYTES = 7_000_000;
export const NANO_BANANA_3_REFERENCE_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'] as const;
export const NANO_BANANA_3_MAX_OUTPUT_TOKENS = 65_536;
export const NANO_BANANA_3_THINKING_LEVELS = ['minimal', 'medium', 'high'] as const;
export const NANO_BANANA_3_BACKGROUNDS = ['opaque', 'transparent'] as const;

export function normalizeNanoBanana3Settings(input: {
  resolution?: unknown;
  thinkingLevel?: unknown;
  background?: unknown;
  outputFormat?: unknown;
}) {
  const resolution = typeof input.resolution === 'string' ? input.resolution.toLowerCase() : input.resolution ?? '1k';
  const imageSize = NANO_BANANA_3_RESOLUTIONS.find(size => size === resolution);
  if (!imageSize) throw new Error('Unsupported Nano Banana 3 resolution.');

  const level = typeof input.thinkingLevel === 'string' ? input.thinkingLevel.toLowerCase() : input.thinkingLevel ?? 'medium';
  const thinkingLevel = NANO_BANANA_3_THINKING_LEVELS.find(choice => choice === level);
  if (!thinkingLevel) throw new Error('Unsupported Nano Banana 3 thinking level.');

  const background = NANO_BANANA_3_BACKGROUNDS.find(choice => choice === (input.background ?? 'opaque'));
  if (!background) throw new Error('Unsupported Nano Banana 3 background.');
  const outputFormat = background === 'transparent' ? 'png' : 'jpeg';
  if (input.outputFormat != null && input.outputFormat !== outputFormat) {
    throw new Error('Nano Banana 3 uses PNG for transparent backgrounds and JPEG for opaque backgrounds.');
  }
  return { resolution: imageSize, thinkingLevel, background, outputFormat } as const;
}

export function assertNanoBanana3Scenario(input: {
  mode?: string;
  outputCount?: number;
  referenceImageCount?: number;
  aspectRatio?: string | null;
  prompt?: string;
}) {
  const count = input.referenceImageCount ?? 0;
  if (!Number.isSafeInteger(count) || count > NANO_BANANA_3_MAX_REFERENCES ||
    (input.mode === 't2i' ? count !== 0 : input.mode !== 'i2i' || count < 1)) {
    throw new Error('Nano Banana 3 edits require one to fourteen image references.');
  }
  if ((input.outputCount ?? 1) !== 1) throw new Error('Nano Banana 3 supports one image per request.');
  if (input.aspectRatio && !NANO_BANANA_3_ASPECT_RATIOS.some(ratio => ratio === input.aspectRatio)) {
    throw new Error('Unsupported Nano Banana 3 aspect ratio.');
  }
  if (input.prompt && input.prompt.length > 12_000) throw new Error('Nano Banana 3 prompts are limited to 12,000 characters.');
}

export function assertNanoBanana3UnsupportedFields(input: Record<string, unknown>) {
  for (const key of [
    'imageSize', 'customImageSize', 'seed', 'temperature', 'topP', 'topK', 'logprobs', 'responseLogprobs',
    'thinkingBudget', 'maxOutputTokens', 'maskUrl', 'outputCompression', 'quality', 'style', 'limitGenerations',
    'conversation', 'contents', 'tools', 'enableWebSearch', 'enableImageSearch', 'systemInstruction',
  ]) {
    const value = input[key];
    if (value != null && value !== false && value !== '') {
      throw new Error(`Unsupported Nano Banana 3 field: ${key}.`);
    }
  }
}
