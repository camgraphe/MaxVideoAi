import type { FinishingSettings } from '@/lib/toolbox/finishing';
import type { QuickToolArtId } from './toolbox-art';

const en = {
  import: 'Sign in to import media',
  compare: 'Another issue?',
  limits: 'MP4, MOV or WebM · Up to 60 s, 4K and 60 fps',
  guide: {
    'restore-video': ['Blocky compression', 'Pause on a face or a flat wall. Watch for square blocks and ripples along sharp edges.'],
    denoise: ['Flickering grain', 'Watch a shadow for a few frames. Random speckles that change from frame to frame are a good reason to denoise.'],
    'fix-blur': ['Motion trails', 'Pause on a moving hand. If the background is sharp and the fingers leave a trail, try motion deblur.'],
    'smooth-motion': ['Jerky movement', 'Watch a steady pan at full speed. Sharp frames with jumps between them are a good fit for interpolation.'],
    'upscale-image': ['Small image', 'Check the eyes or lettering at the final display size. Start with 2× and compare the edges.'],
    'upscale-video': ['Small video', 'Watch the clip at its intended display size. Check faces and fine patterns across a few frames after enlarging.'],
    'background-removal': ['Distracting background', 'Choose a shot where your subject stands out from the background. Check loose hair and moving hands on the new backdrop.'],
    'video-focus-fix': ['Missed focus', 'Look at a still subject. If the eyes are soft and a different plane is sharp, try a light focus correction.'],
  },
  tips: {
    '1080p': 'Start here for a compressed clip. The frame rate stays the same.',
    '4k': 'Choose 4K for a large screen. Check faces and small text at full size.',
    auto: 'Start on Auto if the lighting changes during the shot.',
    light: 'Try Light on skin, hair and fabric to preserve texture.',
    strong: 'For heavy noise in shadows. Check that fine textures still look natural.',
    60: 'Use a source below 60 fps. Playback speed stays the same.',
    120: 'For a 120 fps export, including 60 fps sources. Check fast crossings and cuts.',
    blur: 'Size and frame rate stay the same. Check the edges of fast-moving subjects.',
  },
};
const fr: typeof en = {
  import: 'Se connecter pour importer',
  compare: 'Un autre défaut ?',
  limits: 'MP4, MOV ou WebM · Jusqu’à 60 s, 4K et 60 i/s',
  guide: {
    'restore-video': ['Blocs de compression', 'Faites une pause sur un visage ou un mur uni. Repérez les petits carrés et les ondulations au bord des contours.'],
    denoise: ['Grain qui scintille', 'Regardez une ombre pendant quelques images. Si de petits points changent de place à chaque image, essayez le débruitage.'],
    'fix-blur': ['Traînées de mouvement', 'Faites une pause sur une main en mouvement. Si le fond est net et que les doigts laissent une traînée, corrigez le flou de mouvement.'],
    'smooth-motion': ['Mouvement saccadé', 'Regardez un panoramique à vitesse normale. Si chaque image est nette mais que le mouvement saute, ajoutez des images intermédiaires.'],
    'upscale-image': ['Petite image', 'Vérifiez les yeux ou les lettres à la taille de diffusion. Commencez par un agrandissement 2× et comparez les contours.'],
    'upscale-video': ['Petite vidéo', 'Regardez le plan à sa taille de diffusion. Après agrandissement, contrôlez les visages et les motifs fins sur plusieurs images.'],
    'background-removal': ['Fond gênant', 'Choisissez un plan où le sujet se détache du fond. Vérifiez les mèches de cheveux et les mains en mouvement sur le nouveau décor.'],
    'video-focus-fix': ['Mise au point décalée', 'Regardez un sujet immobile. Si les yeux sont flous et qu’un autre plan est net, essayez une correction légère de la mise au point.'],
  },
  tips: {
    '1080p': 'Commencez ici pour une vidéo compressée. La cadence reste identique.',
    '4k': 'Pour une diffusion sur grand écran. Contrôlez les visages et les petits textes en taille réelle.',
    auto: 'Commencez en mode Auto si la lumière change pendant le plan.',
    light: 'Essayez cette intensité sur la peau, les cheveux et les tissus pour préserver les textures.',
    strong: 'Pour les ombres très bruitées. Vérifiez que les textures fines restent naturelles.',
    60: 'Partez d’une vidéo de moins de 60 i/s. La vitesse de lecture reste identique.',
    120: 'Pour un export à 120 i/s, même depuis une source à 60 i/s. Vérifiez les croisements rapides et les coupes.',
    blur: 'Taille et cadence conservées. Vérifiez les contours des sujets rapides.',
  },
};
const es: typeof en = {
  import: 'Iniciar sesión para importar',
  compare: '¿Otro problema?',
  limits: 'MP4, MOV o WebM · Hasta 60 s, 4K y 60 fps',
  guide: {
    'restore-video': ['Bloques de compresión', 'Pausa el video en una cara o una pared lisa. Busca cuadrados y ondulaciones en los bordes.'],
    denoise: ['Grano que parpadea', 'Observa una sombra durante varios fotogramas. Si los puntos cambian de posición entre fotogramas, prueba la reducción de ruido.'],
    'fix-blur': ['Estelas de movimiento', 'Pausa el video en una mano en movimiento. Si el fondo está nítido y los dedos dejan una estela, corrige el desenfoque de movimiento.'],
    'smooth-motion': ['Movimiento a saltos', 'Mira una panorámica a velocidad normal. Si los fotogramas están nítidos y el movimiento da saltos, agrega fotogramas intermedios.'],
    'upscale-image': ['Imagen pequeña', 'Revisa los ojos o las letras al tamaño de publicación. Empieza con 2× y compara los bordes.'],
    'upscale-video': ['Video pequeño', 'Mira el clip al tamaño de publicación. Tras ampliarlo, revisa las caras y los detalles finos en varios fotogramas.'],
    'background-removal': ['Fondo molesto', 'Elige una toma donde el sujeto destaque sobre el fondo. Revisa el pelo suelto y las manos en movimiento sobre el fondo nuevo.'],
    'video-focus-fix': ['Enfoque desviado', 'Observa un sujeto quieto. Si los ojos salen borrosos y otro plano está nítido, prueba una corrección suave del enfoque.'],
  },
  tips: {
    '1080p': 'Empieza aquí para un clip comprimido. Se mantiene la frecuencia de fotogramas.',
    '4k': 'Para pantallas grandes. Revisa las caras y los textos pequeños a tamaño real.',
    auto: 'Empieza en Auto si cambia la luz durante la toma.',
    light: 'Prueba esta intensidad para conservar la textura de la piel, el pelo y las telas.',
    strong: 'Para sombras con mucho ruido. Comprueba que las texturas finas mantienen un aspecto natural.',
    60: 'Usa una fuente de menos de 60 fps. Se mantiene la velocidad de reproducción.',
    120: 'Para exportar a 120 fps, incluso con una fuente de 60 fps. Revisa los cruces rápidos y los cortes.',
    blur: 'Se mantienen el tamaño y la frecuencia. Revisa los bordes de los sujetos que se mueven rápido.',
  },
};

export const relatedFinishes = {
  'restore-video': ['denoise', 'upscale-video'],
  denoise: ['restore-video', 'fix-blur'],
  'fix-blur': ['video-focus-fix', 'smooth-motion'],
  'smooth-motion': ['fix-blur', 'restore-video'],
  'upscale-image': ['video-focus-fix', 'upscale-video'],
  'upscale-video': ['restore-video', 'denoise'],
  'background-removal': ['denoise', 'upscale-video'],
  'video-focus-fix': ['fix-blur', 'denoise'],
} as const satisfies Record<QuickToolArtId, readonly QuickToolArtId[]>;

export function finishingGuidance(locale: string) {
  return locale.startsWith('fr') ? fr : locale.startsWith('es') ? es : en;
}

export function finishingTip(locale: string, settings: FinishingSettings) {
  const tips = finishingGuidance(locale).tips;
  const key = 'strength' in settings ? settings.strength : 'resolution' in settings ? settings.resolution :
    'fps' in settings ? settings.fps : 'blur';
  return tips[key];
}
