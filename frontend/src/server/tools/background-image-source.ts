import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { z } from 'zod';
import { computeBillingProductSnapshot } from '@/lib/billing-products';
import { toolAssetRefSchema, type ToolAssetRef } from '@/lib/toolbox/contract';
import { backgroundImageSettingsSchema } from '@/lib/toolbox/quick-formats';
import { createBoundedMediaDownloader } from '@/server/bounded-media-download';
import { createConversationMediaReadAccess } from '@/server/studio/conversation-media-read-access';
import { resolveStudioMedia } from '@/server/studio/media-resolver';
import { MAX_IMAGE_UPLOAD_BYTES, MAX_IMAGE_UPLOAD_PIXELS } from '@/server/uploads/store-image-upload';
import { BackgroundRemovalToolError } from './background-removal-errors';

export const PHOTO_REMOVAL = {
  engineId: 'bria-image-background-removal-v3',
  productKey: 'background-removal-image-v3',
  label: 'Image background removal',
  model: 'bria/rmbg-3',
} as const;

export const imageRemovalRequest = backgroundImageSettingsSchema.extend({
  toolId: z.literal('background-removal'),
  mediaType: z.literal('image'),
  inputs: z.tuple([toolAssetRefSchema.refine(source => source.kind === 'image')]),
}).strict();

const read = createBoundedMediaDownloader({
  accepted: ['image/jpeg', 'image/png', 'image/webp', 'application/octet-stream'],
  maxBytes: MAX_IMAGE_UPLOAD_BYTES,
});
const defaults = { resolve: resolveStudioMedia, access: createConversationMediaReadAccess, read, price: computeBillingProductSnapshot };
type Inspection = Awaited<ReturnType<typeof inspectImage>>;
const active = new Map<string, { ref: string | null; pending: Promise<Inspection> }>();

/** Resolve an owned original on both calls. No upload, persistence or provider request is made for a quote. */
export async function prepareBackgroundImage(
  value: unknown, userId: string, deps: Partial<typeof defaults> = {}, intent: 'quote' | 'submit' = 'submit',
) {
  const parsed = imageRemovalRequest.safeParse(value);
  if (!parsed.success || !userId) throw invalidSource();
  const { inputs: [input], backgroundColor, outputFormat } = parsed.data;
  // Changing the palette during import can request a second quote while the
  // first inspection is running. Share that read only for the same owned photo.
  const ref = intent === 'quote' ? JSON.stringify(input) : null;
  const running = active.get(userId);
  if (running ? !ref || ref !== running.ref : active.size >= 3) {
    throw new BackgroundRemovalToolError('Retry the image inspection.', { status: 429, code: 'image_busy' });
  }
  const pending = running?.pending ?? inspectImage(input, userId, { ...defaults, ...deps })
    .finally(() => { active.delete(userId); });
  if (!running) active.set(userId, { ref, pending });
  const { bytes, width, height, digest, pricing } = await pending;
  const key = [userId, 'image', input, digest, width, height, outputFormat, backgroundColor];
  return { key, bytes, width, height, pricing, input, backgroundColor, outputFormat };
}

async function inspectImage(input: ToolAssetRef, userId: string, api: typeof defaults) {
  try {
    const source = await api.resolve(userId, input);
    if (source.kind !== 'image' || (source.sizeBytes ?? 0) > MAX_IMAGE_UPLOAD_BYTES) throw invalidSource();
    const { url } = await api.access(userId, source);
    const { bytes } = await api.read({ file_id: source.id, download_url: url });
    const data = await sharp(bytes, { limitInputPixels: MAX_IMAGE_UPLOAD_PIXELS }).metadata();
    if (!data.width || !data.height || (data.pages ?? 1) !== 1 || !['jpeg', 'png', 'webp'].includes(data.format)) throw invalidSource();
    const { width, height } = data.autoOrient ?? data;
    const digest = createHash('sha256').update(bytes).digest('hex');
    const pricing = await api.price({ productKey: PHOTO_REMOVAL.productKey, quantity: 1, engineId: PHOTO_REMOVAL.engineId })
      .catch(() => { throw new BackgroundRemovalToolError('Image price unavailable.', { status: 503, code: 'pricing_error' }); });
    if (!Number.isSafeInteger(pricing.totalCents) || pricing.totalCents < 1) {
      throw new BackgroundRemovalToolError('Image price unavailable.', { status: 503, code: 'pricing_error' });
    }
    const current = await api.resolve(userId, input);
    if (current.id !== source.id || current.url !== source.url || current.kind !== 'image') throw invalidSource();
    return { bytes, width, height, digest, pricing };
  } catch (error) {
    if (error instanceof BackgroundRemovalToolError) throw error;
    throw invalidSource();
  }
}

function invalidSource() {
  return new BackgroundRemovalToolError('Choose an accessible, single JPG, PNG or WebP image.', {
    status: 422, code: 'invalid_background_image',
  });
}
