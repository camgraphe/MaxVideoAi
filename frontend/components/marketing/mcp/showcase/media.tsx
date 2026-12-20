import type { AppLocale } from '@/i18n/locales';
import releases from '@/content/academy/published.json';
import films from './film-sources.json';

// All three ChatGPT entry points use the same release as the connection guide.
const edition = releases['36'].edition;
const connectionDirectory = `https://media.maxvideoai.com/academy-media/${edition}/36`;
export const connectionDuration = '0:48';

const media = '/media/mcp/showcase/';
const studio = '/assets/studio/directing/keep-it-down-live';
export const locales = ['en', 'fr', 'es'] as const;
const language = { en: 'English', fr: 'Français', es: 'Español' };

export function sourceFor(id: string) {
  if (id === '36') return connectionDirectory + '/film.mp4';
  if (id === 'music') return studio + '.mp4';
  if (id === 'wind') return films.cloth;
  if (!Object.hasOwn(films, id)) throw new Error('Unlisted example film');
  return films[id as keyof typeof films];
}

export function posterFor(id: string) {
  if (id === '36') return `/academy-media/${edition}-36/poster.webp`;
  if (id === 'music') return studio + '.webp';
  if (id === 'wind') return media + 'demo-cloth.jpg';
  if (id === 'rose-vertical') return media + 'rose-portrait.jpg';
  return media + 'print-' + id + '.jpg';
}

function subtitleFor(id: string, lang: AppLocale) {
  if (id === '36') return connectionDirectory + '/' + lang + '.vtt';
  if (id === 'music') return studio + '.' + lang + '.vtt';
  return media + 'captions/' + id + '-' + lang + '.vtt';
}

export function Tracks({ id, locale }: { id: string; locale: AppLocale }) {
  if (id === 'wind') return null;
  const track = id === 'rose-vertical' ? 'rose' : id;
  return (
    <>
      {locales.map((lang) => (
        <track
          key={lang}
          kind="subtitles"
          srcLang={lang}
          label={language[lang]}
          default={lang === locale && (lang !== 'en' || id === 'gala')}
          src={subtitleFor(track, lang)}
        />
      ))}
    </>
  );
}
