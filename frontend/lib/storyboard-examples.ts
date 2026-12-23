import type { AppLocale } from '@/i18n/locales';
import { localizedToolPath } from '../i18n/tool-pathnames';

// Link to the public watch pages with their original prompt, player and available references.
// These separate productions predate the illustrated walkthrough. They are not a model comparison.
export const STORYBOARD_FILMS = [
  { path: '/video/seedance-2-0-fast-storyboard-to-video-vertical-tech-ad-example-46cfbb66',
    poster: 'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/d47de660-b335-42a4-ab7e-5b7f79db8981.jpg',
    settings: '10 s · 9:16 · 720p · Seedance 2.0 Fast' },
  { path: '/video/seedance-2-0-storyboard-to-video-3d-animation-example-6c8b042f',
    poster: 'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/9f373dfa-0af8-4cdc-a04a-2ce109b5c196.jpg',
    settings: '15 s · 16:9 · 720p · Seedance 2.0' },
  { path: '/video/seedance-2-0-vertical-storyboard-to-video-dialogue-example-2c50d7aa',
    poster: 'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/073978d0-e92e-4e49-a28b-94e991494d23.jpg',
    settings: '15 s · 9:16 · 720p · Seedance 2.0' },
] as const;

const links = {
  en: 'Create a storyboard and use it as a video reference',
  fr: 'Créer un storyboard et l’utiliser comme référence vidéo',
  es: 'Crea un storyboard y úsalo como referencia de video',
};

export function storyboardStudyLink(locale: AppLocale, path: string) {
  if (!STORYBOARD_FILMS.some(film => film.path === path)) return null;
  const guide = localizedToolPath(locale, '/tools/storyboard');
  return guide ? { href: guide + '#storyboard-to-video', label: links[locale] } : null;
}
