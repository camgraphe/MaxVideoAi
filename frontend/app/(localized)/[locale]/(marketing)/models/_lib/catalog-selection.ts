import type { AppLocale } from '@/i18n/locales';

// Editorial starting points, not a ranking. The catalog still filters against
// eligible cards and published pair pages before emitting any destinations.
export const launchPicks = ['kling-v4-5-preview', 'seedance-2-6', 'magi-2', 'seedance-2-5', 'happywan', 'seedance-2-6-flash'] as const;
export const featuredModels = [...launchPicks, 'wan-3', 'kling-v4'] as const;
export const featuredMatches = [
  ['MAGI-2 vs Seedance 2.5', 'magi-2', 'seedance-2-5'],
  ['HappyWan vs MAGI-2', 'happywan', 'magi-2'],
  ['HappyWan vs Seedance 2.5', 'happywan', 'seedance-2-5'],
  ['Seedance 2.5 vs Wan 3', 'seedance-2-5', 'wan-3'],
  ['HappyWan vs Kling 4.0', 'happywan', 'kling-v4'],
] as const;

export const isCatalogRefresh = () => process.env.MAXVIDEOAI_PUBLIC_PAGES === 'v3';

export function catalogSelection(locale: AppLocale) {
  const t = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  return {
    headlines: {
      all: undefined,
      video: t('AI video models', 'Modèles de vidéo IA', 'Modelos de video con IA'),
      image: t('AI image models', 'Modèles de génération d’images IA', 'Modelos de imágenes con IA'),
    },
    intros: {
      video: t(
        'Compare clip lengths, resolution and prices. See which models can animate a photo, edit a clip or generate sound with your video.',
        'Comparez les durées, les résolutions et les prix. Repérez les modèles qui animent une photo, modifient un plan ou génèrent le son avec la vidéo.',
        'Compara la duración, la resolución y el precio. Descubre qué modelos animan fotos, editan videos o generan el audio junto con la escena.'
      ),
      image: t(
        'Create an image from a prompt or edit a photo. Compare reference limits, output sizes and the price per image.',
        'Créez une image à partir d’un texte ou retouchez une photo. Comparez le nombre de références autorisées, les formats et le prix par image.',
        'Crea una imagen a partir de texto o retoca una foto. Compara cuántas referencias puedes usar, los tamaños de salida y el precio por imagen.'
      ),
      all: t(
        'Start with what you have. Compare AI video and image models by input, clip length and price, then open a real example.',
        'Vous avez déjà une image, une vidéo ou une idée de scène ? Comparez les modèles IA selon vos fichiers, la durée et le prix, puis regardez le résultat.',
        '¿Ya tienes una imagen, un video o una idea? Compara modelos de IA según tus archivos, la duración y el precio. Mira ejemplos reales antes de elegir.'
      ),
    },
    tryLabel: t('Try', 'À essayer', 'Prueba'),
    cases: [
      ['cinematic-video', t('Cinematic video', 'Vidéo cinéma', 'Video cinematográfico'), t('Plan a sequence', 'Composer une séquence', 'Planifica una secuencia'), 'Seedance 2.5'],
      ['native-audio', t('Dialogue', 'Dialogue', 'Diálogo'), t('Generate speech with the scene', 'Générer le son avec la scène', 'Genera la escena con voces'), 'MAGI-2'],
      ['fast-drafts', t('Quick drafts', 'Premiers essais', 'Borradores rápidos'), t('Test a short shot', 'Tester un plan court', 'Prueba una toma corta'), 'Seedance 2.5 Flash'],
      ['image-to-video', t('Image to video', 'Image en vidéo', 'De imagen a video'), t('Animate a still', 'Animer une photo', 'Anima una foto'), 'Wan 3'],
      ['product-ads', t('Product ads', 'Publicité produit', 'Anuncios de productos'), t('Use product references', 'Utiliser des photos produit', 'Usa fotos del producto'), 'MAGI-2'],
      ['prompt-control', t('Multiple shots', 'Plusieurs plans', 'Varias tomas'), t('Direct each shot', 'Diriger chaque plan', 'Dirige cada toma'), 'Kling 4.0'],
      ['longest-duration', t('Longer clips', 'Clips plus longs', 'Clips más largos'), t('Up to 45 seconds', 'Jusqu’à 45 secondes', 'Hasta 45 segundos'), 'HappyWan'],
      ['best-value', t('Compare costs', 'Comparer les coûts', 'Compara precios'), t('Check a short draft first', 'Chiffrer un essai court', 'Cotiza primero una prueba corta'), 'Wan 3'],
    ],
    picks: {
      'wan-3': {
        reason: t('Image to video', 'Image en vidéo', 'De imagen a video'),
        detail: t('Start with a photo and direct the motion', 'Animer une photo et guider le mouvement', 'Anima una foto y dirige el movimiento'),
      },
      'seedance-2-5': {
        reason: t('Reference video', 'Vidéo avec références', 'Video con referencias'),
        detail: t('Guide a sequence with images or clips', 'Guider une séquence avec des images ou des clips', 'Guía una secuencia con imágenes o clips'),
      },
    },
  };
}

export function catalogFaq(locale: AppLocale) {
  const t = (en: string, fr: string, es: string) => locale === 'fr' ? fr : locale === 'es' ? es : en;
  return [
    {
      question: t('Which AI video model should I start with?', 'Quel modèle de vidéo IA choisir pour commencer ?', '¿Qué modelo de video con IA puedo probar primero?'),
      answer: t(
        'For a photo you want to animate, try Wan 3. For a sequence guided by several references, compare Seedance 2.5 and MAGI-2. Kling 4.0 lets you direct individual shots. Open the examples to see how each model handles movement.',
        'Pour animer une photo, essayez Wan 3. Pour guider une séquence avec plusieurs références, comparez Seedance 2.5 et MAGI-2. Avec Kling 4.0, vous pouvez diriger chaque plan. Les exemples montrent comment chaque modèle restitue le mouvement.',
        'Para animar una foto, prueba Wan 3. Si tienes varias referencias, compara Seedance 2.5 y MAGI-2. Con Kling 4.0 puedes dirigir cada toma. Revisa los ejemplos para ver cómo se mueve el sujeto en cada modelo.'
      ),
    },
    {
      question: t('Can I edit an existing video with AI?', 'Peut-on modifier une vidéo existante avec l’IA ?', '¿Puedo editar un video con IA?'),
      answer: t(
        'Yes. In a video-to-video model such as MAGI-2, upload the clip and describe the change. To replace a character, add a reference image and specify what to keep, such as the camera movement and the background.',
        'Oui. Avec un modèle vidéo vers vidéo comme MAGI-2, importez le clip et décrivez la modification. Pour remplacer un personnage, ajoutez son image de référence et précisez ce qui doit rester, par exemple le mouvement de caméra et le décor.',
        'Sí. En un modelo de video a video como MAGI-2, sube el clip y describe el cambio. Para sustituir a un personaje, agrega una imagen de referencia e indica qué quieres conservar, como el movimiento de cámara y el fondo.'
      ),
    },
    {
      question: t('Is native audio the same as lip sync?', 'Quelle différence entre son natif et synchronisation labiale ?', '¿El audio nativo y la sincronización labial son lo mismo?'),
      answer: t(
        'Native audio is generated with the scene. MAGI-2, for example, can generate dialogue and background sound. Lip sync matches mouth movements to speech. Check the specific model and input mode for each feature.',
        'Le son natif est créé avec la scène. MAGI-2 peut par exemple générer les dialogues et l’ambiance sonore. La synchronisation labiale adapte le mouvement des lèvres à la voix. Vérifiez les fonctions disponibles pour le modèle et le mode choisis.',
        'El audio nativo se genera junto con la escena. Por ejemplo, MAGI-2 puede crear diálogos y sonido ambiente. La sincronización labial ajusta el movimiento de los labios a la voz. Revisa qué admite cada modelo y modo.'
      ),
    },
    {
      question: t('How much does an AI video cost?', 'Combien coûte une vidéo générée par IA ?', '¿Cuánto cuesta generar un video con IA?'),
      answer: t(
        'The price depends on the model, duration, resolution and options such as sound. Compare the same settings across models in the app. You see the price before you confirm each generation.',
        'Le prix dépend du modèle, de la durée, de la résolution et des options comme le son. Comparez les mêmes réglages dans l’application. Le montant s’affiche avant de confirmer chaque génération.',
        'El precio depende del modelo, la duración, la resolución y las opciones de audio. Compara los modelos con la misma configuración en la aplicación. Verás el precio antes de confirmar cada generación.'
      ),
    },
    {
      question: t('How long can a generated video be?', 'Quelle durée peut atteindre une vidéo IA ?', '¿Cuánto puede durar un video generado con IA?'),
      answer: t(
        'For a new clip, MAGI-2 supports up to 30 seconds. HappyWan and Kling 4.5 Preview go up to 45 seconds. Kling 4.5 Preview starts from text or an opening image and includes sound.',
        'Pour une nouvelle vidéo, MAGI-2 va jusqu’à 30 secondes. HappyWan et Kling 4.5 Preview vont jusqu’à 45 secondes. Avec Kling 4.5 Preview, partez d’un texte ou d’une première image. Le son est inclus.',
        'Para un video nuevo, MAGI-2 admite hasta 30 segundos. HappyWan y Kling 4.5 Preview llegan a 45 segundos. Con Kling 4.5 Preview puedes partir de un texto o de una imagen inicial. El audio viene incluido.'
      ),
    },
    {
      question: t('Where can I see videos and the prompts behind them?', 'Où voir des vidéos IA et les prompts utilisés ?', '¿Dónde puedo ver videos con los prompts que se usaron?'),
      answer: t(
        'Open Examples, choose a model and select a film. Its video page shows the available prompt and settings, so you can adapt the shot to your own project.',
        'Dans la galerie, choisissez un modèle puis ouvrez un film. Sa fiche indique le prompt et les réglages disponibles pour adapter le plan à votre projet.',
        'En la galería, elige un modelo y abre un video. La página muestra el prompt y los ajustes disponibles para que puedas adaptar la toma a tu proyecto.'
      ),
    },
    {
      question: t('When should I use an image model first?', 'Quand commencer par un modèle d’image ?', '¿Cuándo conviene empezar con un modelo de imagen?'),
      answer: t(
        'Use an image model to settle on a character, a product or a composition. Then use that still as a starting frame in an image-to-video model and describe what should move.',
        'Un modèle d’image permet de fixer l’apparence d’un personnage, d’un produit ou d’un décor. Utilisez ensuite cette image comme première image de la vidéo et décrivez le mouvement souhaité.',
        'Usa un modelo de imagen para definir el personaje, el producto o la composición. Después, usa esa imagen como primer fotograma de un video y describe el movimiento que quieres.'
      ),
    },
  ];
}
