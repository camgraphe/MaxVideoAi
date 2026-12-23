import type { AppLocale } from '@/i18n/locales';

const passenger = {
  en: {
    title: 'The passenger', board: 'Board', next: 'See board 2',
    heading: 'How do I continue a storyboard?',
    answer: 'Choose Continue on a new board and describe what happens after the last frame. Your previous board becomes a reference. You can add three more images for a character, a prop or a location.',
    timing: 'High Tide lasts 10 seconds. The passenger adds 15. The first shot here covers 10–12 seconds in the story and 0–2 seconds in the second video prompt.',
    playback: 'Play both boards', sample: 'Read the second prompt', playLabel: 'Illustrated sequence',
    subject: 'Inside the moving train, the courier discovers a tiny luminous manta ray in her red satchel. She opens the train window and the little ray flies out to join its mother.',
    shots: [
      'Medium shot — The courier turns away from the train window. A blue glow pulses through the flap of the bag on her lap.',
      'Insert — Her wet fingers lift the red leather flap. Bright cyan light spills between her hands.',
      'Overhead — Inside the open bag, a palm-sized, luminous blue manta ray unfolds two translucent wings.',
      'Close-up — The little ray floats above her cupped hands. Its blue light illuminates her astonished smile.',
      'Wide shot — She stands and slides the brass window up. Rain blows into the carriage. The little ray hovers at her shoulder.',
      'Side view — The courier reaches toward the open window. The little manta glides off her fingertips into the rain.',
      'Exterior — From outside the moving train, the little blue ray banks up toward an enormous dark manta above the rooftops.',
      'Final wide shot — The two rays soar together over a flooded city at dawn. The train recedes on a curved viaduct.',
    ],
  },
  fr: {
    title: 'La passagère', board: 'Planche', next: 'Voir la planche 2',
    heading: 'Comment prolonger un storyboard ?',
    answer: 'Choisissez de continuer sur une nouvelle planche et décrivez la suite du dernier plan. La planche précédente sert de référence. Il reste trois emplacements pour un personnage, un accessoire ou un décor.',
    timing: 'Marée haute dure 10 secondes. La passagère en ajoute 15. Le premier plan ci-contre va de 10 à 12 secondes dans l’histoire et de 0 à 2 secondes dans le deuxième prompt vidéo.',
    playback: 'Lire les deux planches', sample: 'Lire le deuxième prompt', playLabel: 'Séquence illustrée',
    subject: 'Dans le train en marche, la coursière découvre une petite raie manta lumineuse dans sa sacoche rouge. Elle ouvre la fenêtre et la raie s’envole pour rejoindre sa mère.',
    shots: [
      'Plan moyen — La coursière se détourne de la fenêtre. Une lueur bleue palpite sous le rabat du sac posé sur ses genoux.',
      'Insert — Ses doigts mouillés soulèvent le rabat en cuir rouge. Une lumière cyan jaillit entre ses mains.',
      'Plongée — Dans le sac ouvert, une minuscule raie manta lumineuse déploie deux ailes translucides.',
      'Gros plan — La petite raie flotte entre ses mains. Sa lueur bleue illumine le sourire étonné de la coursière.',
      'Plan large — Elle se lève et soulève la fenêtre en laiton. La pluie entre. La petite raie flotte près de son épaule.',
      'Profil — La coursière tend le bras vers la fenêtre. La petite raie quitte le bout de ses doigts et s’envole sous la pluie.',
      'Extérieur — La petite raie bleue vire vers une immense manta sombre au-dessus des toits.',
      'Plan large final — Les deux raies planent sur la ville inondée à l’aube. Le train s’éloigne sur un viaduc courbe.',
    ],
  },
  es: {
    title: 'La pasajera', board: 'Storyboard', next: 'Ver el segundo storyboard',
    heading: '¿Cómo continúo un storyboard?',
    answer: 'Elige continuar en un nuevo storyboard y describe qué ocurre después del último plano. El anterior sirve de referencia. Quedan tres espacios para un personaje, un objeto o un lugar.',
    timing: 'Marea alta dura 10 segundos. La pasajera añade 15. El primer plano de esta secuencia va del segundo 10 al 12 en la historia y del 0 al 2 en el segundo prompt de video.',
    playback: 'Ver ambas secuencias', sample: 'Leer el segundo prompt', playLabel: 'Secuencia ilustrada',
    subject: 'Dentro del tren en marcha, la mensajera descubre una mantarraya luminosa en su bolso rojo. Abre la ventanilla y la pequeña sale volando para reunirse con su madre.',
    shots: [
      'Plano medio — La mensajera aparta la vista de la ventanilla. Una luz azul palpita bajo la solapa del bolso que lleva en el regazo.',
      'Detalle — Sus dedos mojados levantan la solapa de cuero rojo. Una luz turquesa se filtra entre sus manos.',
      'Cenital — Dentro del bolso abierto, una mantarraya diminuta y luminosa despliega dos alas translúcidas.',
      'Primer plano — La pequeña flota sobre sus manos. El brillo azul ilumina la sonrisa de asombro de la mensajera.',
      'Plano general — Se levanta y abre la ventanilla de latón. Entra la lluvia. La mantarraya flota junto a su hombro.',
      'Perfil — La mensajera estira el brazo hacia la ventanilla. La cría deja la punta de sus dedos y sale volando bajo la lluvia.',
      'Exterior — La pequeña mantarraya azul gira hacia una inmensa mantarraya oscura que sobrevuela los tejados.',
      'Plano general final — Las dos sobrevuelan la ciudad inundada al amanecer. El tren se aleja por un viaducto curvo.',
    ],
  },
} as const;

export const passengerExample = (locale: AppLocale) => passenger[locale];
