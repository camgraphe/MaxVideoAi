const en = {
  source: 'Choose a video', range: '3–10 s', effects: 'Synced effects', sourceSound: 'Replaces the original sound.',
  voice: 'Voice-over', music: 'Music', track: 'Separate audio file', layers: 'Tracks', optional: 'Effects (optional)',
  prompt: 'Sound effects', promptHint: 'Describe what you want to hear. For example, footsteps on gravel, then the click of a lock.',
  scriptHint: 'Write the words to hear during this shot.', settings: 'Mix settings', duration: 'Choose a video lasting 3 to 10 seconds.',
  write: 'Write the sounds', ask: 'Ask me what happens in the shot, then write a short prompt for synchronized effects. Exclude dialogue, singing and music.',
  timing: 'Fit to video', fit: 'Shorten my voice-over to fit the video length. Keep only the words to say. Ask for the duration if you need it.',
  slow: 'Quiet', balanced: 'Balanced', strong: 'Intense', layerIntensity: 'Intensity',
};
const fr: typeof en = {
  source: 'Choisir une vidéo', range: '3 à 10 s', effects: 'Bruitages synchronisés', sourceSound: 'Le son d’origine sera remplacé.',
  voice: 'Voix off', music: 'Musique', track: 'Fichier audio séparé', layers: 'Pistes', optional: 'Bruitages (facultatif)',
  prompt: 'Bruitages', promptHint: 'Quels sons veux-tu entendre ? Par exemple, des pas sur le gravier puis le déclic d’une serrure.',
  scriptHint: 'Écris les mots à prononcer pendant le plan.', settings: 'Réglages du mix', duration: 'Choisis une vidéo de 3 à 10 secondes.',
  write: 'Décrire les sons', ask: 'Demande-moi ce qui se passe à l’image, puis écris un prompt court pour des bruitages synchronisés. Exclus les dialogues, le chant et la musique.',
  timing: 'Adapter au plan', fit: 'Raccourcis ma voix off pour qu’elle tienne dans la durée du plan. Garde uniquement les mots à dire. Demande-moi la durée si tu en as besoin.',
  slow: 'Discrète', balanced: 'Équilibrée', strong: 'Intense', layerIntensity: 'Intensité',
};
const es: typeof en = {
  source: 'Elegir un video', range: '3 a 10 s', effects: 'Efectos sincronizados', sourceSound: 'Se sustituirá el sonido original.',
  voice: 'Voz en off', music: 'Música', track: 'Archivo de audio aparte', layers: 'Pistas', optional: 'Efectos (opcional)',
  prompt: 'Efectos de sonido', promptHint: '¿Qué quieres escuchar? Por ejemplo, pasos sobre la grava y después el clic de una cerradura.',
  scriptHint: 'Escribe las palabras que se dirán durante el plano.', settings: 'Ajustes de mezcla', duration: 'Elige un video de 3 a 10 segundos.',
  write: 'Describir sonidos', ask: 'Pregúntame qué ocurre en el plano y escribe una descripción breve para crear efectos sincronizados. Excluye el diálogo, el canto y la música.',
  timing: 'Ajustar al plano', fit: 'Acorta mi voz en off para ajustarla a la duración del plano. Deja solo el texto hablado. Pregúntame la duración si es necesario.',
  slow: 'Sutil', balanced: 'Equilibrada', strong: 'Intensa', layerIntensity: 'Intensidad',
};
export function audioSoundtrackCopy(locale: string) {
  return locale.startsWith('fr') ? fr : locale.startsWith('es') ? es : en;
}
