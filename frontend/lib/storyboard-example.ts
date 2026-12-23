// Original editorial stills, shared by the public walkthrough and the empty editor.
// An explicit export can send this public reference to Create. The sample
// has no private job identity and never appears in the owner's board history.
export { HIGH_TIDE_SHEET } from './storyboard-sample-sheet';

const SCENE = {
  en: {
    title: 'High Tide',
    subject: 'A courier in a yellow raincoat races for the last train through a flooded station. A giant manta ray glides above her.',
    notes: 'Art Deco station, teal skylight and amber lamps. Keep her red satchel and wet, cropped hair consistent.',
    shots: [
      ['Low angle', 'She looks up. Something huge blocks the light.'],
      ['Wide shot', 'The courier runs across the flooded station.'],
      ['Tracking', 'Keep pace with her as the last train pulls away.'],
      ['Close-up', 'Her eyes lock on an open door.'],
      ['Insert', 'Her boots hit the water, sending spray up the platform.'],
      ['Insert', 'She grabs the brass rail with one hand.'],
      ['Close-up', 'She swings aboard just as the doors close.'],
      ['Through glass', 'Through the window, she sees the manta glide past.'],
    ],
  },
  fr: {
    title: 'Marée haute',
    subject: 'Une coursière en ciré jaune traverse une gare inondée pour attraper le dernier train. Une raie manta géante plane au-dessus d’elle.',
    notes: 'Gare Art déco, verrière turquoise et lampes ambrées. Garder sa sacoche rouge et ses cheveux courts trempés.',
    shots: [
      ['Contre-plongée', 'Elle lève les yeux. Une ombre immense masque la lumière.'],
      ['Plan large', 'La coursière traverse la gare inondée en courant.'],
      ['Travelling', 'On la suit de profil le long du train qui démarre.'],
      ['Gros plan', 'Son regard accroche une porte ouverte.'],
      ['Insert', 'Ses bottes soulèvent des gerbes d’eau sur le quai.'],
      ['Insert', 'Sa main se referme sur la barre en laiton.'],
      ['Gros plan', 'Elle saute dans le train juste avant la fermeture des portes.'],
      ['À travers la vitre', 'À travers la vitre, elle voit passer la raie manta.'],
    ],
  },
  es: {
    title: 'Marea alta',
    subject: 'Una mensajera con un impermeable amarillo cruza una estación inundada para alcanzar el último tren. Una mantarraya gigante planea sobre ella.',
    notes: 'Estación art déco, tragaluz turquesa y lámparas ámbar. Mantener el bolso rojo y el pelo corto y mojado.',
    shots: [
      ['Contrapicado', 'Ella mira hacia arriba. Una sombra inmensa tapa la luz.'],
      ['Plano general', 'La mensajera corre por la estación inundada.'],
      ['Travelling', 'La seguimos de perfil mientras arranca el tren.'],
      ['Primer plano', 'Su mirada se fija en una puerta abierta.'],
      ['Detalle', 'Sus botas levantan agua al golpear el andén.'],
      ['Detalle', 'Su mano se aferra a la barra de latón.'],
      ['Primer plano', 'Sube de un salto justo antes de que se cierren las puertas.'],
      ['Tras el cristal', 'Ve pasar la mantarraya a través de la ventanilla.'],
    ],
  },
} as const;

const RESCUE = {
  en: [['Reverse angle', 'A conductor leans out of the train and reaches back for the courier.'],
    ['Insert', 'Her hand catches his wrist. He pulls her on board.']],
  fr: [['Contrechamp', 'Le contrôleur se penche hors du train et tend la main à la coursière.'],
    ['Insert', 'Elle saisit son poignet. Il la hisse à bord.']],
  es: [['Contraplano', 'El revisor se asoma por la puerta del tren y le tiende la mano a la mensajera.'],
    ['Detalle', 'Ella lo sujeta por la muñeca. Él la ayuda a subir.']],
} as const;

export function storyboardExample(locale: string, count = 6, retouched = false) {
  const language = locale.split('-')[0];
  const key = language === 'fr' || language === 'es' ? language : 'en';
  const scene = SCENE[key];
  const rescue = retouched && count === 6;
  const order = count === 4 ? [2, 4, 7, 8] : count === 8 ? [1, 2, 3, 4, 5, 6, 7, 8] : [1, 2, 3, 5, 7, 8];
  const shots = order.map((n, i) => {
    if (rescue && (i === 2 || i === 4)) {
      const [label, beat] = RESCUE[key][i === 2 ? 0 : 1];
      return { src: `/assets/tools/atelier-v1/tide-retouch-0${i + 1}.webp`, position: i === 2 ? '50% 17%' : '50% 55%', label, beat };
    }
    return {
      src: `/assets/tools/atelier-v1/tide-0${n}.webp`,
      position: n === 5 || n === 6 ? '50% 56%' : '50% 18%',
      label: scene.shots[n - 1][0],
      beat: scene.shots[n - 1][1],
    };
  });
  return { ...scene, rescue, shots, directions: shots.map((shot) => `${shot.label} — ${shot.beat}`) };
}

export type StoryboardExample = ReturnType<typeof storyboardExample>;
