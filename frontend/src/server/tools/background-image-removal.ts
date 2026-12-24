import { receiptsPriceOnlyEnabled } from '@/lib/env';
import { getFalClient } from '@/lib/fal-client';
import type { BackgroundImageResponse } from '@/types/tools-background-removal';
import type { AcceptedToolQuote } from '@/lib/toolbox/quote';
import { createBoundedMediaDownloader } from '@/server/bounded-media-download';
import { prepareImageRenditions } from '@/server/image-renditions';
import { isStorageConfigured, recordUserAsset, uploadImageToStorage } from '@/server/storage';
import { PHOTO_REMOVAL, prepareBackgroundImage } from './background-image-source';
import { applyBackgroundMask, prepareMaskInput } from './background-image-mask';
import { completeBackgroundRemoval } from './background-removal-complete';
import { BackgroundRemovalToolError } from './background-removal-errors';
import { insertBackgroundRemovalToolEvent, recordBackgroundRemovalRefundReceipt, reserveRemoval } from './background-removal-job-persistence';
import { requireRemovalQuote } from './background-removal-quote';
import { BACKGROUND_REMOVAL_SURFACE, BACKGROUND_REMOVAL_TOOL_EVENT_NAME, extractBackgroundRemovalActualCostUsd } from './background-removal-request-utils';

const readMask = createBoundedMediaDownloader({
  accepted: ['image/png', 'application/octet-stream'], maxBytes: 64 * 1024 * 1024,
});

async function requestMask(original: Buffer, enqueue: (id: string) => void) {
  const client = getFalClient();
  const imageUrl = original.length <= 4 * 1024 * 1024
    ? 'data:image/png;base64,' + original.toString('base64')
    : await client.storage.upload(new File([new Uint8Array(original)], 'source.png', { type: 'image/png' }));
  const result = await client.subscribe(PHOTO_REMOVAL.model, {
    input: { image_url: imageUrl }, mode: 'polling', onEnqueue: enqueue,
  });
  const image = (result.data as { image?: { url?: string } }).image;
  if (!image?.url) throw new Error('Missing cutout.');
  const { bytes } = await readMask({ file_id: 'photo-cutout', download_url: image.url });
  return { bytes, requestId: result.requestId, cost: extractBackgroundRemovalActualCostUsd(result.data) };
}

async function saveImage(data: Buffer, userId: string, jobId: string, providerJobId: string | null) {
  const mimeType = 'image/png' as const;
  const upload = await uploadImageToStorage({ data, userId, mime: mimeType, prefix: 'background-removal', fileName: 'cutout.png' });
  const display = await prepareImageRenditions({ data, imageUrl: upload.url, jobId, userId, index: 0 });
  await recordUserAsset({
    userId, url: upload.url, mime: mimeType, width: upload.width, height: upload.height, size: upload.size,
    source: BACKGROUND_REMOVAL_SURFACE, metadata: { ...display, jobId, providerJobId, tool: BACKGROUND_REMOVAL_SURFACE, engineId: PHOTO_REMOVAL.engineId },
  });
  return { url: upload.url, mimeType, ...display };
}

const defaults = {
  prepare: prepareBackgroundImage, storage: isStorageConfigured, reserve: reserveRemoval, mask: requestMask, save: saveImage,
  complete: completeBackgroundRemoval, refund: recordBackgroundRemovalRefundReceipt, log: insertBackgroundRemovalToolEvent,
};

export async function runBackgroundImage(userId: string, value: unknown, accepted: AcceptedToolQuote | undefined, deps: Partial<typeof defaults> = {}): Promise<BackgroundImageResponse> {
  const api = { ...defaults, ...deps };
  const { key, bytes, width, height, pricing, input, outputFormat, backgroundColor } = await api.prepare(value, userId);
  const quoteId = requireRemovalQuote(accepted, key, pricing);
  if (!api.storage()) throw new BackgroundRemovalToolError('Image storage unavailable.', { status: 503, code: 'storage_unavailable' });
  const original = await prepareMaskInput(bytes).catch(() => {
    throw new BackgroundRemovalToolError('Choose a readable PNG, JPG or WebP.', { status: 422, code: 'invalid_background_image' });
  });
  const jobId = 'tool_background_removal_' + quoteId;
  const { engineId, label, productKey } = PHOTO_REMOVAL;
  const priceOnly = receiptsPriceOnlyEnabled();
  const settings = { tool: BACKGROUND_REMOVAL_SURFACE, mediaType: 'image', input, outputFormat, backgroundColor, width, height };
  const receipt = await api.reserve({
    userId, jobId, billingProductKey: productKey, pricing, priceOnly, engineId, engineLabel: label,
    durationSec: 0, description: label, promptSummary: label + ' · PNG · ' + backgroundColor, settings,
  });
  let providerJobId: string | null = null;
  const start = Date.now();
  const log = (status: 'success' | 'error') => api.log({
    jobId, engineId, providerJobId,
    payload: { event: BACKGROUND_REMOVAL_TOOL_EVENT_NAME, status, userId, mediaType: 'image',
      pricing: { billingProductKey: productKey, totalCents: pricing.totalCents, currency: pricing.currency }, latencyMs: Date.now() - start },
  });
  try {
    const mask = await api.mask(original, id => { providerJobId = id; });
    providerJobId = mask.requestId ?? providerJobId;
    const png = await applyBackgroundMask(original, mask.bytes, backgroundColor);
    const saved = await api.save(png, userId, jobId, providerJobId);
    const output = { ...saved, width, height };
    const ids = await api.complete({ userId, jobId, providerJobId, output, providerCostUsd: mask.cost, metadata: { outputFormat, backgroundColor } });
    await log('success');
    return { ok: true, mediaType: 'image', jobId, output: { ...output, ...ids }, pricing: { totalCents: pricing.totalCents, currency: pricing.currency } };
  } catch {
    const message = 'Image background removal could not be completed.';
    await api.refund(receipt, 'Refund image background removal', priceOnly, { message, providerJobId });
    await log('error');
    throw new BackgroundRemovalToolError(message, { status: 502, code: 'background_image_failed' });
  }
}
