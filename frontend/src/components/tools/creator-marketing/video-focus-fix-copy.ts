import type { AppLocale } from '@/i18n/locales';
import type { CreatorMarketingCopy } from './creator-copy-types';

const copy: Record<AppLocale, CreatorMarketingCopy> = {
  en: {
    name: 'Video Blur Correction', title: 'Fix a blurry shot',
    description: 'Correct missed focus or motion blur in a filmed shot. Choose the right Topaz tool, compare your result and save it to Media.',
    intro: 'Bring back definition in an existing shot. Choose the tool for slightly missed focus or for blur caused by movement during filming.',
    input: 'An MP4 or MOV clip', adjustment: 'Normal or Strong', output: 'MP4 with the original sound when present',
    steps: ['Upload your original or choose an owned video in Media. You can select a shorter passage.', 'Start with Normal. Choose Strong for a more pronounced correction and review the price before confirming.', 'Compare the two versions in motion, then download your result or use it in Studio.'],
    limits: ['Use a clip up to 60 seconds, or select a passage up to 30 seconds. Supports up to 4K and 60 fps. Source videos already in Media can be up to 100 MB.', 'Focus Fix is designed for slightly missed focus. Severe blur can hide details that cannot be recovered.', 'Review faces, lettering and moving textures at normal playback speed.'],
    questions: [
      { question: 'What kind of blur does it correct?', answer: 'Use it when the subject is soft because the lens focused in front of it or behind it. If movement causes streaks in the frame, use Fix motion blur.' },
      { question: 'What happens to my original?', answer: 'The original stays in Media. The correction creates a separate MP4 with the sound from the selected passage when present.' },
      { question: 'How much does focus correction cost?', answer: 'You see the exact price for your clip before confirming the operation.' },
    ],
  },
  fr: {
    name: 'Correction du flou vidéo', title: 'Rattrapez un plan vidéo flou',
    description: 'Corrigez le flou d’un plan filmé. Choisissez l’outil Topaz adapté à une mise au point ratée ou au mouvement de la caméra et du sujet.',
    intro: 'Retrouvez du détail dans un plan déjà tourné. Choisissez le traitement adapté à une mise au point légèrement ratée ou à un mouvement pendant la prise.',
    input: 'Un clip MP4 ou MOV', adjustment: 'Intensité normale ou forte', output: 'Un MP4 avec le son du plan, s’il en contient',
    steps: ['Importez le fichier original ou choisissez une vidéo dans Médias. Vous pouvez sélectionner un passage plus court.', 'Commencez en intensité normale. Choisissez Forte pour une correction plus marquée et consultez le prix avant de confirmer.', 'Comparez les deux versions en lecture, puis téléchargez le résultat ou utilisez-le dans Studio.'],
    limits: ['Utilisez un clip de 60 secondes maximum ou choisissez un passage de 30 secondes maximum. Jusqu’à 4K et 60 i/s. Un plan déjà dans Médias peut atteindre 100 Mo.', 'Focus Fix vise les légers défauts de mise au point. Un flou prononcé peut rendre certains détails irrécupérables.', 'Vérifiez les visages, les textes et les textures à vitesse normale.'],
    questions: [
      { question: 'Quel type de flou cet outil corrige-t-il ?', answer: 'Utilisez-le lorsque le sujet manque de netteté parce que l’objectif a fait le point devant ou derrière lui. Si le déplacement crée des traînées, utilisez l’outil de correction du flou de mouvement.' },
      { question: 'Que devient ma vidéo originale ?', answer: 'L’original reste dans Médias. La correction crée un MP4 séparé qui contient le son du passage sélectionné, s’il en contient.' },
      { question: 'Combien coûte la correction ?', answer: 'Le prix exact du traitement s’affiche avant de confirmer.' },
    ],
  },
  es: {
    name: 'Corrección de desenfoque de vídeo', title: 'Recupera un plano borroso',
    description: 'Corrige un plano borroso. Elige la herramienta Topaz para un error de enfoque o para el movimiento de la cámara o del sujeto.',
    intro: 'Recupera detalle en un plano ya grabado. Elige el tratamiento para un ligero error de enfoque o para el desenfoque causado por movimiento durante la toma.',
    input: 'Un clip MP4 o MOV', adjustment: 'Intensidad normal o fuerte', output: 'Un MP4 con el sonido original si lo hay',
    steps: ['Sube el archivo original o elige un vídeo en Medios. Puedes seleccionar un fragmento más corto.', 'Empieza con la intensidad normal. Usa Fuerte para una corrección más marcada y revisa el precio antes de confirmar.', 'Compara ambas versiones durante la reproducción y descarga el resultado o úsalo en Studio.'],
    limits: ['Usa un clip de hasta 60 segundos o elige un fragmento de hasta 30 segundos. Hasta 4K y 60 fps. Un plano que ya esté en Medios puede ocupar hasta 100 MB.', 'Focus Fix está diseñado para errores leves de enfoque. Un desenfoque intenso puede ocultar detalles irrecuperables.', 'Revisa los rostros, los textos y las texturas a velocidad normal.'],
    questions: [
      { question: '¿Qué tipo de desenfoque corrige?', answer: 'Úsalo cuando el sujeto quede desenfocado porque el objetivo enfocó delante o detrás de él. Si el desplazamiento deja estelas, usa la herramienta de desenfoque de movimiento.' },
      { question: '¿Qué pasa con el vídeo original?', answer: 'El original permanece en Medios. La corrección crea un MP4 independiente con el sonido del fragmento seleccionado si lo hay.' },
      { question: '¿Cuánto cuesta corregir el enfoque?', answer: 'Verás el precio exacto del tratamiento antes de confirmarlo.' },
    ],
  },
};

export const getVideoFocusMarketingCopy = (locale: AppLocale) => copy[locale];
