import { KLING_V45_ID } from '@/config/fal-engines/kling-v4-5-preview';
import films from '@/config/kling-v4-5-preview-reviewed-films.json';
import { buildEngineAddonInput } from '@/lib/pricing-addons';
import type { PricingContext } from '@/lib/pricing-context';
import type { EngineCaps } from '@/types/engines';
import { magiReviewPricingContext } from './magi-2-publications';
import type { GalleryVideo } from './videos-normalization';

const reviewed = new Map(Object.values(films).map(film => [film.id, film]));

/** The gallery projection omits full recipes. Match a reviewed output before using
 * its submitted controls. This does not authorize reading or reusing its inputs. */
export function reviewedExamplePricingContext(video: GalleryVideo, engine?: EngineCaps): PricingContext | null {
  if (video.engineId !== KLING_V45_ID) return magiReviewPricingContext(video, engine);
  if (!engine || engine.id !== video.engineId || !engine.audio || !video.hasAudio ||
      video.visibility !== 'public' || !video.indexable || video.previewReviewHref || video.operation) return null;
  const film = reviewed.get(video.id);
  const { generationMode: mode, requestedResolution: resolution, durationSec, aspectRatio } = video;
  if (!film || film.prompt !== video.prompt || film.durationSec !== durationSec || durationSec > engine.maxDurationSec ||
      (mode !== 't2v' && mode !== 'i2v') || mode !== film.mode || !engine.modes.includes(mode) ||
      !resolution || resolution !== film.resolution || !engine.resolutions.some(value => value === resolution) ||
      !aspectRatio || aspectRatio !== film.aspectRatio || !engine.aspectRatios.some(ratio => ratio === aspectRatio)) return null;
  const path = '/marketing-media/' + film.copyId + '/' + film.sha256 + '.mp4';
  if (video.videoUrl !== 'https://media.maxvideoai.com' + path &&
      video.videoUrl !== 'https://videohub-uploads-us.s3.amazonaws.com' + path) return null;
  const inputImageCount = film.inputs.length;
  if (mode === 'i2v' ? inputImageCount < 1 || inputImageCount > 2 : inputImageCount !== 0 || video.hasUnsharedReferences) return null;
  return { engine, mode, durationSec, resolution, aspectRatio, inputImageCount,
    addons: buildEngineAddonInput(engine, { audioEnabled: true }) };
}
