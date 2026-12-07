import { z } from 'zod';
import records from '@/config/model-cinematic-happywan-demos.json';

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const mediaUrl = z.string().regex(/^(?:\/api\/preview-media\/happywan\/modes|https:\/\/media\.maxvideoai\.com\/editorial\/public\/model-examples\/happywan-modes)\/[a-f0-9]{64}\.(?:webp|mp4|m4a)$/);
const dimensions = { width: z.number().int().positive(), height: z.number().int().positive() };
const base = { src: mediaUrl, originalSha256: digest };
const asset = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('image'), ...base, ...dimensions }),
  z.object({ kind: z.literal('video'), ...base, ...dimensions, poster: mediaUrl, audio: z.boolean(), durationSeconds: z.number().positive() }),
  z.object({ kind: z.literal('audio'), ...base, durationSeconds: z.number().positive() }),
]);
const schema = z.object({
  assets: z.record(asset),
  models: z.record(z.record(z.object({ sources: z.array(z.string()).min(1).max(3), result: z.string(), prompt: z.string().min(1) }))),
  previewSizes: z.record(z.number().int().positive().max(2_000_000)),
});
const data = schema.parse(records);

export function getCapabilityDemoMedia(modelSlug: string, capabilityId: string) {
  const demo = data.models[modelSlug]?.[capabilityId];
  if (!demo) return undefined;
  const result = data.assets[demo.result];
  const sources = demo.sources.map(id => {
    const source = data.assets[id];
    if (!source) throw new Error(`Missing model workflow source: ${modelSlug}/${capabilityId}/${id}`);
    return source;
  });
  if (result?.kind !== 'video') throw new Error(`Missing model workflow result: ${modelSlug}/${capabilityId}`);
  return { sources, result, prompt: demo.prompt };
}

export type CapabilityDemoAsset = z.infer<typeof asset>;
