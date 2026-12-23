import type { ExampleGalleryVideo } from '@/components/examples/examples-gallery-types';
import { z } from 'zod';
import records from '@/config/model-cinematic-happywan-demos.json';
import { findReviewedFilm } from '@/server/seedance-26/reviewed-films';
import { isSeedance26EngineId } from '@/lib/seedance-model-variants';
import { MAGI_2_ID } from '@/lib/magi-2';
import { getHappyWanEditorialPreviewKey, isCinematicPreviewMediaUrl } from './model-page-cinematic-editorial-review';
import { getMagi2CapabilityDemo } from './model-page-magi-2-films';
import { KLING_V45_ID } from '@/config/fal-engines/kling-v4-5-preview';
import { klingCapabilityFilm } from './model-page-kling-v45-films';

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const mediaUrl = z.string().regex(/^(?:\/api\/preview-media\/happywan\/modes|https:\/\/media\.maxvideoai\.com\/editorial\/public\/model-examples\/happywan-modes)\/[a-f0-9]{64}\.(?:webp|mp4|m4a)$/);
const dimensions = { width: z.number().int().positive(), height: z.number().int().positive() };
const filmstrip = z.array(z.object({ url: mediaUrl.regex(/\.webp$/), ...dimensions })).length(3)
  .refine(frames => new Set(frames.map(frame => frame.url)).size === 3, 'Each filmstrip frame needs a distinct image');
const base = { src: mediaUrl, originalSha256: digest };
const asset = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('image'), ...base, ...dimensions }),
  z.object({ kind: z.literal('video'), ...base, ...dimensions, poster: mediaUrl, audio: z.boolean(), durationSeconds: z.number().positive(),
    displayFormat: z.string().optional(),
    filmstrip: filmstrip.optional() }),
  z.object({ kind: z.literal('audio'), ...base, durationSeconds: z.number().positive() }),
]);
const schema = z.object({
  assets: z.record(asset),
  models: z.record(z.record(z.object({ sources: z.array(z.string()).min(1).max(3), result: z.string(), prompt: z.string().min(1),
    reviewed: z.boolean().default(false) }))),
  previewSizes: z.record(z.number().int().positive().max(4_000_000)),
});
const data = schema.parse(records);

const seen = new Set<string>();
for (const demos of Object.values(data.models)) {
  for (const demo of Object.values(demos)) {
    if (!demo.reviewed) continue;
    for (const id of [...demo.sources, demo.result]) {
      const record = data.assets[id];
      if (!record || seen.has(record.originalSha256)) throw new Error('Each mode demonstration needs its own original media');
      seen.add(record.originalSha256);
    }
  }
}

export function getCapabilityDemoMedia(modelSlug: string, capabilityId: string, publicGallery: readonly ExampleGalleryVideo[] = []) {
  if (isSeedance26EngineId(modelSlug)) {
    const found = findReviewedFilm(modelSlug, capabilityId, publicGallery);
    return found ? { ...found.demo, jobId: found.film.jobId } : null;
  }
  if (modelSlug === MAGI_2_ID) return getMagi2CapabilityDemo(capabilityId, publicGallery);
  if (modelSlug === KLING_V45_ID) return klingCapabilityFilm(capabilityId, publicGallery);
  const demo = data.models[modelSlug]?.[capabilityId];
  if (!demo) return undefined;
  // Keep the mode's authored copy and actions while its reviewed media is pending.
  if (!demo.reviewed) return null;
  const result = data.assets[demo.result];
  const sources = demo.sources.map(id => {
    const source = data.assets[id];
    if (!source) throw new Error(`Missing model workflow source: ${modelSlug}/${capabilityId}/${id}`);
    return source;
  });
  if (result?.kind !== 'video') throw new Error(`Missing model workflow result: ${modelSlug}/${capabilityId}`);
  const protectedMedia = [result, ...sources].some(record => isCinematicPreviewMediaUrl(record.src)
    || (record.kind === 'video' && [record.poster, ...(record.filmstrip?.map(frame => frame.url) ?? [])].some(isCinematicPreviewMediaUrl)));
  if (protectedMedia && !getHappyWanEditorialPreviewKey()) return null;
  const [source] = sources;
  if (capabilityId === 'extend' && (source?.kind !== 'video' || !source.filmstrip || !result.filmstrip)) {
    throw new Error(`Missing continuation filmstrip frames: ${modelSlug}/${capabilityId}`);
  }
  return { sources, result, prompt: demo.prompt };
}

export type CapabilityDemoAsset = z.infer<typeof asset>;
