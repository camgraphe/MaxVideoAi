const en = {
  source: 'Video to refocus', shortClip: 'Choose a video at least 1 second long.', longClip: 'Choose a passage of 1–30 seconds.',
  photoSource: 'Photo to refocus', divider: 'Move before and after divider',
  clip: 'Selected passage', editClip: 'Edit passage', whole: 'Use whole video',
  excerptHint: 'The price will be calculated for the selected passage.',
  unavailable: 'Focus correction is temporarily unavailable.',
  before: 'Before · Original', after: 'After · Corrected', compare: 'Before / after',
  strength: 'Correction strength', normal: 'Normal', strong: 'Strong',
};
const fr: typeof en = {
  source: 'Plan à corriger', shortClip: 'Choisissez une vidéo d’au moins 1 seconde.', longClip: 'Choisissez un passage de 1 à 30 secondes.',
  photoSource: 'Photo à corriger', divider: 'Déplacer la séparation avant et après',
  clip: 'Passage sélectionné', editClip: 'Modifier le passage', whole: 'Utiliser la vidéo entière',
  excerptHint: 'Le prix sera calculé pour le passage sélectionné.',
  unavailable: 'La correction de mise au point est temporairement indisponible.',
  before: 'Avant · Original', after: 'Après · Corrigé', compare: 'Avant / après',
  strength: 'Intensité de la correction', normal: 'Normale', strong: 'Forte',
};
const es: typeof en = {
  source: 'Plano que quieres corregir', shortClip: 'Elige un vídeo de al menos 1 segundo.', longClip: 'Elige un fragmento de entre 1 y 30 segundos.',
  photoSource: 'Foto que quieres corregir', divider: 'Mover la separación del antes y el después',
  clip: 'Fragmento seleccionado', editClip: 'Editar fragmento', whole: 'Usar el vídeo completo',
  excerptHint: 'El precio se calculará para el fragmento seleccionado.',
  unavailable: 'La corrección de enfoque no está disponible temporalmente.',
  before: 'Antes · Original', after: 'Después · Corregido', compare: 'Antes / después',
  strength: 'Intensidad de la corrección', normal: 'Normal', strong: 'Fuerte',
};
export const videoFocusWorkspaceCopy = (locale: string) => locale.startsWith('fr') ? fr : locale.startsWith('es') ? es : en;
