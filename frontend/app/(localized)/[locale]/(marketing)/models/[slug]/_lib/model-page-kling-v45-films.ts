import { z } from 'zod';
import type { ExampleGalleryVideo } from '@/components/examples/examples-gallery-types';
import records from '@/config/kling-v4-5-preview-reviewed-films.json';
import { KLING_V45_ID, KLING_V45_MODES, KLING_V45_RESOLUTIONS } from '@/config/fal-engines/kling-v4-5-preview';
import type { AppLocale } from '@/i18n/locales';
import { galleryWatchPath } from '@/lib/examples/gallery-watch-path';
import type { CinematicAsset, CinematicPresentation } from './model-page-cinematic-data';

const digest = z.string().regex(/^[a-f0-9]{64}$/);
const pixels = z.number().int().positive();
const imageFormat = z.enum(['jpg', 'jpeg', 'webp', 'png', 'avif']);
const image = z.object({ sha256: digest, width: pixels, height: pixels, ext: imageFormat }).strict();
const display = z.string().regex(/^\/assets\/model-examples\/kling-v4-5-preview\/[a-z0-9-]+\.avif [1-9]\d*w$/);
const film = z.object({
  id: z.string().regex(/^[a-zA-Z0-9_-]{4,128}$/),
  copyId: z.string().uuid(),
  sha256: digest,
  width: pixels,
  height: pixels,
  duration: z.number().positive(),
  durationSec: z.number().int().min(3).max(45),
  resolution: z.enum(KLING_V45_RESOLUTIONS),
  aspectRatio: z.string().regex(/^\d+:\d+$/),
  mode: z.enum(KLING_V45_MODES),
  prompt: z.string().trim().min(1),
  posterSha256: digest,
  posterExt: imageFormat,
  posterWidth: pixels,
  posterHeight: pixels,
  inputs: z.array(image).max(2),
  heroDisplay: z.object({ desktop: display, mobile: display }).strict().optional(),
  chapters: z.array(z.object({
    seconds: z.number().nonnegative(),
    imageUrl: z.string().regex(/^\/assets\/model-examples\/kling-v4-5-preview\/[a-z0-9-]+\.webp$/),
  }).strict()).max(4).optional(),
}).strict();
const slot = z.enum([
  'passenger', 'red-corner', 'birthday', 'photo-finish', 'tango', 'route-nine',
  'going-up', 'night-music', 'fetch', 'blue-hour', 'last-show', 'crooked-kiss',
]);
type Slot = z.infer<typeof slot>;
type Film = z.infer<typeof film>;
const modes = new Map<string, Slot>([['create', 'birthday'], ['image', 'photo-finish'], ['frames', 'tango']]);
export const klingFilmRegistry = z.record(slot, film).refine(rows => {
  const entries = Object.entries(rows);
  return new Set(entries.map(([, item]) => item.id)).size === entries.length &&
    new Set(entries.map(([, item]) => item.sha256)).size === entries.length &&
    entries.every(([name, item]) => {
      const count = name === 'photo-finish' || name === 'crooked-kiss' ? 1 : name === 'tango' ? 2 : 0;
      return item.mode === (count ? 'i2v' : 't2v') && item.inputs.length === count &&
        new Set(item.inputs.map(frame => frame.sha256)).size === count &&
        (!item.heroDisplay || (name === 'passenger' && item.aspectRatio === '16:9')) &&
        (!item.chapters || (name === 'red-corner' && item.chapters.every((chapter, i, all) =>
          chapter.seconds < item.duration && (!i || all[i - 1].seconds < chapter.seconds))));
    });
}, 'Each approved Kling film must have its own original, placement and ordered inputs');
const reviewed = klingFilmRegistry.parse(records);

function mediaUrl(copyId: string, hash: string, ext: string) {
  return 'https://media.maxvideoai.com/marketing-media/' + copyId + '/' + hash + '.' + ext;
}

function matches(url: string, expected: string) {
  return url === expected || url === expected.replace('media.maxvideoai.com', 'videohub-uploads-us.s3.amazonaws.com');
}

/** A manifest is a selection, never an alternative to current public membership. */
function select(item: Film | undefined, cards: readonly ExampleGalleryVideo[]) {
  if (!item) return null;
  const card = cards.find(row => row.id === item.id && row.engineIconId === KLING_V45_ID);
  if (!card?.videoUrl || !card.rawPosterUrl || !card.hasAudio || card.promptFull !== item.prompt ||
    card.durationSec !== item.durationSec || card.generationMode !== item.mode || card.aspectRatio !== item.aspectRatio ||
    !matches(card.videoUrl, mediaUrl(item.copyId, item.sha256, 'mp4')) ||
    !matches(card.rawPosterUrl, mediaUrl(item.copyId, item.posterSha256, item.posterExt))) return null;
  return {
    jobId: item.id,
    reuseOriginal: true,
    prompt: item.prompt,
    result: {
      kind: 'video' as const, src: card.videoUrl, poster: card.rawPosterUrl, audio: true,
      width: item.width, height: item.height, durationSeconds: item.duration, originalSha256: item.sha256,
      displayFormat: item.resolution,
    },
    sources: item.inputs.map(frame => ({
      kind: 'image' as const, src: mediaUrl(item.copyId, frame.sha256, frame.ext),
      width: frame.width, height: frame.height, originalSha256: frame.sha256,
    })),
  };
}

export function klingCapabilityFilm(id: string, cards: readonly ExampleGalleryVideo[], rows = reviewed) {
  const key = modes.get(id);
  return key ? select(rows[key], cards) : null;
}

function pageAsset(id: Slot, item: Film | undefined, cards: readonly ExampleGalleryVideo[], locale: AppLocale) {
  const live = select(item, cards);
  if (!live || !item) return undefined;
  const original = { url: live.result.poster, width: item.posterWidth, height: item.posterHeight, sha256: item.posterSha256 };
  return {
    id, engineId: KLING_V45_ID, editorialReview: true, prompt: item.prompt, promptLanguage: 'en',
    original, display: original, video: live.result, originalVideoHref: live.result.src,
    watchHref: galleryWatchPath(item.id),
    chapters: item.chapters?.map(chapter => ({
      ...chapter, timeLabel: chapter.seconds.toLocaleString(locale, { maximumFractionDigits: 1 }) + ' s',
    })),
  } satisfies NonNullable<CinematicPresentation['promptFilm']>;
}

export function klingPageFilms(locale: AppLocale, cards: readonly ExampleGalleryVideo[], title?: string, rows = reviewed) {
  const opening = rows.passenger;
  const lead = opening?.heroDisplay && title ? pageAsset('passenger', opening, cards, locale) : undefined;
  const hero: CinematicAsset | undefined = lead && opening && title ? {
    ...lead, title, subjectPosition: 'left', metadataLabel: opening.durationSec + ' s · ' + opening.resolution,
  } : undefined;
  const promptFilm = pageAsset('red-corner', rows['red-corner'], cards, locale);
  const inlineFilmIds = Array.from(modes.keys()).flatMap(id => {
    const active = klingCapabilityFilm(id, cards, rows);
    return active ? [active.jobId] : [];
  });
  if (hero && opening) inlineFilmIds.push(opening.id);
  if (promptFilm && rows['red-corner']) inlineFilmIds.push(rows['red-corner'].id);
  return { hero, heroDisplay: hero ? opening?.heroDisplay : undefined, promptFilm, inlineFilmIds };
}
