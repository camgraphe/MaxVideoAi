import type { AppLocale } from '@/i18n/locales';
import films from './film-sources.json';

const media = '/media/mcp/showcase/';
const studio = '/assets/studio/directing/keep-it-down-live';
export const locales = ['en', 'fr', 'es'] as const;
const language = { en: 'English', fr: 'Français', es: 'Español' };

export function sourceFor(id: string) {
  if (id === 'music') return studio + '.mp4';
  if (id === 'wind') return films.cloth;
  if (!Object.hasOwn(films, id)) throw new Error('Unlisted example film');
  return films[id as keyof typeof films];
}

export function posterFor(id: string) {
  if (id === 'music') return studio + '.webp';
  if (id === 'wind') return media + 'demo-cloth.jpg';
  if (id === 'rose-vertical') return media + 'rose-portrait.jpg';
  return media + 'print-' + id + '.jpg';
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
          src={track === 'music' ? studio + '.' + lang + '.vtt' : media + 'captions/' + track + '-' + lang + '.vtt'}
        />
      ))}
    </>
  );
}
