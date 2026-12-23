import type { AudioVoiceDelivery, AudioVoiceGender, AudioVoiceProfile } from './audio-generation';

type VoiceLabels = {
  genderLabels: Record<AudioVoiceGender, string>;
  profileLabels: Record<AudioVoiceProfile, string>;
  deliveryLabels: Record<AudioVoiceDelivery, string>;
};

/** Voice controls and Studio quote summaries must use the same labels. */
export const voiceLabels: Record<'en' | 'fr' | 'es', VoiceLabels> = {
  en: {
    deliveryLabels: { natural: 'Natural', cinematic: 'Cinematic', trailer: 'Trailer', intimate: 'Intimate' },
    profileLabels: { balanced: 'Balanced', warm: 'Warm', bright: 'Bright', deep: 'Deep' },
    genderLabels: { female: 'Feminine', male: 'Masculine', neutral: 'Neutral' },
  },
  fr: {
    deliveryLabels: { natural: 'Naturelle', cinematic: 'Cinéma', trailer: 'Bande-annonce', intimate: 'Intime' },
    profileLabels: { balanced: 'Équilibré', warm: 'Chaleureux', bright: 'Clair', deep: 'Profond' },
    genderLabels: { female: 'Féminine', male: 'Masculine', neutral: 'Neutre' },
  },
  es: {
    deliveryLabels: { natural: 'Natural', cinematic: 'Cine', trailer: 'Tráiler', intimate: 'Íntima' },
    profileLabels: { balanced: 'Equilibrado', warm: 'Cálido', bright: 'Brillante', deep: 'Profundo' },
    genderLabels: { female: 'Femenina', male: 'Masculina', neutral: 'Neutra' },
  },
};
