import type { AppLocale } from '@/i18n/locales';
import { RECAST_MAX_SECONDS, RECAST_MAX_SOURCE_SECONDS } from '@/lib/character-studio-recast-timing';
import { HAPPYWAN_MAX_DURATION_SEC } from '@/lib/happywan';

const maxTake = HAPPYWAN_MAX_DURATION_SEC;
const maxOut = RECAST_MAX_SECONDS;
const maxRef = RECAST_MAX_SOURCE_SECONDS;

const en = {
  title: 'AI video recast | Change a character in a video',
  description: 'Recast a video with a character portrait. Follow the performance and framing of a 2–45 second clip, or direct a new take from text. Compare timing and limits.',
  home: 'Home', tools: 'All tools', service: 'AI video character replacement',
  heading: 'Recast a character in a video.',
  intro: 'Start with a portrait. Follow the performance in a video or direct a new take from a few lines of text.',
  performance: 'Choose a performance', match: `Video + portrait · 2–${maxTake} s`, direct: `Portrait + direction · 2–${maxOut} s`,
  open: 'Open Recast', example: 'Illustrated example', alt: 'A pink-haired singer leans into the microphone on a concert stage.',
  castAlt: 'Portrait, profile and full-body views of the singer.',
  cue: 'Hold the close-up as she leans into the microphone. Keep the silver chain in view.',
  compare: 'Which parts of the shot stay the same?',
  answer: 'Match the take keeps the video’s duration and framing. The original performance guides the motion. New take lets you choose a new length and frame. Both generate a new video, so expressions, clothing and background details can change.',
  shot: 'Your shot', columns: ['Starting point', 'Timing', 'Framing', 'What to check'],
  rows: [
    ['A clear portrait and one continuous MP4 or MOV take. Use 24–60 fps and a file up to 100 MB.', 'A portrait and an acting direction. A video reference is optional.'],
    [`A ${maxTake}-second take yields ${maxTake} seconds. A 7.5-second selection stays 7.5 seconds.`, `2–${maxOut} whole seconds. A video reference can last up to ${maxRef} seconds. The reference and result together cannot exceed ${maxOut} seconds.`],
    ['Use the composition of the selected shot. Choose the output resolution.', 'Keep Auto or choose a frame, such as vertical 9:16 or landscape 16:9.'],
    ['Compare head turns, hand contact and the timing of the final gesture with the original.', 'Check the character’s face, eye line and the pacing of the action or dialogue.'],
  ],
  how: 'How to recast a performance', before: 'Before you generate',
  steps: [
    { title: 'Choose who plays the part', body: 'Upload a clear portrait you can use, or select a character saved in MaxVideoAI.' },
    { title: 'Set the performance', body: 'Add a clip and choose the passage to follow, or describe one action and the shot you want. Add a line of dialogue if needed.' },
    { title: 'Review the quote', body: 'Select the resolution and check the price. Confirm to generate, then watch the entire take before using it in an edit.' },
  ],
  questions: [
    ['What kind of video works best?', 'Use a single shot with one clear performer. Avoid rapid cuts, a face hidden by a hand or long moments with the actor out of frame.'],
    ['Can I start with a portrait alone?', 'Choose New take. Add a short direction for the character. For example, ask the singer to take a breath and turn toward the crowd on the last beat.'],
    ['How is Recast different from motion transfer?', 'Use Recast to put a character into an existing take or direct another performance. Motion Transfer is useful when an image defines the character and a separate video supplies a gesture or dance.'],
    ['Will the face and voice be identical?', 'The portrait and recording guide a new performance. Review the likeness and sound. Use only faces, voices and footage you have permission to use.'],
  ],
  character: 'Go to Character Studio', characterBody: 'Create a portrait and reuse the same character across shots.',
  motion: 'Go to Motion Transfer', motionBody: 'Animate an image with a gesture from a reference clip.',
};

const fr: typeof en = {
  title: 'Recast IA | Changer de personnage dans une vidéo',
  description: 'Remplacez un personnage à partir d’un portrait. Suivez le jeu et le cadrage d’une vidéo de 2 à 45 secondes ou dirigez une nouvelle prise à partir d’un texte.',
  home: 'Accueil', tools: 'Tous les outils', service: 'Remplacement de personnage en vidéo par IA',
  heading: 'Changez le personnage d’une vidéo.',
  intro: 'Partez d’un portrait. Suivez le jeu d’une personne filmée ou dirigez une nouvelle prise en quelques lignes.',
  performance: 'Choisir une interprétation', match: `Vidéo + portrait · 2 à ${maxTake} s`, direct: `Portrait + consigne · 2 à ${maxOut} s`,
  open: 'Ouvrir Recast', example: 'Exemple illustré', alt: 'Sur scène, une chanteuse aux cheveux roses se penche vers le micro.',
  castAlt: 'La chanteuse en portrait, de profil et en pied.',
  cue: 'Reste en gros plan quand elle se penche vers le micro. Garde sa chaîne argentée dans le cadre.',
  compare: 'Que reste-t-il du plan d’origine ?',
  answer: '« Suivre la prise » reprend la durée et le cadrage de la vidéo. Le jeu filmé guide le mouvement. « Nouvelle prise » permet de choisir une autre durée et un autre cadre. Les deux méthodes génèrent une nouvelle vidéo. Le visage, les vêtements et le décor peuvent varier.',
  shot: 'Votre plan', columns: ['Départ', 'Durée', 'Cadrage', 'À vérifier'],
  rows: [
    ['Un portrait net et un plan continu en MP4 ou MOV à 24–60 i/s. Fichier de 100 Mo maximum.', 'Un portrait et une indication de jeu. La vidéo de référence est facultative.'],
    [`Une prise de ${maxTake} secondes donne ${maxTake} secondes. Un extrait de 7,5 secondes reste à 7,5 secondes.`, `De 2 à ${maxOut} secondes entières. La référence vidéo peut durer jusqu’à ${maxRef} secondes. La référence et le résultat cumulés doivent tenir en ${maxOut} secondes.`],
    ['La composition vient du plan sélectionné. Choisissez la résolution.', 'Conservez le mode automatique ou choisissez un cadre, par exemple vertical 9:16 ou horizontal 16:9.'],
    ['Comparez les mouvements de tête, le contact des mains et le rythme du dernier geste avec la prise originale.', 'Vérifiez les traits, la direction du regard et le rythme de l’action ou des répliques.'],
  ],
  how: 'Comment changer d’interprète ?', before: 'Avant de générer',
  steps: [
    { title: 'Choisissez le personnage', body: 'Importez un portrait que vous avez le droit d’utiliser ou sélectionnez un personnage enregistré dans MaxVideoAI.' },
    { title: 'Dirigez la prise', body: 'Choisissez un extrait vidéo à suivre ou décrivez une action et le cadre voulu. Ajoutez une réplique si nécessaire.' },
    { title: 'Vérifiez le prix', body: 'Sélectionnez la résolution et consultez le devis. Confirmez la génération puis regardez toute la prise avant le montage.' },
  ],
  questions: [
    ['Quelle vidéo choisir ?', 'Choisissez une prise continue avec un seul interprète bien visible. Évitez les coupes rapides, les mains devant le visage et les longues sorties de champ.'],
    ['Un portrait suffit-il ?', 'Choisissez « Nouvelle prise ». Ajoutez une indication de jeu. Demandez par exemple à la chanteuse de reprendre son souffle et de se tourner vers la foule au dernier temps.'],
    ['Quelle différence avec le transfert de mouvement ?', 'Recast permet de changer de personnage dans un plan existant ou de diriger une autre prise. Motion Transfer reprend la gestuelle ou la danse d’une vidéo pour animer une image.'],
    ['Le visage et la voix seront-ils identiques ?', 'Le portrait et l’enregistrement guident une nouvelle interprétation. Vérifiez la ressemblance et le son. Utilisez uniquement des visages, voix et images autorisés.'],
  ],
  character: 'Ouvrir Character Studio', characterBody: 'Créez un portrait et retrouvez le même personnage au fil des plans.',
  motion: 'Découvrir Motion Transfer', motionBody: 'Animez une image avec un geste filmé.',
};

const es: typeof en = {
  title: 'Recast con IA | Cambiar un personaje en un video',
  description: 'Cambia un personaje con un retrato. Sigue la actuación y el encuadre de un video de 2 a 45 segundos o dirige una toma nueva a partir de texto.',
  home: 'Inicio', tools: 'Todas las herramientas', service: 'Cambio de personaje en video con IA',
  heading: 'Cambia el personaje de un video.',
  intro: 'Parte de un retrato. Sigue la actuación de un video o dirige una nueva toma en pocas palabras.',
  performance: 'Elige una interpretación', match: `Video + retrato · 2–${maxTake} s`, direct: `Retrato + instrucción · 2–${maxOut} s`,
  open: 'Abrir Recast', example: 'Ejemplo ilustrado', alt: 'Una cantante de pelo rosa se inclina hacia el micrófono en un concierto.',
  castAlt: 'La cantante en retrato, de perfil y de cuerpo entero.',
  cue: 'Mantén el primer plano mientras se acerca al micrófono. Deja la cadena plateada a la vista.',
  compare: '¿Qué se conserva de la toma original?',
  answer: '«Seguir la toma» conserva la duración y el encuadre del video. La actuación original guía el movimiento. «Nueva toma» permite elegir otra duración y otro encuadre. Ambos métodos generan un video nuevo. Los gestos, la ropa y el fondo pueden cambiar.',
  shot: 'Tu plano', columns: ['Inicio', 'Duración', 'Encuadre', 'Qué revisar'],
  rows: [
    ['Un retrato claro y un plano continuo en MP4 o MOV a 24–60 fps. Archivo de hasta 100 MB.', 'Un retrato y una indicación para la actuación. El video de referencia es opcional.'],
    [`Una toma de ${maxTake} segundos da ${maxTake} segundos. Un fragmento de 7,5 segundos mantiene sus 7,5 segundos.`, `De 2 a ${maxOut} segundos enteros. El video de referencia puede durar hasta ${maxRef} segundos. La referencia y el resultado juntos no pueden superar los ${maxOut} segundos.`],
    ['La composición sigue el plano seleccionado. Elige la resolución de salida.', 'Usa el modo automático o elige otro encuadre, por ejemplo vertical 9:16 u horizontal 16:9.'],
    ['Compara los giros de cabeza, el contacto de las manos y el ritmo del último gesto con el original.', 'Revisa la cara, la dirección de la mirada y el ritmo de la acción o del diálogo.'],
  ],
  how: 'Cómo cambiar de intérprete', before: 'Antes de generar',
  steps: [
    { title: 'Elige al personaje', body: 'Sube un retrato que tengas permiso para usar o selecciona un personaje guardado en MaxVideoAI.' },
    { title: 'Dirige la toma', body: 'Elige el fragmento de video que quieres seguir o describe una acción y el encuadre. Añade una frase de diálogo si hace falta.' },
    { title: 'Revisa el precio', body: 'Elige la resolución y revisa el presupuesto. Confirma la generación y mira la toma completa antes de editar.' },
  ],
  questions: [
    ['¿Qué video conviene usar?', 'Elige un plano continuo con una persona bien visible. Evita cortes rápidos, manos que tapen la cara y momentos largos fuera de cuadro.'],
    ['¿Puedo empezar con un retrato?', 'Elige «Nueva toma» y añade una indicación. Por ejemplo, pide que la cantante tome aire y se gire hacia el público en el último compás.'],
    ['¿En qué se diferencia de la transferencia de movimiento?', 'Recast cambia un personaje en una toma o dirige una actuación nueva. Motion Transfer anima una imagen con los gestos o el baile de otro video.'],
    ['¿La cara y la voz serán idénticas?', 'El retrato y la grabación guían una nueva actuación. Revisa el parecido y el sonido. Usa solo rostros, voces y videos que tengas permiso para utilizar.'],
  ],
  character: 'Ir a Character Studio', characterBody: 'Crea un retrato y reutiliza al personaje en distintos planos.',
  motion: 'Ir a Motion Transfer', motionBody: 'Anima una imagen con un gesto de otro video.',
};

export const recastGuide = (locale: AppLocale) => ({ en, fr, es })[locale];
export type RecastGuide = typeof en;
