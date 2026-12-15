import type { AppLocale } from '@/i18n/locales';

// Each example is an editorial choice with a verified public watch URL. Keep
// prices and replay settings on the actual film, never in the link.
type Film = { slug: string; family: string; text: Record<AppLocale, string> };

const longTake: Film = {
  family: 'happywan', slug: 'happywan-soft-capture',
  text: { en: 'HappyWan video and prompt · 45 s with sound', fr: 'Vidéo HappyWan et prompt · 45 s avec son', es: 'Video HappyWan y prompt · 45 s con sonido' },
};
const characters: Film = {
  family: 'happywan', slug: 'happywan-one-hand-free',
  text: { en: 'HappyWan prompt for three recurring characters', fr: 'Prompt HappyWan pour garder trois personnages', es: 'Prompt de HappyWan para mantener tres personajes' },
};
const dialogue: Film = {
  family: 'magi', slug: 'magi-2-santa-cruz',
  text: { en: 'MAGI-2 dialogue prompt · Santa Cruz in five shots', fr: 'Prompt de dialogue MAGI-2 · Santa Cruz en cinq plans', es: 'Prompt de diálogo de MAGI-2 · Santa Cruz en cinco planos' },
};
const frames: Film = {
  family: 'magi', slug: 'magi-2-greenhouse',
  text: { en: 'MAGI-2 prompt with first and last frames', fr: 'Prompt MAGI-2 avec images de début et de fin', es: 'Prompt de MAGI-2 con fotogramas inicial y final' },
};
const flight: Film = {
  family: 'seedance', slug: 'seedance-2-5-fpv-camera-path-landmark-city',
  text: { en: 'Seedance 2.5 camera prompt · FPV flight', fr: 'Prompt caméra Seedance 2.5 · vol en FPV', es: 'Prompt de cámara de Seedance 2.5 · vuelo FPV' },
};
const ad: Film = {
  family: 'seedance', slug: 'seedance-2-5-california-pop-cursor-ad',
  text: { en: 'Seedance 2.5 ad prompt · cursor effects', fr: 'Prompt publicitaire Seedance 2.5 · effets de curseur', es: 'Prompt de anuncio de Seedance 2.5 · efectos del cursor' },
};
const rally: Film = {
  family: 'seedance', slug: 'salt-seedance-2-5-flash',
  text: { en: 'Seedance 2.5 Flash prompt · desert rally', fr: 'Prompt Seedance 2.5 Flash · rallye dans le désert', es: 'Prompt de Seedance 2.5 Flash · rally en el desierto' },
};
const serve: Film = {
  family: 'wan', slug: 'wan-3-night-serve',
  text: { en: 'Wan 3 camera prompt · follow a tennis serve', fr: 'Prompt caméra Wan 3 · suivre la balle au service', es: 'Prompt de cámara de Wan 3 · seguir el saque de tenis' },
};
const light: Film = {
  family: 'kling', slug: 'kling-4-0-first-light',
  text: { en: 'Kling 4.0 prompt · from neon to daylight', fr: 'Prompt Kling 4.0 · du néon à la lumière du jour', es: 'Prompt de Kling 4.0 · del neón a la luz del día' },
};
const films = [longTake, characters, dialogue, frames, flight, ad, rally];
const link = (film: Film, locale: AppLocale) => ({ href: '/video/' + film.slug, label: film.text[locale] });

export function promptStudyLinks(locale: AppLocale) {
  return [
    { ...link(longTake, locale), topic: 'timing' },
    { ...link(flight, locale), topic: 'camera' },
    { ...link(dialogue, locale), topic: 'dialogue' },
  ] as const;
}

export function galleryPromptLinks(family: string | null | undefined, locale: AppLocale,
  cards: readonly { href: string; sourcePromptExcerpt?: string | null }[]) {
  const available = new Set(cards.filter(card => card.sourcePromptExcerpt?.trim()).map(card => card.href));
  return films.filter(film => film.family === family && available.has('/video/' + film.slug)).map(film => link(film, locale));
}

export function comparisonPromptLinks(left: string, right: string, locale: AppLocale) {
  const pair = new Set([left, right]);
  if (!pair.has('happywan')) return [];
  if (pair.has('seedance-2-5')) return [longTake, flight].map(film => link(film, locale));
  if (pair.has('wan-3')) return [longTake, serve].map(film => link(film, locale));
  if (pair.has('kling-v4')) return [longTake, light].map(film => link(film, locale));
  if (pair.has('magi-2')) return [longTake, dialogue].map(film => link(film, locale));
  return [];
}
