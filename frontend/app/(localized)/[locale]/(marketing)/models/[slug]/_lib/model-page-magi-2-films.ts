import films from '@/config/magi-2-reviewed-films.json';
import type { ExampleGalleryVideo } from '@/components/examples/examples-gallery-types';
import type { AppLocale } from '@/i18n/locales';
import { MAGI_2_ID } from '@/lib/magi-2';
import { magiDisplayCut, matchesMagiCopy } from '@/server/magi-2-publications';
import type { CinematicAsset, CinematicPresentation } from './model-page-cinematic-data';
import type { CapabilityDemoAsset } from './model-page-capability-demo-media';

type Video = Extract<CapabilityDemoAsset, { kind: 'video' }>;
type Film = typeof films[keyof typeof films];
const artwork = '/assets/model-examples/magi-2/';
const modes = new Map<string, Film>([
  ['create', films['santa-cruz']], ['frames', films.greenhouse],
  ['references', films.watch], ['modify', films.vesper],
]);
const titles = {
  en: 'A giant turtle bursts through the screen and floods the cinema',
  fr: 'Une tortue géante surgit de l’écran et inonde la salle',
  es: 'Una tortuga gigante atraviesa la pantalla e inunda la sala',
};

/** Only consume the model playlist after its public recheck. An absent or replaced film keeps its illustration. */
function select(film: Film, cards: readonly ExampleGalleryVideo[]) {
  const card = cards.find(item => item.id === film.id && item.engineIconId === MAGI_2_ID);
  if (!card?.videoUrl || !card.promptFull || !card.rawPosterUrl || !card.hasAudio) return null;
  const cut = film === films.vesper ? magiDisplayCut(card.videoUrl) : undefined;
  if (film === films.vesper ? !cut : !matchesMagiCopy(film, card.videoUrl)) return null;
  const result: Video = {
    kind: 'video', src: card.videoUrl, width: 1920, height: 1080, audio: true,
    poster: cut ? artwork + 'vesper-market-v2.webp' : card.rawPosterUrl,
    durationSeconds: film.duration, originalSha256: cut?.sha256 ?? film.sha256,
  };
  return { result, prompt: card.promptFull };
}

export function getMagi2CapabilityDemo(id: string, cards: readonly ExampleGalleryVideo[]) {
  const film = modes.get(id);
  if (!film) return null;
  const clip = select(film, cards);
  if (!clip) return null;
  const sources: CapabilityDemoAsset[] = [];
  if ('inputs' in film) {
    // The edit uses a synchronized pair. The full recipe also includes the character portrait in the gallery reader.
    for (const input of film.inputs) {
      if (id === 'modify' && input.ext !== 'mp4') continue;
      const src = 'https://media.maxvideoai.com/marketing-media/' + film.copyId + '/' + input.sha256 + '.' + input.ext;
      const media = { src, width: input.width, height: input.height, originalSha256: input.sha256 };
      sources.push(input.ext === 'mp4'
        ? { ...media, kind: 'video', audio: true, poster: artwork + 'source-market.webp', durationSeconds: films.driver.duration }
        : { ...media, kind: 'image' });
    }
  }
  return { ...clip, sources };
}

export function getMagi2Films(locale: AppLocale, cards: readonly ExampleGalleryVideo[]) {
  const cinema = select(films.cinema, cards);
  const dance = select(films.atelier, cards);
  const poster = { url: artwork + 'poster-1600.avif', width: 1600, height: 900, sha256: films.cinema.posterSha256 };
  const hero: CinematicAsset | undefined = cinema ? {
    id: 'magi-2-cinema-water', engineId: MAGI_2_ID, editorialReview: true, title: titles[locale],
    prompt: cinema.prompt, promptLanguage: 'en', original: poster, display: poster,
    metadataLabel: 'MAGI-2 · 12 s · 1080p', video: { ...cinema.result, poster: poster.url },
    originalVideoHref: cinema.result.src,
  } : undefined;
  const heroDisplay = hero ? {
    desktop: poster.url + ' 1600w', mobile: artwork + 'poster-mobile.avif 1280w',
  } : undefined;
  const dancePoster = { url: artwork + 'poster.webp', width: 1280, height: 720, sha256: films.atelier.posterSha256 };
  const promptFilm: CinematicPresentation['promptFilm'] = dance ? {
    id: 'magi-2-atelier', engineId: MAGI_2_ID, prompt: dance.prompt, promptLanguage: 'en',
    original: dancePoster, display: dancePoster, video: { ...dance.result, poster: dancePoster.url },
    editorialReview: true, originalVideoHref: dance.result.src,
    // Observed shot boundaries in the original 25 fps film.
    chapters: [0, 80, 142, 218].map((frame, i) => ({
      seconds: frame / 25, imageUrl: artwork + 'chapter-' + (i + 1) + '.webp',
      timeLabel: (frame / 25).toLocaleString(locale, { maximumFractionDigits: 1 }) + ' s',
    })),
  } : undefined;
  // The model page already shows these films in the hero, demos and workshop.
  // Keep the full set in the family gallery and leave room for future examples here.
  const inlineFilmIds = [films.cinema, films.atelier, films.driver, ...modes.values()]
    .filter(film => select(film, cards)).map(film => film.id);
  const pair = [films.coffee, films.departure];
  const galleryPair = pair.every(film => cards.some(card => card.id === film.id && matchesMagiCopy(film, card.videoUrl)))
    ? pair.map(film => film.id) : undefined;
  return { hero, heroDisplay, promptFilm, inlineFilmIds, galleryPair };
}
