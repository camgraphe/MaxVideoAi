import { buildVideoWatchPath } from '@/lib/video-seo-canonical';
import displays from '@/config/model-cinematic-hero-displays.json';
import type { ExampleGalleryVideo } from '@/components/examples/examples-gallery-types';
import type { AppLocale } from '@/i18n/locales';
import { approved, displayId, findReviewedFilm, workshopChapters } from '@/server/seedance-26/reviewed-films';
import type { CinematicAsset, CinematicPresentation } from './model-page-cinematic-data';

/** Keep the text opening until its reviewed original and matching responsive posters are available. */
export function seedancePageFilms(model: string, locale: AppLocale, cards: readonly ExampleGalleryVideo[], rows = approved) {
  const workshop = findReviewedFilm(model, 'prompt', cards, rows);
  const inlineFilmIds = rows.filter(row => row.engineId === model && row.slot !== 'hero'
    && findReviewedFilm(model, row.slot, cards, rows)).map(row => row.jobId);
  let promptFilm: CinematicPresentation['promptFilm'];
  if (workshop) {
    const { card, film, demo: { result } } = workshop;
    const { width, height, sha256 } = film.poster;
    const poster = { url: result.poster, width, height, sha256 };
    promptFilm = {
      id: model + '-prompt', engineId: model, editorialReview: true, prompt: film.prompt, promptLanguage: 'en',
      original: poster, display: poster, video: result, originalVideoHref: result.src, watchHref: buildVideoWatchPath(card.id),
      chapters: workshopChapters.map(({ frame }) => ({
        seconds: frame / 24, timeLabel: (frame / 24).toLocaleString(locale, { maximumFractionDigits: 1 }) + ' s',
        imageUrl: '/assets/model-examples/' + model + '/' + film.sha256 + '-' + frame + '.webp',
      })),
    };
  }
  const clip = findReviewedFilm(model, 'hero', cards, rows);
  if (!clip?.film.titles) return { inlineFilmIds, promptFilm };
  const { card, film, demo: { result } } = clip;
  const id = displayId(film);
  if (!displays.assets.some(asset => asset.id === id && asset.originalSha256 === film.poster.sha256)) return { inlineFilmIds, promptFilm };
  const { width, height, sha256 } = film.poster;
  const poster = { url: result.poster, width, height, sha256 };
  const hero: CinematicAsset = {
    id, engineId: model, title: clip.film.titles[locale], editorialReview: true, prompt: film.prompt, promptLanguage: 'en',
    original: poster, display: poster, metadataLabel: film.durationSec + ' s · ' + film.resolution,
    video: result, originalVideoHref: result.src, watchHref: buildVideoWatchPath(card.id),
  };
  return { hero, promptFilm, inlineFilmIds: inlineFilmIds.concat(card.id) };
}
