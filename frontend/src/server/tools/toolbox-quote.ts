import { requireActiveUpscale } from './upscale-errors';
import { z } from 'zod';
import { toolAssetRefSchema } from '@/lib/toolbox/contract';
import { getUpscaleToolEngine } from '@/config/tools-upscale-engines';
import { getBackgroundRemovalToolEngine } from '@/config/tools-background-removal-engines';
import { clampUpscaleFactor, resolveUpscaleTargetResolution } from '@/lib/tools-upscale';
import { inspectUpscaleImage } from './upscale-image-source';
import { issueRemovalQuote, videoRemovalQuoteKey } from './background-removal-quote';
import { prepareBackgroundImage } from './background-image-source';
import { prepareBackgroundRemoval } from './background-removal-prepare';
import { readToolVideoMetadata } from './toolbox-video-metadata';
import { resolveUpscalePricingContext } from './upscale-pricing-context';
import { resolveBackgroundRemovalPricingContext } from './background-removal-pricing-context';
import { isFinishingToolId } from '@/lib/toolbox/finishing';
import { prepareFinishingTool } from './finishing-prepare';

const number = z.number().finite().nonnegative().nullable().optional();
const url = z.string().url().max(8192).refine(value => /^https?:\/\//i.test(value));
const quoteInput = z.discriminatedUnion('toolId', [
  z.object({ toolId: z.literal('upscale'), mediaType: z.enum(['image', 'video']), mediaUrl: url, engineId: z.string(), mode: z.enum(['factor', 'target']), upscaleFactor: z.number(), targetResolution: z.enum(['720p', '1080p', '1440p', '2160p']), outputFormat: z.string(), imageWidth: number, imageHeight: number }),
  z.object({ toolId: z.literal('background-removal'), videoUrl: url, sourceRef: toolAssetRefSchema.optional(), outputContainerAndCodec: z.string(), backgroundColor: z.string(), preserveAudio: z.boolean(), videoWidth: number, videoHeight: number, durationSec: number, fps: number }),
]);
/** Read-only adapter. Uses the same pricing owners and normalization as execution. */
export async function quoteToolboxRequest(value: unknown, account: string) {
  if (value && typeof value === 'object' && 'toolId' in value && value.toolId === 'background-removal'
    && 'mediaType' in value && value.mediaType === 'image') {
    const { key, pricing } = await prepareBackgroundImage(value, account, {}, 'quote');
    return issueRemovalQuote(key, pricing);
  }
  if (value && typeof value === 'object' && 'toolId' in value && typeof value.toolId === 'string' && isFinishingToolId(value.toolId)) {
    const prepared = await prepareFinishingTool(value, account);
    return { totalCents: prepared.pricing.totalCents, currency: prepared.pricing.currency, released: prepared.released, generative: prepared.profile.generative };
  }
  const input = quoteInput.parse(value);
  if (input.toolId === 'upscale') {
    const engine = getUpscaleToolEngine(input.engineId, input.mediaType);
    requireActiveUpscale(engine, input.engineId);
    const videoMetadata = input.mediaType === 'video' ? await readToolVideoMetadata(input.mediaUrl, account) : null;
    if (input.mediaType === 'video' && !videoMetadata) throw new Error('Unable to read video metadata.');
    const dimensions = input.mediaType === 'image' ? await inspectUpscaleImage(input, account) : {};
    const { pricing, size } = await resolveUpscalePricingContext({
      billingProductKey: engine.billingProductKey, engine, input: { ...input, ...dimensions }, videoMetadata,
      targetResolution: resolveUpscaleTargetResolution(engine, input.targetResolution),
      upscaleFactor: clampUpscaleFactor(engine, input.upscaleFactor),
    });
    return { totalCents: pricing.totalCents, currency: pricing.currency, ...(size ? { upscaleSize: size } : {}) };
  }
  const prepared = await prepareBackgroundRemoval(input, account, 'quote');
  const { outputCodec, videoMetadata } = prepared;
  const engine = getBackgroundRemovalToolEngine();
  const { pricing } = await resolveBackgroundRemovalPricingContext({
    engine, billingProductKey: engine.billingProductKey, outputCodec, videoMetadata,
  });
  return {
    ...issueRemovalQuote(videoRemovalQuoteKey(account, input.videoUrl, prepared), pricing),
    billableSeconds: videoMetadata.durationSec, hasAudio: prepared.sourceHasAudio,
  };
}
