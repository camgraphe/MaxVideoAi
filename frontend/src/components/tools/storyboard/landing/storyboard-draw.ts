import type { AppLocale } from '@/i18n/locales';
import { storyboardCuts } from '@/lib/storyboard-timing';
import { previewStoryboardVideoPrompt } from '../_lib/storyboard-prompt-preview';

const copy = {
  en: {
    title: 'Quick Draw', heading: 'How do I continue a storyboard?',
    answer: 'End the first board mid-action. Choose “Next board” to use it as a reference, then finish the gesture in a new shot. Here a shot and reverse shot set up a duel. The click of a latch sets up the surprise.',
    timing: 'The two boards play for 12 seconds together. For separate clips, each six-second prompt starts at zero. Cut from the hand on the latch to the camera coming out of the case.',
    playback: 'Play both boards', board: 'Board', sample: 'Video prompt', download: 'Download board',
    names: ['The standoff', 'The reveal'],
    subjects: [
      'At noon in a dusty town square, a woman in ivory faces a man in a black hat and red scarf.',
      'Back in the same square, the woman in ivory turns the duel into a portrait session. Keep her on the left and the man on the right.',
    ],
    beats: ['Hold their gaze, then cut to the latch.', 'Match her hand movement as she raises the camera.'],
    shots: [
      ['Wide two-shot. She stands on the left, he waits on the right.', 'Over his shoulder. She looks screen right, perfectly still.', 'Reverse over her shoulder. He squints to screen left.', 'Insert. Her thumb flicks the brass latch on the leather case.'],
      ['Low angle. She lifts a camera out of the open case.', 'Reverse. He turns with a red rose clenched between his teeth.', 'Extreme close-up. She brings the viewfinder to her eye and presses the shutter.', 'Cut to the frozen black-and-white portrait. He tips his hat, still holding the rose.'],
    ],
    sound: ['4. A single metallic click.', '1. Photographer, smiling, says “Hold still.”\n3. Camera shutter snaps.\n4. Silence.'],
  },
  fr: {
    title: 'Duel au soleil', heading: 'Comment enchaîner deux planches de storyboard ?',
    answer: 'Interrompez un geste sur la première planche. Choisissez « Planche suivante » pour la reprendre en référence, puis terminez le geste avec un autre cadrage. Ici, le champ-contrechamp annonce un duel. Le déclic du fermoir prépare la surprise.',
    timing: 'Les deux planches durent 12 secondes au total. Pour deux clips distincts, chaque prompt de six secondes repart de zéro. Coupez entre la main sur le fermoir et l’appareil qui sort de son étui.',
    playback: 'Lire les deux planches', board: 'Planche', sample: 'Prompt vidéo', download: 'Télécharger la planche',
    names: ['Le face-à-face', 'La surprise'],
    subjects: [
      'À midi sur une place poussiéreuse, une femme en tenue ivoire fait face à un homme au chapeau noir et au foulard rouge.',
      'Sur la même place, la femme en tenue ivoire transforme le duel en séance photo. Garder la femme à gauche et l’homme à droite.',
    ],
    beats: ['Tenez le regard, puis coupez sur le fermoir.', 'Raccordez le mouvement de sa main quand elle lève l’appareil.'],
    shots: [
      ['Plan large. Elle reste à gauche, il attend à droite.', 'De dos par-dessus son épaule à lui. Elle fixe la droite de l’écran.', 'Contrechamp par-dessus son épaule à elle. Il plisse les yeux vers la gauche.', 'Insert. Du pouce, elle ouvre le fermoir en laiton de la sacoche.'],
      ['Contre-plongée. Elle sort un appareil photo de la sacoche ouverte.', 'Contrechamp. Il se retourne, une rose rouge entre les dents.', 'Très gros plan. Elle colle son œil au viseur et déclenche.', 'Coupe franche sur le portrait figé en noir et blanc. Il salue du chapeau, la rose aux lèvres.'],
    ],
    sound: ['4. Un seul déclic métallique.', '1. La photographe sourit et dit « Ne bougez plus. »\n3. Déclic de l’obturateur.\n4. Silence.'],
  },
  es: {
    title: 'Duelo al sol', heading: '¿Cómo continúo un storyboard?',
    answer: 'Deja un gesto a medias en la primera hoja. Elige «Siguiente tablero» para usarla como referencia y completa el gesto con otro encuadre. Aquí el plano y el contraplano anuncian un duelo. El clic del cierre prepara la sorpresa.',
    timing: 'Los dos tableros duran 12 segundos en total. Para crear dos clips, cada prompt de seis segundos empieza desde cero. Corta entre la mano en el cierre y la cámara que sale del estuche.',
    playback: 'Reproducir ambos', board: 'Hoja', sample: 'Prompt de video', download: 'Descargar hoja',
    names: ['El duelo', 'La sorpresa'],
    subjects: [
      'Al mediodía, en una plaza polvorienta, una mujer vestida de marfil se enfrenta a un hombre de sombrero negro y pañuelo rojo.',
      'En la misma plaza, la mujer vestida de marfil convierte el duelo en una sesión de fotos. Mantén a la mujer a la izquierda y al hombre a la derecha.',
    ],
    beats: ['Sostén la mirada y corta al cierre.', 'Enlaza el movimiento de su mano al levantar la cámara.'],
    shots: [
      ['Plano general. Ella a la izquierda, él espera a la derecha.', 'Sobre el hombro de él. Ella mira a la derecha de la pantalla.', 'Contraplano sobre el hombro de ella. Él entrecierra los ojos y mira a la izquierda.', 'Plano detalle. Ella abre el cierre de latón del bolso de cuero con el pulgar.'],
      ['Contrapicado. Ella saca una cámara del bolso abierto.', 'Contraplano. Él se vuelve con una rosa roja entre los dientes.', 'Primerísimo primer plano. Ella acerca el ojo al visor y pulsa el disparador.', 'Corte al retrato en blanco y negro. Él se toca el sombrero, con la rosa entre los labios. La imagen se congela.'],
    ],
    sound: ['4. Un único clic metálico.', '1. La fotógrafa sonríe y dice «No te muevas».\n3. Suena el obturador.\n4. Silencio.'],
  },
};

export function drawExample(locale: AppLocale) {
  const { names, shots, subjects, beats, sound, ...labels } = copy[locale];
  const boards = ['draw-standoff', 'draw-reveal'].map((id, i) => ({
    id, src: `/assets/tools/atelier-v1/${id}.webp`, name: names[i], subject: subjects[i], beat: beats[i], directions: shots[i],
    prompt: previewStoryboardVideoPrompt({
      subject: subjects[i], action: '', directions: shots[i], style: 'cinema', layout: 'visual',
      orientation: 'landscape', frameCount: 4, durationSec: 6, cuts: storyboardCuts(4),
      dialogue: sound[i], destination: 'universal',
    }),
  }));
  return { ...labels, boards };
}
export type DrawExample = ReturnType<typeof drawExample>;
