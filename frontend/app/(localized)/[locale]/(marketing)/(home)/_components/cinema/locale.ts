import type { AppLocale } from '@/i18n/locales';

export type Language = { locale: AppLocale };
export const words = (locale: AppLocale) => (en: string, fr: string, es: string) =>
  locale === 'fr' ? fr : locale === 'es' ? es : en;

export function heroCopy(locale: AppLocale) {
  const t = words(locale);
  return {
    eyebrow: t('The latest AI models. No subscription.', 'Les derniers modèles IA. Paiement à l’usage.', 'Los últimos modelos de IA. Paga por lo que usas.'),
    title: t('AI video.', 'La vidéo IA.', 'Video con IA.'),
    ending: t('Pay as you go.', 'Sans abonnement.', 'Sin suscripción.'),
    intro: t('Turn a prompt, photo or clip into a video. See the price before you generate.',
      'Créez une vidéo à partir d’un texte, d’une photo ou d’un clip. Vérifiez le prix avant de lancer la génération.',
      'Crea un video a partir de un texto, una foto o un clip. Consulta el precio antes de generar.'),
    create: t('Create a video', 'Créer une vidéo', 'Crear un video'),
    examples: t('Explore examples', 'Voir les exemples', 'Ver ejemplos'),
    play: t('Play reel', 'Lecture', 'Reproducir'),
    pause: t('Pause', 'Pause', 'Pausar'),
    retry: t('Retry', 'Réessayer', 'Reintentar'),
    watch: t('Watch', 'Voir', 'Ver'),
    all: t('All models', 'Tous les modèles', 'Ver modelos'),
    clip: t('New 5s clip', 'Clip de 5 s', 'Clip de 5 s'),
    image: t('Image to video', 'Image en vidéo', 'Imagen a video'),
    text: t('Text to video', 'Texte en vidéo', 'Texto a video'),
    audio: t('Audio on', 'Avec son', 'Con audio'),
    silent: t('Audio off', 'Sans son', 'Sin audio'),
    check: t('Check price', 'Voir le prix', 'Ver precio'),
    estimate: t('Est.', 'Estim.', 'Est.'),
    sample: t('Sample estimate in USD for a new clip. Check the current price in the app.',
      'Exemple en dollars US pour un nouveau clip. Vérifiez le tarif actuel dans l’application.',
      'Ejemplo en USD para un nuevo clip. Consulta el precio actual en la app.'),
  };
}
