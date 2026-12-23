import { z } from 'zod';
import { formatGptImage2SizeKey, getGptImage2PresetSize, isGptImage25EngineId, parseGptImage2SizeKey,
  validateGptImage2CustomImageSize, type GptImage2ImageSize } from '@/lib/image/gptImage2';
import { createSignedDownloadUrl, extractMediaReadKey, ownedMediaStorageKeyForUrl } from '@/server/storage-read';
import type { EngineCaps } from '@/types/engines';
import type { ImageGenerationMode } from '@/types/image-generation';
import { ImageGenerationExecutionError } from './image-generation-error';
import { directOpenAIImageModel } from './openai-image-model';
import type { OpenAIImagePayload } from './openai-image-payload';

type Request = {
  userId: string; engine: Pick<EngineCaps, 'id' | 'providerMeta'>; mode: ImageGenerationMode;
  prompt: string; numImages: number; resolution: string; customImageSize?: GptImage2ImageSize | null;
  quality: string | null; outputFormat: string | null; background: string | null;
  referenceUrls: string[]; maskUrl: string | null;
};

const controls = z.object({
  prompt: z.string().trim().min(1).max(32000),
  numImages: z.number().int().min(1).max(4),
  quality: z.enum(['low', 'medium', 'high', 'xhigh', 'max']),
  outputFormat: z.enum(['png', 'jpeg', 'webp']),
  background: z.enum(['auto', 'opaque', 'transparent']),
});

export function gpt25NeedsFullHDDelivery(resolution: string) {
  return resolution === '1920x1080' || resolution === 'landscape_16_9';
}

function providerSize(input: Request): string | null {
  const {resolution, customImageSize, mode} = input;
  if (resolution === 'auto') return mode === 'i2i' ? 'auto' : null;
  // 1080 is not divisible by 16. Keep the whole frame and resize after durable receipt.
  if (gpt25NeedsFullHDDelivery(resolution)) return '2048x1152';
  if (resolution === 'portrait_16_9') return '864x1536';
  const pixels = resolution === 'custom' ? customImageSize :
    getGptImage2PresetSize(resolution) ?? parseGptImage2SizeKey(resolution);
  const checked = validateGptImage2CustomImageSize(pixels);
  return checked.ok ? formatGptImage2SizeKey(checked.size) : null;
}

/** Preserve the public HTTPS input contract. Only sign objects owned by this user.
 * The returned URLs are for the single outbound POST and must never enter a receipt. */
export async function prepareGpt25Payload(input: Request, deps = {
  readKey: extractMediaReadKey, ownedKey: ownedMediaStorageKeyForUrl, sign: createSignedDownloadUrl,
}): Promise<OpenAIImagePayload> {
  const invalid = () => new ImageGenerationExecutionError('Invalid GPT Image 2.5 request or reference.', {
    code: 'invalid_parameter', status: 400, mode: input.mode,
  });
  const model = directOpenAIImageModel(input.engine);
  const size = providerSize(input);
  const parsed = controls.safeParse({ ...input, quality: input.quality ?? 'high',
    outputFormat: input.outputFormat ?? 'png', background: input.background ?? 'auto' });
  const edit = input.mode === 'i2i';
  if (!model || !isGptImage25EngineId(input.engine.id) || !size || !parsed.success
    || (edit ? input.referenceUrls.length < 1 || input.referenceUrls.length > 16
      : input.mode !== 't2i' || input.referenceUrls.length || input.maskUrl)
    || (parsed.data.background === 'transparent' && parsed.data.outputFormat === 'jpeg')) throw invalid();
  const {prompt, numImages, quality, outputFormat, background} = parsed.data;
  const image = async (url: string) => {
    let parsedUrl: URL;
    try { parsedUrl = new URL(url); } catch { throw invalid(); }
    if (parsedUrl.protocol !== 'https:' || parsedUrl.username || parsedUrl.password) throw invalid();
    const key = deps.readKey(url);
    if (!key) return { image_url: url };
    if (deps.ownedKey({ url, userId: input.userId }) !== key) throw invalid();
    return { image_url: await deps.sign(key, { expiresInSeconds: 3600 }) };
  };
  return { model, size, prompt, quality, background, output_format: outputFormat, n: numImages,
    ...(edit ? { images: await Promise.all(input.referenceUrls.map(image)) } : {}),
    ...(input.maskUrl ? { mask: await image(input.maskUrl) } : {}) };
}
