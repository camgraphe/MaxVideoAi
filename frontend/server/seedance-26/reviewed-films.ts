import { createHash } from 'node:crypto';
import edition from '../../../docs/model-launch/seedance-2-6/cinema.json';
import { z } from 'zod';
import records from '@/config/seedance-26-reviewed-films.json';
import { seedanceOutputDimensions } from '@/lib/seedance-output-dimensions';
import type { ExampleGalleryVideo } from '@/components/examples/examples-gallery-types';

const sha = z.string().regex(/^[a-f0-9]{64}$/);
const still = z.object({
  sha256: sha, width: z.number().int().positive(), height: z.number().int().positive(),
  ext: z.enum(['jpg', 'png', 'webp', 'avif', 'jpeg']),
}).strict();
const label = z.string().trim().min(1).max(200);
export const reviewedFilm = z.object({
  engineId: z.enum(['seedance-2-6', 'seedance-2-6-flash']),
  slot: z.enum(['hero', 'prompt', 'create', 'image', 'frames', 'references', 'modify', 'extend']),
  sourceSha256: sha.optional(),
  jobId: z.string().regex(/^[a-zA-Z0-9_-]{4,128}$/),
  copyId: z.string().uuid(), sha256: sha, poster: still,
  prompt: z.string().trim().min(1),
  mode: z.enum(['t2v', 'i2v', 'ref2v', 'v2v', 'extend']), durationSec: z.number().int().min(4).max(30),
  resolution: z.enum(['720p', '1080p', '4k']), aspectRatio: z.enum(['16:9', '9:16']),
  audio: z.boolean(), inputs: z.array(still).max(4),
  titles: z.object({ en: label, fr: label, es: label }).strict().optional(),
  reviewed: z.literal(true),
}).strict().refine(film => {
  const source = film.slot === 'references' || film.slot === 'modify' || film.slot === 'extend';
  // Expanded reference sets are specific to these two reviewed originals. A reordered
  // image, a different take or a gallery-only film cannot acquire either placement.
  const selected = Object.values(edition).find(item => item.sha256 === film.sha256);
  if (selected || film.slot === 'prompt' || film.inputs.length > 2) {
    return selected && selected.slot === film.slot && film.engineId === 'seedance-2-6'
      && film.mode === 'ref2v' && !film.sourceSha256 && film.audio && film.resolution === '720p'
      && film.aspectRatio === '16:9' && film.durationSec === selected.durationSec
      && createHash('sha256').update(film.prompt).digest('hex') === selected.promptSha256
      && film.inputs.length === selected.stills.length
      && film.inputs.every((image, index) => image.sha256 === selected.stills[index])
      && (film.slot !== 'hero' || !!film.titles);
  }
  const guidedHero = film.slot === 'hero' && film.mode === 'ref2v';
  if (guidedHero && !film.inputs.length) return false;
  const count = guidedHero ? film.inputs.length : film.slot === 'references' ? (film.engineId === 'seedance-2-6' ? 2 : 1)
    : film.slot === 'image' ? 1 : film.slot === 'frames' ? 2 : 0;
  const mode = { create: 't2v', hero: guidedHero ? 'ref2v' : 't2v', image: 'i2v', frames: 'i2v',
    references: 'ref2v', modify: 'v2v', extend: 'extend' }[film.slot];
  return source === Boolean(film.sourceSha256) && film.sourceSha256 !== film.sha256
    && new Set(film.inputs.map(item => item.sha256)).size === count && film.inputs.length === count && film.mode === mode &&
    (film.slot !== 'hero' || (!!film.titles && film.aspectRatio === '16:9')) &&
    Boolean(seedanceOutputDimensions(film.engineId, film.resolution, film.aspectRatio));
}, 'The approved mode, image roles, aspect and output dimensions must match');

export type ReviewedFilm = z.infer<typeof reviewedFilm>;

/** Compare the actual original and any ordered stills with the reviewed parent.
 * A private, re-encoded or other-model clip can never stand in for our source. */
export function reviewedSource(film: ReviewedFilm, rows: readonly ReviewedFilm[]) {
  if (!film.sourceSha256) return undefined;
  const slot = film.slot === 'references' ? (film.engineId === 'seedance-2-6' ? 'frames' : 'image') : 'create';
  return rows.find(parent => parent.engineId === film.engineId && parent.slot === slot &&
    parent.sha256 === film.sourceSha256 && parent.aspectRatio === film.aspectRatio &&
    (film.slot !== 'modify' || parent.durationSec === film.durationSec) &&
    film.inputs.every((item, index) => parent.inputs[index]?.sha256 === item.sha256));
}

export const filmRegistry = z.array(reviewedFilm).refine(rows =>
  rows.every(row => !row.sourceSha256 || reviewedSource(row, rows)) &&
  new Set(rows.map(f => f.engineId + '/' + f.slot)).size === rows.length &&
  new Set(rows.map(f => f.jobId)).size === rows.length &&
  new Set(rows.map(f => f.sha256)).size === rows.length, 'One reviewed original per slot');
export const approved = filmRegistry.parse(records);

export const workshopChapters = edition['the-drowned-heir'].chapters;
export const displayId = (film: ReviewedFilm) => film.engineId + '-hero';
export const marketingUrl = (copyId: string, file: { sha256: string; ext: string }) =>
  'https://media.maxvideoai.com/marketing-media/' + copyId + '/' + file.sha256 + '.' + file.ext;
export function isMarketingCopy(url: string | null | undefined, expected: string) {
  return url === expected || url === expected.replace('media.maxvideoai.com', 'videohub-uploads-us.s3.amazonaws.com');
}

function liveResult(film: ReviewedFilm, cards: readonly ExampleGalleryVideo[]) {
  const model = film.engineId;
  const card = cards.find(c => c.id === film.jobId && c.engineIconId === model);
  if (!card?.videoUrl || !card.rawPosterUrl || card.promptFull !== film.prompt || card.hasAudio !== film.audio
      || card.durationSec !== film.durationSec || card.aspectRatio !== film.aspectRatio || card.generationMode !== film.mode
      || !isMarketingCopy(card.videoUrl, marketingUrl(film.copyId, { ...film, ext: 'mp4' }))
      || !isMarketingCopy(card.rawPosterUrl, marketingUrl(film.copyId, film.poster))) return null;
  const size = seedanceOutputDimensions(film.engineId, film.resolution, film.aspectRatio);
  if (!size) return null;
  const result = {
    kind: 'video' as const, src: card.videoUrl, poster: card.rawPosterUrl, ...size, durationSeconds: film.durationSec,
    audio: film.audio, originalSha256: film.sha256,
  };
  return { card, result };
}

/** A registry entry alone is never permission to display a film. Check both jobs against the current playlist. */
export function findReviewedFilm(model: string, slot: string, cards: readonly ExampleGalleryVideo[], rows = approved) {
  const film = rows.find(row => row.engineId === model && row.slot === slot);
  if (!film) return null;
  const current = liveResult(film, cards);
  if (!current) return null;
  const { card, result } = current;
  const parent = reviewedSource(film, rows);
  const clip = parent && liveResult(parent, cards);
  if (film.sourceSha256 && !clip) return null;
  const inputs = film.inputs.map(input => ({
    kind: 'image' as const, src: marketingUrl(film.copyId, input), width: input.width, height: input.height,
    originalSha256: input.sha256,
  }));
  const sources = clip ? [...inputs, clip.result] : inputs;
  return { film, card, demo: { result, sources, prompt: film.prompt } };
}
