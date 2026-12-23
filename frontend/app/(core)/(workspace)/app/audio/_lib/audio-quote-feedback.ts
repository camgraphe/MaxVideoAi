import { audioCreationCopy } from './audio-creation-copy';

const hints = {
  unavailable: ['This option is unavailable. Try another setting.', 'Cette option est indisponible. Essayez un autre réglage.', 'Esta opción no está disponible. Prueba otro ajuste.'],
  access: ['Sign in again to check the price.', 'Reconnectez-vous pour vérifier le prix.', 'Vuelve a iniciar sesión para comprobar el precio.'],
  source: ['Choose an accessible video from 3 to 10 seconds.', 'Choisissez une vidéo accessible de 3 à 10 secondes.', 'Elige un vídeo disponible de 3 a 10 segundos.'],
  reference: ['Choose an accessible MP3 or WAV with one clear voice.', 'Choisissez un MP3 ou WAV accessible avec une seule voix.', 'Elige un MP3 o WAV disponible con una sola voz.'],
  duration: ['Choose a supported length.', 'Choisissez une durée proposée.', 'Elige una duración disponible.'],
  music: ['Check the musical direction and lyrics.', 'Vérifiez la direction musicale et les paroles.', 'Revisa la dirección musical y la letra.'],
  voice: ['Check the voice and recording settings.', 'Vérifiez la voix et les réglages audio.', 'Revisa la voz y los ajustes de audio.'],
} as const;

/** Supplier details and machine error codes stay out of the composer. */
export function audioQuoteFeedback(error: { code: string; status: number }, locale: string) {
  const { code, status } = error;
  const message = status === 401 ? hints.access
    : code === 'audio_provider_unavailable' ? hints.unavailable
    : code.startsWith('source_') ? hints.source
    : code.startsWith('voice_sample') || code === 'voice_reference_unsupported' ? hints.reference
    : code.includes('duration') ? hints.duration
    : code.startsWith('song_') || code === 'lyrics_unsupported' ? hints.music
    : /^(voice_|seed_audio_|eleven_|audio_voice_)/.test(code) ? hints.voice
    : null;
  return message ? message[locale.startsWith('fr') ? 1 : locale.startsWith('es') ? 2 : 0] : audioCreationCopy(locale).quoteError;
}
