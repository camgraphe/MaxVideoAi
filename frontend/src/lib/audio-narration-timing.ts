import { AUDIO_CINEMATIC_MAX_DURATION_SEC, AUDIO_MIN_DURATION_SEC, estimateVoiceScriptDurationSec } from './audio-generation';

/** A timing hint only. The speaker and the complete script stay under the user's control. */
export function audioNarrationWarning(script?: string | null, durationSec?: number | null, locale = 'en'): string | null {
  if (!script?.trim() || !durationSec || durationSec < AUDIO_MIN_DURATION_SEC || durationSec > AUDIO_CINEMATIC_MAX_DURATION_SEC) return null;
  const video = Math.round(durationSec);
  const voice = estimateVoiceScriptDurationSec(script);
  if (voice <= video) return null;
  if (locale.startsWith('fr')) return `Voix ≈ ${voice} s pour ${video} s de vidéo. Le prix couvre tout le texte, même si la fin est coupée.`;
  if (locale.startsWith('es')) return `Voz ≈ ${voice} s para ${video} s de vídeo. El precio incluye todo el texto, aunque se corte el final.`;
  return `About ${voice} s of speech for a ${video} s video. The price covers the full script even if the ending is cut off.`;
}
