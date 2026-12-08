import { z } from 'zod';
import records from '@/config/model-cinematic-happywan-editorial.json';
import { isHappyWanEngineId } from '@/lib/happywan';

const reviewPath = '/api/preview-media/happywan/modes/';
const publicReviewPath = 'https://media.maxvideoai.com/editorial/public/model-examples/happywan-modes/';
const mediaUrl = z.string().regex(/^(?:\/api\/preview-media\/happywan\/modes|https:\/\/media\.maxvideoai\.com\/editorial\/public\/model-examples\/happywan-modes)\/[a-f0-9]{64}\.(?:webp|mp4)$/);
const pictureUrl = mediaUrl.regex(/\.webp$/).refine(url => url === url.trim());
const videoUrl = mediaUrl.regex(/\.mp4$/).refine(url => url === url.trim());
const digest = z.string().regex(/^[a-f0-9]{64}$/);
const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const dimensions = { width: z.number().int().positive(), height: z.number().int().positive() };
const picture = z.object({
  url: pictureUrl,
  ...dimensions,
  sha256: digest,
}).strict();
const frame = picture.extend({ id, frameIndex: z.number().int().nonnegative() });
const reviewAsset = z.object({
  id,
  display: picture,
  sourceSha256: digest,
  video: z.object({
    src: videoUrl,
    poster: picture.shape.url,
    ...dimensions,
    durationSeconds: z.number().positive(),
    audio: z.boolean(),
  }).strict().optional(),
  prompt: z.string().refine(value => Boolean(value.trim())).optional(),
}).strict();
const modelReview = z.object({
  create: z.object({ filmId: id, sourceSha256: digest, frames: z.array(frame).min(4).max(6) }).strict().optional(),
  assets: z.array(reviewAsset).default([]),
}).strict();
const schema = z.object({
  models: z.record(z.enum(['happywan', 'happywan-prime']), modelReview),
  previewSizes: z.record(z.string().regex(/^[a-f0-9]{64}\.(?:webp|mp4)$/), z.number().int().positive().max(4_000_000)),
}).strict();

export type CinematicEditorialModelReview = z.infer<typeof modelReview>;

/** Keep each model's editorial placements together and account for every staged file. */
export function parseCinematicEditorialReviewManifest(value: unknown) {
  const parsed = schema.parse(value);
  const referenced = new Set<string>();
  const register = (url: string) => {
    const name = url.slice(reviewPath.length);
    if (!parsed.previewSizes[name]) throw new Error('Editorial review file needs its exact staged size');
    referenced.add(name);
  };
  for (const model of Object.values(parsed.models)) {
    if (!model) continue;
    const frames = model.create?.frames ?? [];
    const pictures = [...frames, ...model.assets.map(asset => asset.display)];
    if (new Set(model.assets.map(asset => asset.id)).size !== model.assets.length ||
      new Set(frames.map(still => still.id)).size !== frames.length ||
      new Set(frames.map(still => still.frameIndex)).size !== frames.length ||
      new Set(pictures.map(still => still.url)).size !== pictures.length) {
      throw new Error('Editorial review records need distinct visual identities');
    }
    for (const still of pictures) {
      if (!still.url.endsWith(`/${still.sha256}.webp`)) throw new Error('Editorial review image hash must match its URL');
    }
    const files = [
      ...pictures.map(picture => picture.url),
      ...model.assets.flatMap(asset => asset.video ? [asset.video.src, asset.video.poster] : []),
    ];
    const stagedFiles = files.filter(url => url.startsWith(reviewPath));
    if (stagedFiles.length && stagedFiles.length !== files.length) {
      throw new Error('An editorial review mixes protected and public media for one model');
    }
    stagedFiles.forEach(register);
  }
  if (referenced.size !== Object.keys(parsed.previewSizes).length) throw new Error('Editorial review sizes must describe reviewed files');
  return parsed;
}

const manifest = parseCinematicEditorialReviewManifest(records);

export function getCinematicEditorialModelReview(modelSlug: string): CinematicEditorialModelReview | undefined {
  return isHappyWanEngineId(modelSlug) ? manifest.models[modelSlug] : undefined;
}

export function canShowCinematicEditorialReview(review: CinematicEditorialModelReview) {
  // The parsed manifest guarantees one access policy for the whole model.
  const firstUrl = review.create?.frames[0]?.url ?? review.assets[0]?.display.url;
  return Boolean(firstUrl && (firstUrl.startsWith(publicReviewPath) || getHappyWanEditorialPreviewKey()));
}

export function getCinematicEditorialPreviewSize(name: string): number | undefined {
  return manifest.previewSizes[name];
}

export function getHappyWanEditorialPreviewKey() {
  const key = process.env.MAXVIDEOAI_HAPPYWAN_MODE_MEDIA_PREVIEW_KEY;
  return process.env.VERCEL_ENV === 'preview' && key && /^[A-Za-z0-9+/]{43}=$/.test(key) ? key : undefined;
}

export function isCinematicPreviewMediaUrl(url: string) {
  return url.startsWith('/api/preview-media/');
}
