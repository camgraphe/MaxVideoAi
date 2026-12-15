import { buildExampleReel, buildReel } from '@/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/reel';
import { previewOrigin } from '@/app/(localized)/[locale]/(marketing)/(home)/_components/cinema/review';
import { HERO_ENGINE_MEDIA, HERO_VIDEO_ORDER } from '@/components/marketing/home/home-redesign-visuals';
import { HOME_LCP_POSTER_SRC } from '@/components/marketing/home/home-lcp-image';

export type HomeFilm = {
  id: string;
  title: string;
  name: string;
  poster: string;
  videoSrc?: string | null;
  watch?: string;
  duration?: number;
  resolution?: string;
  start?: number;
  end?: number;
  sourceId?: string;
  audio?: boolean;
  mode?: string;
};

const labels: Record<string, string> = {
  'minimax-h3': 'MiniMax H3', 'wan-3': 'Wan 3', happywan: 'HappyWan', 'seedance-2-5': 'Seedance 2.5', 'kling-v4': 'Kling 4.0',
};

export function openingFilms(cinema: boolean): HomeFilm[] {
  if (cinema) return buildReel('fr', previewOrigin());
  return HERO_VIDEO_ORDER.flatMap((id, index) => {
    const media = HERO_ENGINE_MEDIA[id];
    if (!media) return [];
    const [minutes, seconds] = media.duration.split(':').map(Number);
    return [{
      id, title: labels[id] ?? id, name: 'Sélection classique',
      poster: index === 0 ? HOME_LCP_POSTER_SRC : media.posterSrc,
      duration: minutes * 60 + seconds, videoSrc: media.videoSrc, resolution: media.resolution,
    }];
  });
}

export async function exampleFilms(cinema: boolean): Promise<HomeFilm[]> {
  if (cinema) return buildExampleReel('fr', previewOrigin());
  const [{ resolveDictionary }, { loadHomepageExamples }] = await Promise.all([
    import('@/lib/i18n/server'),
    import('@/app/(localized)/[locale]/(marketing)/(home)/_lib/home-route-data/examples'),
  ]);
  const { dictionary } = await resolveDictionary({ locale: 'fr' });
  const cards = await loadHomepageExamples('fr', dictionary.home.redesign as Parameters<typeof loadHomepageExamples>[1]);
  return cards.map(card => ({
    id: card.id, title: card.title, name: card.engine, sourceId: card.sourceVideoId,
    poster: card.imageSrc, videoSrc: card.videoSrc,
    watch: typeof card.href === 'string' ? card.href : undefined,
  }));
}
