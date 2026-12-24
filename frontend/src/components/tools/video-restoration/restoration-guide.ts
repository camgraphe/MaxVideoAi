import type { AppLocale } from '@/i18n/locales';
import { FINISHING_TOOL_IDS } from '@/lib/toolbox/finishing';
import { finishingGuidance } from '../finishing-guidance';
import { QUICK_TOOL_ART } from '../toolbox-art';
import { toolboxCopy } from '../toolbox-copy';

const texts = {
  en: {
    title: 'Video restoration and motion repair | MaxVideoAI',
    description: 'Repair clips up to 60 seconds. Identify compression artifacts, flickering grain, motion blur or jerky footage and choose the right settings.',
    home: 'Home', tools: 'All tools', name: 'Video restoration',
    headline: 'How can I fix my video?', intro: 'Choose the problem you see in your shot.',
    open: 'Open tool', art: 'Illustration', settings: 'Settings and limits',
    focus: 'Correct missed focus', upscale: 'Upscale a video',
    cases: {
      'restore-video': ['A filmmaker frames a shot on a worn film print.', '1080p or 4K · Standard or Pro', 'Start with Standard to reduce compression artifacts. Pro can reconstruct details, so check faces and text. Both keep the frame rate.'],
      denoise: ['Grain appears in the shadows of an astronaut’s helmet.', 'Auto, Light or Strong', 'Try Auto first. Switch to Light if skin loses texture. Size and frame rate stay the same.'],
      'fix-blur': ['A moving hand leaves a trail during a martial arts routine.', 'One motion deblur setting', 'Use this when only moving parts appear smeared. A single pass cannot reliably recover details the camera missed.'],
      'smooth-motion': ['A motorcycle speeds through a tunnel.', '60 or 120 fps', 'Choose a frame rate above your source. The clip keeps its speed. Check cuts and overlapping subjects for extra outlines.'],
    },
  },
  fr: {
    title: 'Restauration vidéo IA et flou de mouvement | MaxVideoAI',
    description: 'Réparez une vidéo de 60 secondes ou moins. Repérez la compression, le grain, le flou de mouvement ou les saccades et choisissez les bons réglages.',
    home: 'Accueil', tools: 'Tous les outils', name: 'Restauration vidéo',
    headline: 'Comment réparer votre vidéo\u00a0?', intro: 'Choisissez le défaut visible dans votre plan.',
    open: 'Ouvrir l’outil', art: 'Illustration', settings: 'Réglages et limites',
    focus: 'Corriger la mise au point', upscale: 'Agrandir une vidéo',
    cases: {
      'restore-video': ['Une cinéaste derrière sa caméra sur une pellicule abîmée.', '1080p ou 4K · Standard ou Pro', 'Commencez en Standard pour atténuer la compression. Le mode Pro peut recréer des détails. Vérifiez les visages et les textes. La cadence reste la même.'],
      denoise: ['Le grain apparaît dans les ombres du casque d’une astronaute.', 'Auto, léger ou fort', 'Essayez le mode Auto. Passez en léger si la peau perd sa texture. La résolution et la cadence restent les mêmes.'],
      'fix-blur': ['La main d’une combattante laisse une traînée dans son geste.', 'Un seul réglage de netteté', 'À utiliser si le flou touche surtout le sujet en mouvement. Les détails absents de la prise de vue peuvent rester illisibles.'],
      'smooth-motion': ['Une moto traverse un tunnel à vive allure.', '60 ou 120 i/s', 'Choisissez une cadence supérieure à celle de la source. La vitesse reste la même. Vérifiez les contours quand deux sujets se croisent.'],
    },
  },
  es: {
    title: 'Restaurar video y reducir el desenfoque | MaxVideoAI',
    description: 'Repara videos de hasta 60 segundos. Identifica los defectos de compresión, el grano, el desenfoque de movimiento o los saltos y elige los ajustes.',
    home: 'Inicio', tools: 'Todas las herramientas', name: 'Restauración de video',
    headline: '¿Cómo reparar tu video?', intro: 'Elige el problema que ves en la toma.',
    open: 'Abrir herramienta', art: 'Ilustración', settings: 'Ajustes y límites',
    focus: 'Corregir el enfoque', upscale: 'Ampliar un video',
    cases: {
      'restore-video': ['Una cineasta detrás de su cámara en una película dañada.', '1080p o 4K · Estándar o Pro', 'Empieza con Estándar para reducir los defectos de compresión. El modo Pro puede reconstruir detalles. Revisa las caras y el texto. Se mantienen los fps.'],
      denoise: ['Se ve el grano en las sombras del casco de una astronauta.', 'Automático, suave o fuerte', 'Prueba el ajuste automático. Pasa a suave si la piel pierde textura. Se mantienen el tamaño y los fps.'],
      'fix-blur': ['La mano de una luchadora deja una estela al moverse.', 'Un ajuste de nitidez', 'Úsalo si solo se ven borrosos los objetos en movimiento. Los detalles que la cámara no captó pueden seguir siendo ilegibles.'],
      'smooth-motion': ['Una moto recorre un túnel a gran velocidad.', '60 o 120 fps', 'Elige una frecuencia superior a la original. El video mantiene su velocidad. Revisa los bordes cuando se cruzan dos personas.'],
    },
  },
} as const;

export function restorationGuide(locale: AppLocale) {
  const { cases, ...copy } = texts[locale];
  const { guide, limits } = finishingGuidance(locale);
  const { tools } = toolboxCopy(locale);
  return { ...copy, limits, actions: FINISHING_TOOL_IDS.map(id => {
    const [alt, options, advice] = cases[id];
    const [symptom, diagnosis] = guide[id];
    return { id, title: tools[id].title, src: QUICK_TOOL_ART[id], alt, options, advice, symptom, diagnosis, href: `/app/tools/${id}?lang=${locale}` };
  }) };
}

export type RestorationGuide = ReturnType<typeof restorationGuide>;
