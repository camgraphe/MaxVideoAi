import type { AppLocale } from '@/i18n/locales';
import en from '@/content/academy/visuals-en.json';
import es from '@/content/academy/visuals-es.json';
import fr from '@/content/academy/visuals-fr.json';

export type View = { title: string; caption: string; alt: string; w: number; h: number; file: string; focus?: number[] };
type Recording = {
  type: 'audio'; title: string; file: string; caption: string; transcript: string; instrumental?: boolean;
};
type Example = {
  left: string; right: string; caption: string; poster: string; movie: string; alt: string;
};
type Visual =
  | { type: 'capture'; items: View[] }
  | (Example & { type: 'study' })
  | (Example & { type: 'match'; ratio: string; still: string; stillAlt: string; leftMovie?: string })
  | Recording;

// Only a single step and language goes to the interactive screenshot viewer.
// These are prepared public derivatives. Four identical controls reuse one URL.
type VisualIndex = Record<string, Record<string, Visual[]>>;
const visuals = { en, es, fr } as Record<AppLocale, VisualIndex>;

export function detailUrl(file: string) {
  // New editions carry their own prefix. A guide may reuse a previous
  // comparison alongside new translated captures without copying either.
  const versioned = /^guides-\d{8}\//.test(file);
  if (versioned && process.env.NODE_ENV === 'development' && process.env.ACADEMY_VIDEO_MODE === 'local') {
    return '/academy-media/' + file;
  }
  return 'https://media.maxvideoai.com/academy-media/' + (versioned ? file : 'guides-20261220/' + file);
}

export function stepVisuals(id: string, step: number, locale: AppLocale) {
  return visuals[locale][id]?.[step] ?? [];
}

export function stepImage(id: string, step: number, locale: AppLocale) {
  for (const visual of stepVisuals(id, step, locale)) {
    if (visual.type === 'capture') return detailUrl(visual.items[0].file);
    if (visual.type !== 'audio') return detailUrl(visual.poster);
  }
  return undefined;
}
