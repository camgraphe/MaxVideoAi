import { CINEMA_LCP_DESKTOP_DELIVERY_SRC, CINEMA_LCP_MOBILE_DELIVERY_SRC } from '@/components/marketing/home/home-lcp-delivery';
import { CINEMA_OPENING, HERO_ENGINE_MEDIA } from '@/components/marketing/home/home-redesign-visuals';
import { words } from './locale';
import type { AppLocale } from '@/i18n/locales';

const partners = '/brand/partners/';
export const icons = {
  happywan: partners + 'alibaba/alibaba-icon.png',
  seedance: partners + 'bytedance/bytedance-mark-dark.svg',
  wan: partners + 'wan/wan-mark-light.png',
  kling: partners + 'kling/kling-mark-light.png',
  logo: '/assets/branding/logo-mark.svg',
};

type ExampleFilm = {
  id: string; family: string; name: string; title: string; duration: number;
  icon: string; poster: string; mobile?: string; videoSrc: string; watch: string; alt: string;
  framing?: 'offset';
  mode: 't2v' | 'i2v'; resolution: string; audio: boolean;
};

export type Film = ExampleFilm & { start: number; end: number };

/** A single playback source keeps transitions continuous. Watch links and durations describe the original takes. */
export function buildReel(locale: AppLocale, preview: string | null): Film[] {
  const alt = words(locale)(
    'A waitress in an orange scarf walks past the windows of a diner before sunrise.',
    'Une serveuse au foulard orange longe les vitres d’un restaurant avant le lever du soleil.',
    'Una mesera con una pañoleta naranja pasa frente a las ventanas de un restaurante antes del amanecer.',
  );
  const chapters = [
    { id: 'happywan', family: 'HappyWan', name: 'HappyWan', icon: icons.happywan, startFrame: 0,
      title: 'Sunrise Selfie', slug: 'happywan-sunrise-selfie', duration: 11, mode: 't2v', resolution: '480p', audio: false },
    { id: 'magi-2', family: 'MAGI-2', name: 'MAGI-2', icon: partners + 'magi/magi-mark-dark.svg', startFrame: 253,
      title: 'The Golden Egg', slug: 'magi-2-golden-egg', duration: 11, mode: 'i2v', resolution: '1080p', audio: true },
    { id: 'wan-3', family: 'Wan', name: 'Wan 3', icon: icons.wan, startFrame: 453,
      title: 'Night Serve', slug: 'wan-3-night-serve', duration: 10, mode: 't2v', resolution: '480p', audio: false },
    { id: 'seedance-2-5', family: 'Seedance', name: 'Seedance 2.5', icon: icons.seedance, startFrame: 572,
      title: 'Under Glass', slug: 'seedance-2-5-under-glass', duration: 14, mode: 't2v', resolution: '480p', audio: false },
    // The edit includes both Kling takes. Only the final shot and its actual recipe are on the watch page.
    { id: 'kling-v4', family: 'Kling', name: 'Kling 4.0', icon: icons.kling, startFrame: 855,
      title: 'First Light', slug: 'kling-4-0-first-light', duration: 7, mode: 't2v', resolution: '720p', audio: true },
  ] as const;
  return chapters.map(({ startFrame, slug, ...film }, index) => ({
    ...film,
    start: startFrame / CINEMA_OPENING.fps,
    end: (chapters[index + 1]?.startFrame ?? CINEMA_OPENING.frames) / CINEMA_OPENING.fps,
    videoSrc: CINEMA_OPENING.videoSrc,
    poster: CINEMA_LCP_DESKTOP_DELIVERY_SRC, mobile: CINEMA_LCP_MOBILE_DELIVERY_SRC, alt,
    watch: (preview ? 'https://maxvideoai.com' : '') + '/video/' + slug,
  }));
}

export function buildExampleReel(locale: AppLocale, preview: string | null): ExampleFilm[] {
  const t = words(locale);
  const films = [
    { id: 'happywan', family: 'HappyWan', name: 'HappyWan', title: 'One Hand Free',
      slug: 'happywan-one-hand-free', icon: icons.happywan, still: 'one-hand-reflet', teaser: 'one-hand-teaser-reflet',
      alt: preview
        ? t('A flash of orange reflects in a woman’s goggles.', 'Un éclair orange se reflète dans les lunettes d’une femme.', 'Un destello naranja se refleja en los lentes de una mujer.')
        : t('A burst of pink light separates two rivals in a plaza.', 'Un éclat rose sépare deux adversaires sur une place.', 'Un destello rosa separa a dos rivales en una plaza.') },
    { id: 'seedance-2-5', family: 'Seedance', name: 'Seedance 2.5', title: 'Giant Kung Fu Cat',
      slug: 'seedance-2-5-giant-kung-fu-cat', icon: icons.seedance, still: 'cat-home', teaser: 'cat-teaser',
      alt: t('A fluffy orange cat stands between two men at the foot of a stairway.', 'Un chat roux à poil long se tient entre deux hommes au pied d’un escalier.', 'Un gato anaranjado de pelo largo está entre dos hombres al pie de una escalera.') },
    { id: 'wan-3', family: 'Wan', name: 'Wan 3', title: 'The City Is the Instrument',
      slug: 'wan-3-city-instrument-ai-music-video', icon: icons.wan, still: 'city-home', teaser: 'city-teaser',
      alt: t('A cook stands a domino on end on a cutting board.', 'Un cuisinier pose un domino à la verticale sur une planche à découper.', 'Un cocinero coloca una ficha de dominó de pie sobre una tabla de cocina.') },
    { id: 'kling-v4', family: 'Kling', name: 'Kling 4.0', title: 'Meter Running',
      slug: 'kling-4-0-meter-running', icon: icons.kling, still: 'meter-home', teaser: 'meter-teaser',
      alt: t('A woman runs toward a yellow taxi in a dimly lit garage.', 'Une femme court vers un taxi jaune dans un parking sombre.', 'Una mujer corre hacia un taxi amarillo en un estacionamiento oscuro.') },
  ];
  const clips = `${preview}/the-last-elevator/clips`;
  return films.map(({ id, slug, still, teaser, ...item }): ExampleFilm => {
    const media = HERO_ENGINE_MEDIA[id];
    return { ...item, id, duration: Number(media.duration.split(':')[1]),
      watch: (preview ? 'https://maxvideoai.com' : '') + '/video/' + slug, mode: 't2v', resolution: id === 'kling-v4' ? '720p' : '480p', audio: id === 'kling-v4',
      videoSrc: preview ? `${clips}/reel/${teaser}.mp4` : media.videoSrc!,
      poster: preview ? `${clips}/reel/${still}.webp` : media.posterSrc };
  });
}
