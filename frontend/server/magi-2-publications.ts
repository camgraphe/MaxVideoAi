import films from '@/config/magi-2-reviewed-films.json';
import sources from '@/config/public-video-sources.json';
import { MAGI_2_ID, MAGI_2_MODES, MAGI_2_RESOLUTION } from '@/lib/magi-2';
import { buildEngineAddonInput } from '@/lib/pricing-addons';
import type { PricingContext } from '@/lib/pricing-context';
import type { EngineCaps } from '@/types/engines';
import type { GalleryVideo } from './videos-normalization';

const reviewedIds = new Set(Object.values(films).map(film => film.id));
const edit = sources.sources.find(item => item.assetId === 'magi-2-vesper-edit');

export function isMagiReviewJob(engine: string, id: string) {
  return engine === MAGI_2_ID && reviewedIds.has(id);
}

export function matchesMagiCopy(film: { copyId: string; sha256: string }, url?: string | null) {
  const path = '/marketing-media/' + film.copyId + '/' + film.sha256 + '.mp4';
  return url === 'https://media.maxvideoai.com' + path || url === 'https://videohub-uploads-us.s3.amazonaws.com' + path;
}

/** The approved edit fixes the market shot. Keep the native job and its original recipe for reuse. */
export function getMagiDisplayCut(engine: string, id: string, original?: string) {
  return engine === MAGI_2_ID && id === films.vesper.id && matchesMagiCopy(films.vesper, original) ? edit : undefined;
}

export function magiDisplayCut(url: string) {
  return edit?.url === url ? edit : undefined;
}

/** MAGI charges the submitted output seconds in every mode. File duration includes encoder padding. */
export function magiReviewPricingContext(video: GalleryVideo, engine?: EngineCaps): PricingContext | null {
  const { generationMode: mode, requestedResolution: resolution, aspectRatio, durationSec } = video;
  if (!engine || engine.id !== MAGI_2_ID || video.engineId !== engine.id || !video.indexable ||
      video.visibility !== 'public' || !mode || !MAGI_2_MODES.some(item => item === mode) ||
      !engine.modes.includes(mode) || resolution !== MAGI_2_RESOLUTION ||
      !aspectRatio || !engine.aspectRatios.some(ratio => ratio === aspectRatio)) return null;
  const film = Object.values(films).find(item => item.id === video.id);
  if (!film || Math.floor(film.duration) !== durationSec || !matchesMagiCopy(film, video.marketingOriginalUrl ?? video.videoUrl)) return null;
  return { engine, mode, durationSec, resolution, aspectRatio, addons: buildEngineAddonInput(engine, { audioEnabled: video.hasAudio }) };
}
