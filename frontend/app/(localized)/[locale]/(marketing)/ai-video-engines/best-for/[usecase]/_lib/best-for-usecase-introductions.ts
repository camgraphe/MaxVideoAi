import type { AppLocale } from '@/i18n/locales';
import { text, type LocalizedText } from './best-for-editorial-copy';

const introductions: Record<string, LocalizedText> = {
  'image-to-video': text(
    'Use Wan 3 to guide the motion between two stills. Try MAGI-2 to time a reveal with sound.',
    'Avec Wan 3, guidez le mouvement entre deux images. Essayez MAGI-2 pour faire apparaître un objet au moment où un bruit retentit.',
    'Usa Wan 3 para guiar el movimiento entre dos fotos. Prueba MAGI-2 para sincronizar la aparición de un objeto con un sonido.',
  ),
  'cinematic-realism': text(
    'Use Seedance 2.5 to check continuity in a Draft, Kling 4.0 to time each cut or HappyWan for a take of up to 45 seconds.',
    'Essayez Seedance 2.5 pour vérifier les raccords sur un brouillon, Kling 4.0 pour régler la durée de chaque plan ou HappyWan pour filmer jusqu’à 45 secondes.',
    'Prueba Seedance 2.5 para revisar la continuidad en un borrador, Kling 4.0 para definir los cortes o HappyWan para una toma de hasta 45 segundos.',
  ),
  'character-reference': text(
    'Start with a portrait in Seedance 2.5. If you already have the footage, MAGI-2 can change the character across cuts.',
    'Partez d’un portrait dans Seedance 2.5. Vous avez déjà le film ? MAGI-2 peut changer le personnage sur plusieurs plans.',
    'Empieza con un retrato en Seedance 2.5. Si ya tienes el video, MAGI-2 puede cambiar al personaje en varias tomas.',
  ),
  'reference-to-video': text(
    'Reference-to-video lets you combine a portrait, a camera move from a clip and a recorded voice in a new scene. Open the source files below each film.',
    'Un portrait pour le personnage, un extrait vidéo pour le mouvement de caméra, un enregistrement pour la voix. Avec ces références, vous gardez le choix du premier plan.',
    'Usa un retrato para el personaje, un video para el movimiento de cámara o una grabación para la voz. Con estas referencias, aún puedes decidir cómo empieza la toma.',
  ),
  'multi-shot-video': text(
    'Kling 4.0 lets you time each shot. HappyWan gives you up to 45 seconds for the whole sequence.',
    'Kling 4.0 permet de choisir la durée de chaque plan. Avec HappyWan, la séquence peut durer jusqu’à 45 secondes.',
    'Kling 4.0 permite definir la duración de cada toma. Con HappyWan puedes crear una secuencia de hasta 45 segundos.',
  ),
  '4k-video': text(
    'Direct timed shots in 4K SDR with Kling 4.0, or pick a 480p Draft in Seedance 2.5 and finish that take in 4K.',
    'Réglez la durée des plans en 4K SDR avec Kling 4.0, ou validez un brouillon en 480p dans Seedance 2.5 avant de le finaliser en 4K.',
    'Define la duración de cada toma en 4K SDR con Kling 4.0 o elige un borrador de Seedance 2.5 a 480p y finalízalo en 4K.',
  ),
  'ads': text(
    'Try MAGI-2 with two photos, one of the person and one of the product. Then watch the first two seconds on mute.',
    'Avec MAGI-2, associez un portrait à une photo du produit. Testez ensuite les deux premières secondes sans le son.',
    'Prueba MAGI-2 con dos fotos, una de la persona y otra del producto. Mira los primeros dos segundos sin sonido.',
  ),
  'ugc-ads': text(
    'For a short line to camera, try MiniMax H3. For a longer hands-on demonstration, try HappyWan.',
    'Pour une réplique face caméra, essayez MiniMax H3. Pour montrer le produit en action plus longtemps, passez à HappyWan.',
    'Prueba MiniMax H3 para una frase frente a cámara y HappyWan para una demostración más larga.',
  ),
  'product-videos': text(
    'Try MAGI-2 to put a product in someone’s hands. Use Wan 3 when the closing shot has to match a photo.',
    'Essayez MAGI-2 pour mettre un produit en situation. Choisissez Wan 3 pour finir le plan sur une photo précise.',
    'Prueba MAGI-2 para mostrar un producto en uso. Elige Wan 3 si la toma debe terminar con una foto específica.',
  ),
  'lipsync-dialogue': text(
    'Try MiniMax H3 for a single line. Use Kling 4.0 to cut between two speakers and direct the pauses.',
    'Essayez MiniMax H3 pour une réplique. Avec Kling 4.0, découpez le dialogue entre deux personnages et placez les silences.',
    'Prueba MiniMax H3 para una frase. Con Kling 4.0 puedes alternar entre dos personas y marcar las pausas.',
  ),
  'fast-drafts': text(
    'Use Seedance 2.5 Flash for quick variations or Wan 3 for a two-second motion test. Check both quotes before you generate.',
    'Essayez Seedance 2.5 Flash pour explorer des variantes ou Wan 3 pour tester un mouvement en deux secondes. Vérifiez le prix avant de générer.',
    'Prueba variantes con Seedance 2.5 Flash o ensaya un movimiento de dos segundos en Wan 3. Revisa el precio antes de generar.',
  ),
  'stylized-anime': text(
    'Give Seedance 2.5 your own artwork. Watch the line and color as the character turns, then compare the same move in Kling 4.0.',
    'Animez votre dessin dans Seedance 2.5. Observez le trait et les couleurs pendant une rotation, puis comparez avec Kling 4.0.',
    'Anima tu ilustración en Seedance 2.5. Observa el trazo y el color al girar el personaje y compara el movimiento con Kling 4.0.',
  ),
};

export function getUsecaseIntroduction(slug: string, locale: AppLocale) {
  return introductions[slug]?.[locale];
}
