const en = {
  title: 'Fix Video Focus', source: 'Video to refocus', hint: 'Use the camera original or select the passage that looks soft.',
  unavailable: 'Focus correction is temporarily unavailable.',
  strength: 'Correction strength', normal: 'Normal', strong: 'Strong',
  disclosure: 'Topaz Proteus helps recover definition in a slightly out-of-focus shot. Check fine details after processing.',
  range: 'MP4 or MOV, 1–60 seconds for a whole clip or up to 30 seconds for a selected passage. Up to 4K and 60 fps. Videos already in Media can be up to 100 MB.',
};
const fr: typeof en = {
  title: 'Corriger la mise au point', source: 'Plan à corriger', hint: 'Choisissez le fichier original ou sélectionnez le passage où le sujet est flou.',
  unavailable: 'La correction de mise au point est temporairement indisponible.',
  strength: 'Intensité de la correction', normal: 'Normale', strong: 'Forte',
  disclosure: 'Topaz Proteus aide à récupérer du détail sur un sujet légèrement flou. Vérifiez le plan après traitement.',
  range: 'MP4 ou MOV, de 1 à 60 secondes pour le clip entier ou jusqu’à 30 secondes pour un extrait. Jusqu’à 4K et 60 i/s. Les vidéos déjà dans Médias peuvent atteindre 100 Mo.',
};
const es: typeof en = {
  title: 'Corregir el enfoque', source: 'Plano que quieres corregir', hint: 'Usa el archivo original o selecciona el fragmento donde el sujeto está desenfocado.',
  unavailable: 'La corrección de enfoque no está disponible temporalmente.',
  strength: 'Intensidad de la corrección', normal: 'Normal', strong: 'Fuerte',
  disclosure: 'Topaz Proteus ayuda a recuperar definición en un plano ligeramente desenfocado. Revisa los detalles después del tratamiento.',
  range: 'MP4 o MOV, de 1 a 60 segundos para un clip completo o hasta 30 segundos para un fragmento. Hasta 4K y 60 fps. Los vídeos que ya están en Medios pueden ocupar hasta 100 MB.',
};
export const videoFocusWorkspaceCopy = (locale: string) => locale.startsWith('fr') ? fr : locale.startsWith('es') ? es : en;
