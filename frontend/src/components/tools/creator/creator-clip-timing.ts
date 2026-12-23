import { MOTION_CONTROL, MOTION_PERFORMANCE, PRODUCT_RETOUCH } from '@/lib/toolbox/creator-clip-methods';
import type { SegmentDraft } from './CreatorSettings';
import type { CreatorSource } from './creator-source-selection';

type TimingIssue = 'outside' | 'duration' | 'whole';
type ClipTiming = { issue?: TimingIssue; seconds?: number; generated?: number; max: number };

export function creatorClipTiming(profileId: string, source: CreatorSource | undefined, segment: SegmentDraft | undefined, orientation: string): ClipTiming {
  const performance = profileId === MOTION_PERFORMANCE || profileId === PRODUCT_RETOUCH;
  const control = profileId === MOTION_CONTROL;
  const max = performance ? 45 : control ? orientation === 'image' ? 10 : 30 : 15;
  if (!source) return { max };
  const time = (value: string) => value.trim() ? Number(value) : NaN;
  const start = segment?.enabled ? time(segment.start) : 0;
  const end = segment?.enabled ? time(segment.end) : source.durationSec;
  if (end === undefined) return { max };
  if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || end <= start
    || (source.durationSec !== undefined && end > source.durationSec + 0.001)) return { max, issue: 'outside' };
  const seconds = Number((end - start).toFixed(6));
  if (seconds < 2 || seconds > max) return { max, issue: 'duration' };
  if (!control && !performance && Math.abs(seconds - Math.round(seconds)) > 0.001) return { max, issue: 'whole' };
  return { max, seconds, generated: profileId === MOTION_PERFORMANCE ? Math.ceil(seconds) : seconds };
}

const content = {
  en: {
    photo: 'Rendering', standard: 'Balanced', detail: 'Fine detail', alternative: 'Creative variation',
    edit: 'Editing method', retouch: 'Retouch the take', short: 'Short clip', follow: 'Follow the performance',
    motion: 'Guide the pose and pace with a video. Gestures may vary.',
    video: 'Keep the length and framing of the source shot.',
    limits: '2–45 s · 24–60 fps · up to 100 MB',
    duration: 'Choose a shorter or longer passage within the supported range.',
    outside: 'Set both times within the video, with the end after the start.',
    whole: 'Choose a whole number of seconds or switch methods.',
    generated: 'Generated', kept: 'Final clip', trim: 'Only the extra generated frames are removed.',
  },
  fr: {
    photo: 'Rendu', standard: 'Équilibré', detail: 'Détails fins', alternative: 'Variation créative',
    edit: 'Méthode de retouche', retouch: 'Retoucher la prise', short: 'Clip court', follow: 'Suivre la gestuelle',
    motion: 'La vidéo guide la pose et le rythme. Les gestes peuvent varier.',
    video: 'Conservez la durée et le cadrage de la prise d’origine.',
    limits: '2 à 45 s · 24 à 60 i/s · 100 Mo max.',
    duration: 'Ajustez la durée de l’extrait dans la plage indiquée.',
    outside: 'Choisissez deux repères dans la vidéo, la fin après le début.',
    whole: 'Choisissez une durée en secondes entières ou changez de méthode.',
    generated: 'Génération', kept: 'Vidéo finale', trim: 'Seules les images générées en trop sont retirées.',
  },
  es: {
    photo: 'Acabado', standard: 'Equilibrado', detail: 'Detalles finos', alternative: 'Variación creativa',
    edit: 'Método de edición', retouch: 'Retocar la toma', short: 'Clip corto', follow: 'Seguir los gestos',
    motion: 'El video guía la postura y el ritmo. Los gestos pueden variar.',
    video: 'Conserva la duración y el encuadre de la toma original.',
    limits: '2–45 s · 24–60 fps · hasta 100 MB',
    duration: 'Ajusta el fragmento al intervalo de duración indicado.',
    outside: 'Elige dos puntos dentro del video, con el final después del inicio.',
    whole: 'Elige un número entero de segundos o cambia de método.',
    generated: 'Generación', kept: 'Video final', trim: 'Solo se recortan los fotogramas generados de más.',
  },
};
export const creatorMethodCopy = (locale: string) => content[locale.startsWith('fr') ? 'fr' : locale.startsWith('es') ? 'es' : 'en'];

export function creatorClipSummary(locale: string, timing: ClipTiming) {
  const copy = creatorMethodCopy(locale);
  if (timing.issue) return { error: copy[timing.issue] + (timing.issue === 'duration' ? ` (2–${timing.max} s)` : '') };
  if (!timing.seconds || !timing.generated) return {};
  const format = (n: number) => new Intl.NumberFormat(locale, { maximumFractionDigits: 6 }).format(n);
  const clip = `${copy.kept} ${format(timing.seconds)} s`;
  return { text: timing.seconds === timing.generated ? clip
    : `${copy.generated} ${format(timing.generated)} s · ${clip}. ${copy.trim}` };
}
