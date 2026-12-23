import type { AudioCreationIntent } from '@/lib/audio-creation';
import type { AudioIntensity, AudioMood } from '@/lib/audio-generation';

type Example = { label: string; alternate?: string; text: string; lyrics?: string; bpm?: number; mood?: AudioMood; intensity?: AudioIntensity; durationSec?: number };
type Shortcut = { label: string; message: string };
type Guide = {
  examples: Record<AudioCreationIntent, readonly Example[]>;
  miloTarget: string;
  songStyle: string;
  actions: Record<AudioCreationIntent | 'newVoice' | 'lyrics', readonly Shortcut[]>;
  moods: Record<AudioMood, string>;
  hints: Record<AudioCreationIntent, string>;
};
const fr: Guide = {
  miloTarget: 'Écrire avec Milo', songStyle: 'Style',
  hints: {
    voice: 'Écrivez les mots à prononcer, dans la langue souhaitée.',
    music: 'Décrivez les instruments, le rythme et la progression. La piste sera instrumentale.',
    song: 'Décrivez le style, les instruments et la voix en 10 caractères ou plus.',
    sfx: 'Qu’entend-on au début, puis à la fin ? Précisez la matière et la distance.',
    ambience: 'Où sommes-nous ? Décrivez le fond sonore et les détails qui évoluent.',
  },
  moods: { epic: 'Épique', tense: 'Suspense', intimate: 'Intime', dark: 'Sombre', dreamy: 'Onirique', 'sci-fi': 'Science-fiction', documentary: 'Documentaire' },
  examples: {
    voice: [
      { label: 'Réplique', text: 'Tu vois la lumière au bout du quai ? Quand elle s’éteint, on court.' },
      { label: 'Narration', text: 'À l’aube, quand la ville dort encore, Lina enfile ses gants et s’élance sur la glace.' },
    ],
    music: [
      { label: 'Piano feutré', alternate: 'Piano feutré et basse très douce, motif discret et régulier. Fin délicate sur une note tenue.', text: 'Piano feutré et basse très douce, motif discret et régulier. Laisser de la place à la narration, sans chant. Fin délicate sur une note tenue.', bpm: 90, mood: 'documentary', intensity: 'subtle' },
      { label: 'Course-poursuite', alternate: 'Basse syncopée et percussions sèches, tension croissante, pause brève avant une dernière accélération. Arrêt net.', text: 'Basse syncopée et percussions sèches, tension croissante, pause brève avant une dernière accélération. Arrêt net. Sans voix.', bpm: 150, mood: 'tense', intensity: 'intense' },
    ],
    song: [
      { label: 'Pop nocturne', alternate: 'Pop électronique avec des synthés analogiques, une basse dansante et un refrain aérien.', text: 'Pop électronique, voix grave et proche, refrain aérien à deux voix. Synthés analogiques et basse dansante.', lyrics: 'On voit les toits défiler sous nos pieds\nLe jour peut attendre, on vient d’arriver\n\nCours, cours, jusqu’au matin\nLe ciel nous tient par la main' },
      { label: 'Folk acoustique', alternate: 'Folk acoustique intimiste. Guitare en arpèges, montée légère au refrain.', text: 'Folk acoustique intimiste. Guitare en arpèges, voix chaude et douce, chœurs légers au refrain.', lyrics: 'J’ai laissé la clé sur le vieux piano\nEt suivi le bruit des bateaux\n\nRamène-moi au port\nQue je te chante encore' },
    ],
    sfx: [
      { label: 'Impact métallique', text: 'Un verrou lourd claque au premier plan. Une brève vibration métallique résonne dans un couloir de pierre, puis silence. Sans musique, dialogue ni chant.', durationSec: 3 },
      { label: 'Transition rapide', text: 'Un objet fend l’air de gauche à droite, souffle très bref suivi d’un clic sec et précis, puis silence. Sans musique ni voix.', durationSec: 3 },
      { label: 'Pas dans la neige', text: 'Trois pas rapprochés dans la neige gelée, crissements précis sous les semelles, le dernier pas s’éloigne. Sans musique ni voix.', durationSec: 5 },
    ],
    ambience: [
      { label: 'Quai de nuit', text: 'Vent faible sur un quai de gare désert. Ronronnement électrique continu, train lointain qui approche puis s’éloigne. Sans voix ni musique.' },
      { label: 'Pluie en forêt', text: 'Pluie fine et régulière sur les feuilles, bruissement lent des branches, quelques gouttes proches. Fond continu sans voix ni musique.' },
    ],
  },
  actions: {
    newVoice: [
      { label: 'Écrire une intro', message: 'Aide-moi à écrire une accroche de voix off de 5 secondes. Demande-moi le sujet et le ton avant de proposer le texte.' },
      { label: 'Créer une réplique', message: 'Aide-moi à écrire une réplique courte et naturelle. Demande-moi qui parle, à qui et ce qui se joue dans la scène.' },
    ],
    voice: [
      { label: 'Raccourcir', message: 'Raccourcis mon texte de moitié en gardant son sens et son ton. Propose uniquement les mots à prononcer.' },
      { label: 'Plus naturel', message: 'Rends ma voix off plus naturelle à l’oral, sans changer le sens. Garde uniquement les mots à prononcer.' },
      { label: 'En anglais', message: 'Adapte cette réplique en anglais parlé naturel. Garde son intention et un rythme proche. Écris uniquement les mots à prononcer.' },
    ],
    music: [
      { label: 'Accompagner une voix', message: 'Prépare une direction musicale instrumentale pour accompagner une narration. Laisse la voix au premier plan, sans chant.' },
      { label: 'Créer une montée', message: 'Propose une progression instrumentale avec une montée de tension puis un arrêt net, sur la durée choisie.' },
    ],
    lyrics: [
      { label: 'Écrire les paroles', message: 'Aide-moi à écrire des paroles originales qui suivent la direction musicale. Demande-moi le thème et la langue si je ne les ai pas précisés. Garde mes vers déjà écrits.' },
      { label: 'Créer un refrain', message: 'Propose un refrain court et mémorable qui complète mes paroles sur cette musique. Conserve les couplets.' },
    ],
    song: [
      { label: 'Choisir un style', message: 'Aide-moi à définir le genre musical, les instruments et le timbre de la voix. Conserve les paroles.' },
      { label: 'Porter le refrain', message: 'Donne au refrain une couleur mémorable en jouant sur la voix, les harmonies et les instruments. Conserve les paroles.' },
    ],
    sfx: [
      { label: 'Préciser le son', message: 'Aide-moi à décrire un bruitage isolé. Précise la matière, la distance et la résonance, sans musique, dialogue ou chant.' },
      { label: 'Caler le rythme', message: 'Découpe le son en attaque, mouvement puis fin sur la durée choisie, sans musique ni voix.' },
    ],
    ambience: [
      { label: 'Planter le décor', message: 'Propose un fond sonore continu avec des détails au loin et au premier plan. Sans musique ni dialogue.' },
      { label: 'Rendre plus discret', message: 'Crée une ambiance subtile sous une voix off, avec peu de variations. Aucune voix ni musique dans le son généré.' },
    ],
  },
};
const en: Guide = {
  miloTarget: 'Write with Milo', songStyle: 'Style',
  hints: {
    voice: 'Write the exact words to speak in your chosen language.',
    music: 'Describe the instruments, rhythm and progression. This track is instrumental.',
    song: 'Describe the style, instruments and singing voice in at least 10 characters.',
    sfx: 'What happens first and last? Include the material and how close it sounds.',
    ambience: 'Where are we? Describe the background and how the little details change.',
  },
  moods: { epic: 'Epic', tense: 'Suspense', intimate: 'Intimate', dark: 'Dark', dreamy: 'Dreamy', 'sci-fi': 'Science fiction', documentary: 'Documentary' },
  examples: {
    voice: [
      { label: 'Dialogue', text: 'See that light at the end of the platform? When it goes out, we run.' },
      { label: 'Narration', text: 'At dawn, while the city is still asleep, Lina slips on her gloves and glides across the ice.' },
    ],
    music: [
      { label: 'Felt piano', alternate: 'Soft felt piano and muted bass, a subtle steady pulse. End on a delicate sustained note.', text: 'Soft felt piano and muted bass, a subtle steady pulse with space for narration. End on a delicate sustained note. No vocals.', bpm: 90, mood: 'documentary', intensity: 'subtle' },
      { label: 'Chase scene', alternate: 'Syncopated bass and tight drums, rising tension, a brief pause then a final burst of speed. Hard stop.', text: 'Syncopated bass and tight drums, rising tension, a brief pause then a final burst of speed. Hard stop. No vocals.', bpm: 150, mood: 'tense', intensity: 'intense' },
    ],
    song: [
      { label: 'Night pop', alternate: 'Electronic pop, airy chorus. Analog synths over a dancing bass line.', text: 'Electronic pop, intimate low voice, airy two-part chorus. Analog synths over a dancing bass line.', lyrics: 'Rooftops dancing under our feet\nDawn can wait for one more beat\n\nRun, run into the blue\nThe sky holds on to you' },
      { label: 'Acoustic folk', alternate: 'Intimate acoustic folk. Fingerpicked guitar, warm gentle build into the chorus.', text: 'Intimate acoustic folk. Fingerpicked guitar, warm gentle voice, soft backing vocals in the chorus.', lyrics: 'Left my key on the old piano\nFollowed the boats into the shallows\n\nTake me back to shore\nLet me sing once more' },
    ],
    sfx: [
      { label: 'Metal impact', text: 'A heavy latch slams shut in close-up. Brief metallic vibrations echo down a stone corridor, then silence. No music, dialogue or singing.', durationSec: 3 },
      { label: 'Quick transition', text: 'An object cuts through the air from left to right with a brief whoosh, then a sharp click and silence. No music or voices.', durationSec: 3 },
      { label: 'Steps in snow', text: 'Three close footsteps in frozen snow. Sharp crunches underfoot, the last step fading away. No music or voices.', durationSec: 5 },
    ],
    ambience: [
      { label: 'Night train', text: 'A light breeze on a deserted station platform. A steady electrical hum, a distant train approaches and recedes. No voices or music.' },
      { label: 'Forest rain', text: 'Steady rain on leaves, branches swaying and occasional drops close by. Continuous background with no voices or music.' },
    ],
  },
  actions: {
    newVoice: [
      { label: 'Write an intro', message: 'Help me open a voice-over in five seconds. Ask about my subject and tone before suggesting the words.' },
      { label: 'Write a line', message: 'Help me write a short, natural line. Ask who is speaking, who is listening and what is happening.' },
    ],
    voice: [
      { label: 'Shorten', message: 'Shorten my script by half while keeping its meaning and tone. Write only the spoken words.' },
      { label: 'More natural', message: 'Make this sound more natural when spoken without changing the meaning. Write only the spoken words.' },
      { label: 'In English', message: 'Adapt this line to natural spoken English with similar timing and intent. Include only spoken words.' },
    ],
    music: [
      { label: 'Under narration', message: 'Create a direction for an instrumental score that leaves space for a narrator. No vocals.' },
      { label: 'Build tension', message: 'Suggest an instrumental build with rising tension and a hard stop, timed to my selected duration.' },
    ],
    lyrics: [
      { label: 'Write lyrics', message: 'Help me write original lyrics that fit the musical direction. Ask for the subject and language if missing. Keep any lines I have written.' },
      { label: 'Add a chorus', message: 'Write a short memorable chorus that fits the music and my lyrics. Keep the verses.' },
    ],
    song: [
      { label: 'Find a style', message: 'Help me choose a genre, instruments and vocal tone. Leave my lyrics unchanged.' },
      { label: 'Lift the chorus', message: 'Make the chorus stand out with vocal texture, harmonies and instruments. Leave the lyrics unchanged.' },
    ],
    sfx: [
      { label: 'Define the sound', message: 'Describe a single sound effect, including its material, distance and resonance. No music, dialogue or singing.' },
      { label: 'Time the sound', message: 'Time the attack, movement and tail to my chosen duration. No music or voices.' },
    ],
    ambience: [
      { label: 'Set the scene', message: 'Describe a continuous background with distant and near details. No music or dialogue.' },
      { label: 'Make it subtle', message: 'Design subtle, steady room tone for use under narration. Generate no voices or music.' },
    ],
  },
};
const es: Guide = {
  miloTarget: 'Escribir con Milo', songStyle: 'Estilo',
  hints: {
    voice: 'Escribe las palabras exactas en el idioma que quieres escuchar.',
    music: 'Describe los instrumentos, el ritmo y la progresión. La pista será instrumental.',
    song: 'Describe el estilo, los instrumentos y la voz en 10 caracteres o más.',
    sfx: '¿Qué se oye al principio y al final? Indica el material y la distancia.',
    ambience: '¿Dónde estamos? Describe el sonido de fondo y los detalles que van cambiando.',
  },
  moods: { epic: 'Épico', tense: 'Suspense', intimate: 'Íntimo', dark: 'Oscuro', dreamy: 'De ensueño', 'sci-fi': 'Ciencia ficción', documentary: 'Documental' },
  examples: {
    voice: [
      { label: 'Diálogo', text: '¿Ves la luz al final del andén? Cuando se apague, corremos.' },
      { label: 'Narración', text: 'Al amanecer, mientras la ciudad duerme, Lina se pone los guantes y se desliza sobre el hielo.' },
    ],
    music: [
      { label: 'Piano suave', alternate: 'Piano suave y bajo discreto, un pulso constante. Final delicado con una nota sostenida.', text: 'Piano suave y bajo discreto, un pulso constante que deja espacio para la narración. Final delicado con una nota sostenida. Sin voces.', bpm: 90, mood: 'documentary', intensity: 'subtle' },
      { label: 'Persecución', alternate: 'Bajo sincopado y percusión seca. Tensión creciente con una breve pausa antes de la aceleración final. Corte seco.', text: 'Bajo sincopado y percusión seca. Tensión creciente con una breve pausa antes de la aceleración final. Corte seco. Sin voces.', bpm: 150, mood: 'tense', intensity: 'intense' },
    ],
    song: [
      { label: 'Pop nocturno', alternate: 'Pop electrónico, estribillo aéreo. Sintetizadores analógicos y bajo bailable.', text: 'Pop electrónico, voz grave y cercana, estribillo aéreo a dos voces. Sintetizadores analógicos y bajo bailable.', lyrics: 'Los tejados vuelan bajo nuestros pies\nQue espere el día, empieza otra vez\n\nCorre, corre hasta el amanecer\nEl cielo nos vuelve a ver' },
      { label: 'Folk acústico', alternate: 'Folk acústico íntimo. Arpegios de guitarra, una ligera subida en el estribillo.', text: 'Folk acústico íntimo. Arpegios de guitarra, voz cálida y suave, coros ligeros en el estribillo.', lyrics: 'Dejé la llave en el piano\nSeguí los barcos del verano\n\nLlévame al mar\nQue quiero volver a cantar' },
    ],
    sfx: [
      { label: 'Impacto metálico', text: 'Un cerrojo pesado se cierra de golpe en primer plano. Una vibración metálica breve resuena por un pasillo de piedra. Silencio. Sin música, diálogo ni canto.', durationSec: 3 },
      { label: 'Transición rápida', text: 'Un objeto corta el aire de izquierda a derecha, un soplo breve seguido de un clic seco y silencio. Sin música ni voces.', durationSec: 3 },
      { label: 'Pasos en la nieve', text: 'Tres pasos cercanos en la nieve helada, crujidos bajo las botas, el último paso se aleja. Sin música ni voces.', durationSec: 5 },
    ],
    ambience: [
      { label: 'Andén nocturno', text: 'Brisa ligera en un andén desierto. Zumbido eléctrico continuo y un tren lejano que se acerca y se aleja. Sin voces ni música.' },
      { label: 'Lluvia en el bosque', text: 'Lluvia fina y regular sobre las hojas, ramas que se mueven y gotas cercanas. Fondo continuo sin voces ni música.' },
    ],
  },
  actions: {
    newVoice: [
      { label: 'Escribir una intro', message: 'Ayúdame a empezar una voz en off de cinco segundos. Pregúntame por el tema y el tono antes de proponer un texto.' },
      { label: 'Crear una frase', message: 'Ayúdame a escribir una frase corta y natural. Pregúntame quién habla, a quién y qué ocurre en la escena.' },
    ],
    voice: [
      { label: 'Acortar', message: 'Acorta el guion a la mitad sin cambiar el sentido ni el tono. Propón solo las palabras que se dirán.' },
      { label: 'Más natural', message: 'Haz que la voz en off suene más natural sin cambiar el sentido. Incluye solo las palabras que se dirán.' },
      { label: 'En inglés', message: 'Adapta la frase al inglés hablado natural. Conserva la intención y un ritmo similar. Solo las palabras que se dirán.' },
    ],
    music: [
      { label: 'Bajo una narración', message: 'Crea una dirección instrumental para acompañar una narración. Deja espacio para la voz, sin canto.' },
      { label: 'Crear tensión', message: 'Propón una progresión instrumental con tensión creciente y un corte seco, ajustada a la duración elegida.' },
    ],
    lyrics: [
      { label: 'Escribir la letra', message: 'Ayúdame a escribir una letra original que siga la dirección musical. Pregúntame por el tema y el idioma si faltan. Conserva los versos que ya he escrito.' },
      { label: 'Crear un estribillo', message: 'Escribe un estribillo breve y memorable que encaje con mi letra y la música. Conserva las estrofas.' },
    ],
    song: [
      { label: 'Elegir estilo', message: 'Ayúdame a definir el género, los instrumentos y el timbre vocal. Conserva la letra.' },
      { label: 'Realzar el estribillo', message: 'Dale carácter al estribillo con la voz, las armonías y los instrumentos. Conserva la letra.' },
    ],
    sfx: [
      { label: 'Precisar el sonido', message: 'Describe un efecto aislado con su material, distancia y resonancia. Sin música, diálogo ni canto.' },
      { label: 'Ajustar el ritmo', message: 'Divide el sonido en ataque, movimiento y final según la duración elegida. Sin música ni voces.' },
    ],
    ambience: [
      { label: 'Crear un ambiente', message: 'Propón un fondo continuo con detalles lejanos y cercanos. Sin música ni diálogo.' },
      { label: 'Más sutil', message: 'Crea un ambiente sutil y estable para acompañar una narración. Sin voces ni música en el sonido generado.' },
    ],
  },
};

export function audioCreationGuide(locale: string): Guide {
  return locale.startsWith('fr') ? fr : locale.startsWith('es') ? es : en;
}
