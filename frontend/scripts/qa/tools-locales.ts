import { runLocaleFixtureSet, type LocaleFixture } from './locale-runtime-utils';

const TOOLS_INTERNAL_PATHS = [
  '/models',
  '/examples',
  '/blog',
  '/tools/storyboard',
  '/tools/recast',
  '/tools/video-restoration',
  '/tools/angle',
  '/tools/character-builder',
  '/tools/upscale',
  '/tools/background-removal',
];

const fixtures: LocaleFixture[] = [
  {
    englishPath: '/tools/recast',
    localizableInternalPaths: TOOLS_INTERNAL_PATHS,
    requiredTextByLocale: {
      fr: ['Changez le personnage d’une vidéo', 'Suivre la prise', 'Ouvrir Recast'],
      es: ['Cambia el personaje de un video', 'Seguir la toma', 'Abrir Recast'],
    },
    forbiddenTextByLocale: {
      fr: ['Recast a character in a video', 'Match the take'],
      es: ['Recast a character in a video', 'Match the take'],
    },
  },
  {
    englishPath: '/tools/video-restoration',
    localizableInternalPaths: TOOLS_INTERNAL_PATHS,
    requiredTextByLocale: {
      fr: ['Comment réparer votre vidéo', 'Grain qui scintille', 'Réglages et limites'],
      es: ['¿Cómo reparar tu video?', 'Grano que parpadea', 'Ajustes y límites'],
    },
    forbiddenTextByLocale: {
      fr: ['How can I fix my video?'], es: ['How can I fix my video?'],
    },
  },
  {
    englishPath: '/tools/storyboard',
    localizableInternalPaths: TOOLS_INTERNAL_PATHS,
    requiredTextByLocale: {
      fr: ['Comment créer un storyboard pour une vidéo IA', 'Essayer cette scène'],
      es: ['Cómo crear un storyboard para video con IA', 'Probar esta escena'],
    },
    forbiddenTextByLocale: {
      fr: ['How to make a storyboard for AI video'], es: ['How to make a storyboard for AI video'],
    },
  },
  {
    englishPath: '/tools/angle',
    localizableInternalPaths: TOOLS_INTERNAL_PATHS,
    requiredTextByLocale: {
      fr: ['Changez l’angle de caméra'],
      es: ['Cambia el ángulo de cámara'],
    },
    forbiddenTextByLocale: {
      fr: ['Change Camera Angle with AI from One Image'],
      es: ['Change Camera Angle with AI from One Image'],
    },
  },
  {
    englishPath: '/tools/character-builder',
    localizableInternalPaths: TOOLS_INTERNAL_PATHS,
    requiredTextByLocale: {
      fr: ['Des personnages IA cohérents'],
      es: ['Personajes IA consistentes'],
    },
    forbiddenTextByLocale: {
      fr: ['Consistent AI characters. Ready for their next scene.'],
      es: ['Consistent AI characters. Ready for their next scene.'],
    },
  },
  {
    englishPath: '/tools/upscale',
    localizableInternalPaths: TOOLS_INTERNAL_PATHS,
    requiredTextByLocale: {
      fr: ['Agrandissez vos images et vidéos'],
      es: ['Amplía imágenes y videos'],
    },
    forbiddenTextByLocale: {
      fr: [
        'AI image and video upscaler',
        'Upscale Studio',
        'Delivery asset',
        'Input',
        'Pricing',
        'Output',
        'One output, reused everywhere',
      ],
      es: [
        'AI image and video upscaler',
        'Upscale Studio',
        'Delivery asset',
        'Input',
        'Pricing',
        'Output',
        'One output, reused everywhere',
      ],
    },
  },
  {
    englishPath: '/tools/background-removal',
    localizableInternalPaths: TOOLS_INTERNAL_PATHS,
    requiredTextByLocale: {
      fr: ['Supprimez le fond de vos vidéos'],
      es: ['Elimina el fondo de tus videos'],
    },
    forbiddenTextByLocale: {
      fr: ['Remove the background from your video.'],
      es: ['Remove the background from your video.'],
    },
  },
];

runLocaleFixtureSet('tools', fixtures).catch((error) => {
  console.error('tools locale check failed', error);
  process.exit(1);
});
