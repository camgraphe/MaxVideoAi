import type { AUDIO_ELEVEN_VOICES } from '@/lib/audio-eleven-voices';

// Localized listening cues are derived from the reviewed stock voice descriptions.
const cues: Record<typeof AUDIO_ELEVEN_VOICES[number]['name'], [string, string, string]> = {
  Alice: ['Clear, engaging', 'Claire et vivante', 'Clara y expresiva'],
  Bill: ['Friendly storyteller', 'Récit chaleureux', 'Narración cercana'],
  Brian: ['Resonant narration', 'Narration posée', 'Narración resonante'],
  Callum: ['Gravelly, unsettling', 'Rocailleuse, inquiétante', 'Áspera, inquietante'],
  Charlie: ['Confident energy', 'Énergique et sûre', 'Enérgica y segura'],
  Chris: ['Natural, direct', 'Naturelle et directe', 'Natural y directa'],
  Daniel: ['Broadcast news', 'Journal parlé', 'Informativos'],
  Eric: ['Smooth tenor', 'Ténor fluide', 'Tenor suave'],
  George: ['Warm resonance', 'Timbre chaleureux', 'Timbre cálido'],
  Jessica: ['Playful', 'Enjouée', 'Juguetona'],
  Laura: ['Upbeat, quirky', 'Vive et décalée', 'Alegre y original'],
  Liam: ['Warm, short-form', 'Chaleureuse et rythmée', 'Cálida y dinámica'],
  Lily: ['Velvety narration', 'Narration veloutée', 'Narración aterciopelada'],
  Matilda: ['Professional alto', 'Alto professionnel', 'Contralto profesional'],
  River: ['Relaxed, conversational', 'Conversation détendue', 'Conversación relajada'],
  Roger: ['Casual conversation', 'Conversation spontanée', 'Conversación informal'],
  Sarah: ['Reassuring, confident', 'Assurée et rassurante', 'Segura y tranquilizadora'],
  Will: ['Laid-back', 'Décontractée', 'Desenfadada'],
};

const tone: typeof cues = {
  Alice: ['Clear', 'Claire', 'Clara'], Bill: ['Warm', 'Chaleureuse', 'Cálida'], Brian: ['Steady', 'Posée', 'Serena'],
  Callum: ['Gravelly', 'Rocailleuse', 'Áspera'], Charlie: ['Confident', 'Assurée', 'Segura'], Chris: ['Natural', 'Naturelle', 'Natural'],
  Daniel: ['Broadcast', 'Journal', 'Informativa'], Eric: ['Tenor', 'Ténor', 'Tenor'], George: ['Resonant', 'Sonore', 'Sonora'],
  Jessica: ['Playful', 'Enjouée', 'Juguetona'], Laura: ['Upbeat', 'Vive', 'Alegre'], Liam: ['Warm', 'Chaleureuse', 'Cálida'],
  Lily: ['Velvety', 'Veloutée', 'Suave'], Matilda: ['Alto', 'Alto', 'Contralto'], River: ['Relaxed', 'Détendue', 'Relajada'],
  Roger: ['Casual', 'Spontanée', 'Espontánea'], Sarah: ['Reassuring', 'Rassurante', 'Tranquila'], Will: ['Laid-back', 'Décontractée', 'Desenfadada'],
};

export function voiceCue(name:typeof AUDIO_ELEVEN_VOICES[number]['name'],locale:string, compact = false) {
  return (compact ? tone : cues)[name][locale.startsWith('fr') ? 1 : locale.startsWith('es') ? 2 : 0];
}
