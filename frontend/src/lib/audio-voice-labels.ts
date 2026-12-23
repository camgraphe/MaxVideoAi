import type { AudioLanguage, AudioMood, AudioVoiceDelivery, AudioVoiceGender, AudioVoiceProfile } from './audio-generation';

type VoiceLabels = {
  languageLabels: Record<AudioLanguage, string>;
  pronunciationHint: string;
  genderLabels: Record<AudioVoiceGender, string>;
  profileLabels: Record<AudioVoiceProfile, string>;
  deliveryLabels: Record<AudioVoiceDelivery, string>;
};

/** Voice controls and Studio quote summaries must use the same labels. */
export const voiceLabels: Record<'en' | 'fr' | 'es', VoiceLabels> = {
  en: {
    languageLabels: { auto: 'Auto-detect', english: 'English', french: 'French', spanish: 'Spanish', german: 'German' },
    pronunciationHint: 'Guides pronunciation. Write the script in the language you want to hear.',
    deliveryLabels: { natural: 'Natural', cinematic: 'Cinematic', trailer: 'Trailer', intimate: 'Intimate' },
    profileLabels: { balanced: 'Balanced', warm: 'Warm', bright: 'Bright', deep: 'Deep' },
    genderLabels: { female: 'Feminine', male: 'Masculine', neutral: 'Neutral' },
  },
  fr: {
    languageLabels: { auto: 'Langue auto', english: 'Anglais', french: 'Français', spanish: 'Espagnol', german: 'Allemand' },
    pronunciationHint: 'La langue guide la prononciation. Écrivez le texte dans la langue souhaitée.',
    deliveryLabels: { natural: 'Naturelle', cinematic: 'Cinéma', trailer: 'Bande-annonce', intimate: 'Intime' },
    profileLabels: { balanced: 'Équilibré', warm: 'Chaleureux', bright: 'Clair', deep: 'Profond' },
    genderLabels: { female: 'Féminine', male: 'Masculine', neutral: 'Neutre' },
  },
  es: {
    languageLabels: { auto: 'Idioma auto', english: 'Inglés', french: 'Francés', spanish: 'Español', german: 'Alemán' },
    pronunciationHint: 'El idioma guía la pronunciación. Escribe el texto en el idioma que quieres escuchar.',
    deliveryLabels: { natural: 'Natural', cinematic: 'Cine', trailer: 'Tráiler', intimate: 'Íntima' },
    profileLabels: { balanced: 'Equilibrado', warm: 'Cálido', bright: 'Brillante', deep: 'Profundo' },
    genderLabels: { female: 'Femenina', male: 'Masculina', neutral: 'Neutra' },
  },
};

export const audioMoodLabels: Record<'en' | 'fr' | 'es', Record<AudioMood, string>> = {
  fr: { epic: 'Épique', tense: 'Suspense', intimate: 'Intime', dark: 'Sombre', dreamy: 'Onirique', 'sci-fi': 'Science-fiction', documentary: 'Documentaire' },
  en: { epic: 'Epic', tense: 'Suspense', intimate: 'Intimate', dark: 'Dark', dreamy: 'Dreamy', 'sci-fi': 'Science fiction', documentary: 'Documentary' },
  es: { epic: 'Épico', tense: 'Suspense', intimate: 'Íntimo', dark: 'Oscuro', dreamy: 'De ensueño', 'sci-fi': 'Ciencia ficción', documentary: 'Documental' },
};

export function presetVoiceName(id: string) {
  if (id === 'English_FriendlyPerson') return 'Friendly Person · EN';
  return id.split(/_(?:mixed|en|zh|es)(?:_|$)/)[0].split('_').map(part => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');
}
