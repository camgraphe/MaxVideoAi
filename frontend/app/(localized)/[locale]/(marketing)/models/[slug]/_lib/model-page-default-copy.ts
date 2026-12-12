import type { AppLocale } from '@/i18n/locales';

export const DEFAULT_VIDEO_TROUBLESHOOTING = [
  'If results vary too much, describe one subject, one action, the camera position and the light. Change one detail at a time.',
  'If the motion looks unnatural, slow down the action and ask for a single camera move. Remove unnecessary props.',
  'If the colors change between shots, specify the palette and lighting. Add a reference image if the model accepts one.',
  'If letters are distorted, leave room in the frame and add the exact wording during editing.',
  'If the dialogue falls out of sync, shorten the line and leave a pause before the next speaker.',
];

export const DEFAULT_VIDEO_TROUBLESHOOTING_BY_LOCALE: Record<AppLocale, string[]> = {
  en: DEFAULT_VIDEO_TROUBLESHOOTING,
  fr: [
    'Si les résultats varient trop, décrivez un sujet, une action, la position de la caméra et la lumière. Changez un seul détail à la fois.',
    'Si le mouvement manque de naturel, ralentissez l’action et demandez un seul mouvement de caméra. Retirez les accessoires inutiles.',
    'Si les couleurs changent d’un plan à l’autre, précisez la palette et l’éclairage. Ajoutez une image de référence si le modèle le permet.',
    'Si les lettres sont déformées, gardez de la place dans le cadre et ajoutez le texte au montage.',
    'Si le dialogue se décale, raccourcissez la réplique et prévoyez une pause avant la réponse.',
  ],
  es: [
    'Si los resultados varían demasiado, describe un sujeto, una acción, la posición de la cámara y la luz. Cambia un solo detalle a la vez.',
    'Si el movimiento se ve poco natural, reduce la velocidad de la acción y pide un solo movimiento de cámara. Quita los objetos innecesarios.',
    'Si los colores cambian entre tomas, especifica la paleta y la iluminación. Agrega una imagen de referencia si el modelo lo permite.',
    'Si las letras se deforman, deja espacio en el encuadre y agrega el texto al editar el video.',
    'Si el diálogo pierde sincronía, acorta la frase y deja una pausa antes de la respuesta.',
  ],
};

export const DEFAULT_VIDEO_TROUBLESHOOTING_NO_AUDIO_BY_LOCALE: Record<AppLocale, string[]> = {
  en: DEFAULT_VIDEO_TROUBLESHOOTING.filter((item) => !item.toLowerCase().includes('dialogue')),
  fr: DEFAULT_VIDEO_TROUBLESHOOTING_BY_LOCALE.fr.filter((item) => !item.toLowerCase().includes('dialogue')),
  es: DEFAULT_VIDEO_TROUBLESHOOTING_BY_LOCALE.es.filter((item) => !item.toLowerCase().includes('diálogo')),
};

export function getDefaultVideoTroubleshooting(locale: AppLocale, supportsAudio: boolean): string[] {
  if (supportsAudio) {
    return DEFAULT_VIDEO_TROUBLESHOOTING_BY_LOCALE[locale] ?? DEFAULT_VIDEO_TROUBLESHOOTING;
  }
  return DEFAULT_VIDEO_TROUBLESHOOTING_NO_AUDIO_BY_LOCALE[locale] ?? DEFAULT_VIDEO_TROUBLESHOOTING_NO_AUDIO_BY_LOCALE.en;
}

export const DEFAULT_VIDEO_SAFETY = [
  'Don’t generate real people or public figures (celebrities, politicians, etc.).',
  'No minors, sexual content, hateful content, or graphic violence.',
  'Don’t use someone’s likeness without consent.',
  'Some prompts and reference images may be blocked — generic characters and scenes are fine.',
];

export const DEFAULT_GENERIC_SAFETY = DEFAULT_VIDEO_SAFETY;

const DEFAULT_VIDEO_SAFETY_BY_LOCALE: Record<AppLocale, string[]> = {
  en: DEFAULT_VIDEO_SAFETY,
  fr: [
    'Ne générez pas de personnes réelles ni de personnalités publiques (célébrités, responsables politiques, etc.).',
    'Pas de mineurs, contenu sexuel, contenu haineux ou violence graphique.',
    "N'utilisez pas l'image ou la ressemblance d'une personne sans son consentement.",
    'Certains prompts et images de référence peuvent être bloqués ; les personnages et scènes génériques sont acceptés.',
  ],
  es: [
    'No generes personas reales ni figuras públicas (celebridades, políticos, etc.).',
    'Sin menores, contenido sexual, contenido de odio ni violencia gráfica.',
    'No uses la imagen o el parecido de una persona sin su consentimiento.',
    'Algunos prompts e imágenes de referencia pueden bloquearse; los personajes y escenas genéricos son aceptables.',
  ],
};

export function getDefaultGenericSafety(locale: AppLocale): string[] {
  return DEFAULT_VIDEO_SAFETY_BY_LOCALE[locale] ?? DEFAULT_VIDEO_SAFETY_BY_LOCALE.en;
}

export type DetailCopy = {
  backLabel: string;
  renderLinkLabel: string;
  relatedModelCta: string;
  examplesLinkLabel: string;
  pricingLinkLabel: string;
  overviewTitle: string;
  overview: {
    brand: string;
    engineId: string;
    slug: string;
    logoPolicy: string;
    platformPrice: string;
  };
  logoPolicies: {
    logoAllowed: string;
    textOnly: string;
  };
  promptsTitle: string;
  faqTitle: string;
  buttons: {
    pricing: string;
    launch: string;
  };
  breadcrumb: {
    home: string;
    models: string;
  };
};

export const DEFAULT_DETAIL_COPY: DetailCopy = {
  backLabel: '← Back to models',
  renderLinkLabel: 'View render →',
  relatedModelCta: 'View model →',
  examplesLinkLabel: 'See examples',
  pricingLinkLabel: 'Compare pricing',
  overviewTitle: 'Overview',
  overview: {
    brand: 'Brand',
    engineId: 'Engine ID',
    slug: 'Slug',
    logoPolicy: 'Logo policy',
    platformPrice: 'Live pricing updates inside the Generate workspace.',
  },
  logoPolicies: {
    logoAllowed: 'Logo usage permitted',
    textOnly: 'Text-only (wordmark)',
  },
  promptsTitle: 'Prompt ideas',
  faqTitle: 'FAQ',
  buttons: {
    pricing: 'Open Generate',
    launch: 'Launch workspace',
  },
  breadcrumb: {
    home: 'Home',
    models: 'Models',
  },
};

export const MODEL_OG_IMAGE_MAP: Record<string, string> = {
  'sora-2':
    'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/a5cbd8d3-33c7-47b5-8480-7f23aab89891-job_684c1b3d-2679-40d1-adb7-06151b3e8739.jpg',
  'sora-2-pro':
    'https://media.maxvideoai.com/renders/301cc489-d689-477f-94c4-0b051deda0bc/a5cbd8d3-33c7-47b5-8480-7f23aab89891-job_684c1b3d-2679-40d1-adb7-06151b3e8739.jpg',
  'veo-3-1': '/hero/veo-3-1-hero.jpg',
  'veo-3-1-fast': '/hero/veo-3-1-hero.jpg',
  'veo-3-1-lite': '/hero/veo-3-1-hero.jpg',
  'pika-text-to-video': '/hero/pika-22.jpg',
  'minimax-hailuo-02-text': '/hero/minimax-video01.jpg',
};
