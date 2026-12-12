import type { AppLocale } from '@/i18n/locales';
import { localizePathFromEnglish } from '@/lib/i18n/paths';
import { isCreatorPublicPathAvailable } from '@/lib/toolbox/creator-availability';
import { ANGLE_ORBIT_ASSETS } from '../angle/landing/angle-landing-assets';
import results from '../creator-marketing/creator-results.json';

// Project only approved stills. The two full clips and original files stay in the individual guides.
export function toolProof(locale: AppLocale) {
  const t = (en: string, fr: string, es: string) => ({ en, fr, es })[locale];
  const pairs = [
    {
      id: 'angle',
      title: t('Camera angle', 'Angle de vue', 'Ángulo de cámara'),
      action: t('Change the camera angle', 'Changer l’angle de caméra', 'Cambiar el ángulo de cámara'),
      before: ANGLE_ORBIT_ASSETS.storyboard.source,
      after: ANGLE_ORBIT_ASSETS.storyboard.output,
      altBefore: t(
        'A man on a coastal road, seen at eye level.',
        'Un homme sur une route côtière, filmé à hauteur de regard.',
        'Un hombre en una carretera costera, a la altura de los ojos.',
      ),
      altAfter: t(
        'A high angle reveals the curve of the road.',
        'La vue en plongée révèle le virage de la route.',
        'La toma en picado muestra la curva de la carretera.',
      ),
    },
    {
      id: 'product-photo-editor',
      title: t('Product photo', 'Photo produit', 'Foto de producto'),
      action: t('Restyle a product photo', 'Retoucher une photo de produit', 'Editar una foto de producto'),
      before: results.photo.source.variants[1].src,
      after: results.photo.result.variants[1].src,
      altBefore: t(
        'A white sneaker on a gray background.',
        'Une basket blanche sur fond gris.',
        'Una zapatilla blanca sobre un fondo gris.',
      ),
      altAfter: t(
        'The sneaker on a lit plinth in a blue set.',
        'La basket sur un socle éclairé, dans un décor bleu.',
        'La zapatilla sobre una base iluminada en un set azul.',
      ),
    },
    {
      id: 'product-video-editor',
      title: t('Video edit', 'Vidéo produit', 'Edición de video'),
      action: t(
        'Watch both product videos',
        'Comparer les deux vidéos produit',
        'Comparar los dos videos de producto',
      ),
      before: results.video.source.poster,
      after: results.video.result.poster,
      altBefore: t(
        'A frame of a wristwatch against a blue backdrop.',
        'Image tirée du plan de la montre sur fond bleu.',
        'Fotograma de un reloj sobre un fondo azul.',
      ),
      altAfter: t(
        'The edited shot with a red eclipse behind the watch.',
        'Le plan modifié avec une éclipse rouge derrière la montre.',
        'En la toma editada, un eclipse rojo aparece detrás del reloj.',
      ),
    },
  ]
    .filter((pair) => isCreatorPublicPathAvailable('/tools/' + pair.id))
    .map((pair) => ({
      ...pair,
      href: localizePathFromEnglish(locale, '/tools/' + pair.id),
    }));

  return {
    pairs,
    label: t('Compare tool examples', 'Comparer les exemples des outils', 'Comparar ejemplos de las herramientas'),
    before: t('Original', 'Avant', 'Antes'),
    after: t('Result', 'Après', 'Después'),
  };
}
