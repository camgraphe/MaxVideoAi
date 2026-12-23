import type { AppLocale } from '@/i18n/locales';
import { klingPreviewPromptLinks, type PromptCard } from './kling-v45-gallery-prompts';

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
const multiShot: Film = {
  family: 'seedance', slug: 'seedance-2-6-the-drowned-heir',
  text: { en: 'Seedance 2.6 prompt for a 30-second multi-shot scene', fr: 'Prompt Seedance 2.6 pour enchaîner plusieurs plans en 30 s', es: 'Prompt de Seedance 2.6 para enlazar varios planos en 30 s' },
};
const cast: Film = {
  family: 'seedance', slug: 'seedance-2-6-every-floor',
  text: { en: 'Seedance 2.6 prompt with four visual references', fr: 'Prompt Seedance 2.6 avec quatre références visuelles', es: 'Prompt de Seedance 2.6 con cuatro referencias visuales' },
};
const freezeFrame: Film = {
  family: 'seedance', slug: 'seedance-2-6-hold-that-smile',
  text: { en: 'Seedance 2.6 prompt for a freeze frame and a reaction shot', fr: 'Prompt Seedance 2.6 pour enchaîner un arrêt sur image et un plan de réaction', es: 'Prompt de Seedance 2.6 para enlazar un fotograma congelado y un plano de reacción' },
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
const matchCuts: Film = {
  family: 'wan', slug: 'wan-3-prime-ai-match-cut-transitions',
  text: { en: 'Wan 3 Prime prompt · match cuts', fr: 'Prompt Wan 3 Prime · raccords visuels', es: 'Prompt de Wan 3 Prime · cortes por similitud' },
};
const musicVideo: Film = {
  family: 'wan', slug: 'wan-3-city-instrument-ai-music-video',
  text: { en: 'Wan 3 prompt · a city as an instrument', fr: 'Prompt Wan 3 · la ville en musique', es: 'Prompt de Wan 3 · la ciudad como instrumento' },
};
const animation: Film = {
  family: 'kling', slug: 'kling-4-2d-animation-nilo-drum',
  text: { en: 'Kling 4.0 prompt · 2D animation', fr: 'Prompt Kling 4.0 · animation 2D', es: 'Prompt de Kling 4.0 · animación 2D' },
};
const references: Film = {
  family: 'kling', slug: 'kling-4-character-reference-the-next-one',
  text: { en: 'Kling 4.0 prompt · two character references', fr: 'Prompt Kling 4.0 · deux personnages de référence', es: 'Prompt de Kling 4.0 · dos personajes de referencia' },
};
const outdoorCinema: Film = {
  family: 'grok', slug: 'grok-imagine-video-1-5-outdoor-cinema',
  text: { en: 'Grok Imagine 1.5 prompt · outdoor cinema', fr: 'Prompt Grok Imagine 1.5 · cinéma en plein air', es: 'Prompt de Grok Imagine 1.5 · cine al aire libre' },
};
const serve: Film = {
  family: 'wan', slug: 'wan-3-night-serve',
  text: { en: 'Wan 3 camera prompt · follow a tennis serve', fr: 'Prompt caméra Wan 3 · suivre la balle au service', es: 'Prompt de cámara de Wan 3 · seguir el saque de tenis' },
};
const light: Film = {
  family: 'kling', slug: 'kling-4-0-first-light',
  text: { en: 'Kling 4.0 prompt · from neon to daylight', fr: 'Prompt Kling 4.0 · du néon à la lumière du jour', es: 'Prompt de Kling 4.0 · del neón a la luz del día' },
};
const films = [
  longTake, characters, dialogue, frames, multiShot, cast, freezeFrame, flight, ad, rally,
  matchCuts, musicVideo, animation, references, outdoorCinema,
];
const link = (film: Film, locale: AppLocale) => ({ href: '/video/' + film.slug, label: film.text[locale] });

export function promptStudyLinks(locale: AppLocale) {
  return [
    { ...link(longTake, locale), topic: 'timing', model: 'HappyWan' },
    { ...link(flight, locale), topic: 'camera', model: 'Seedance 2.5' },
    { ...link(dialogue, locale), topic: 'dialogue', model: 'MAGI-2' },
  ] as const;
}

export function galleryPromptLinks(family: string | null | undefined, locale: AppLocale,
  cards: readonly PromptCard[]) {
  const available = new Set(cards.filter(card => card.sourcePromptExcerpt?.trim()).map(card => card.href));
  const existing = films.filter(film => film.family === family && available.has('/video/' + film.slug)).map(film => link(film, locale));
  return family === 'kling' ? [...klingPreviewPromptLinks(locale, cards), ...existing] : existing;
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
