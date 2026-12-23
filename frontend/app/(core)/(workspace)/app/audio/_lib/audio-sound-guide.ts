import type { AudioCreationDraft } from '@/lib/audio-creation';
import { audioQualityOptions } from '@/lib/audio-quality-options';
import { audioCreationGuide } from './audio-creation-guide';

type SoundWord = readonly [label: string, text: string];
type Words = readonly [en: SoundWord, fr: SoundWord, es: SoundWord];
type Labels = readonly [en: string, fr: string, es: string];
type Idea = { id: string; label: string; text: string; versions: readonly string[] };
type Group = { label: string; values: Idea[] };

const style = {
  cinema: [['Cinematic','Orchestral score with rising strings and brass.'],['Cinéma','Orchestre, cordes en crescendo et cuivres.'],['Cine','Orquesta, cuerdas en crescendo y metales.']],
  pop: [['Pop','Modern pop with a punchy bass line and crisp drums.'],['Pop','Pop moderne, basse ronde et batterie nette.'],['Pop','Pop moderno con bajo redondo y batería definida.']],
  electronic: [['Electronic','Electronic groove, pulsing synths and deep bass.'],['Électro','Pulsations électroniques, synthés et basses profondes.'],['Electrónica','Sintetizadores con pulso y bajos profundos.']],
  acoustic: [['Acoustic','Acoustic guitar, warm piano and brushed drums.'],['Acoustique','Guitare acoustique, piano chaud et balais sur la caisse claire.'],['Acústica','Guitarra acústica, piano cálido y batería con escobillas.']],
} as const satisfies Record<string, Words>;
const singing = {
  woman: [['Female','A clear, expressive female lead vocal.'],['Féminine','Voix féminine claire et expressive.'],['Femenina','Voz femenina clara y expresiva.']],
  man: [['Male','A warm male lead vocal with a close, intimate delivery.'],['Masculine','Voix masculine chaleureuse, proche du micro.'],['Masculina','Voz masculina cálida y cercana al micrófono.']],
  duet: [['Duet','Two distinct singers trade verses and harmonize on the chorus.'],['Duo','Deux voix alternent les couplets et chantent ensemble au refrain.'],['Dúo','Dos voces se alternan en las estrofas y se unen en el estribillo.']],
  choir: [['Choir','A choir singing in layered harmony.'],['Chœur','Chœur à plusieurs voix harmonisées.'],['Coro','Coro con varias voces en armonía.']],
} as const satisfies Record<string, Words>;
const sound = {
  impact: [['Impact','A sharp, isolated impact with a fast decay.'],['Impact','Un choc net et isolé qui retombe vite.'],['Impacto','Un golpe seco y aislado que se apaga rápido.']],
  whoosh: [['Whoosh','A rush of air sweeps rapidly past the listener.'],['Passage','Un souffle traverse rapidement le champ sonore.'],['Barrido','Una ráfaga de aire pasa a toda velocidad.']],
  steps: [['Footsteps','A few footsteps speed up, then stop abruptly.'],['Pas','Quelques pas accélèrent puis s’arrêtent net.'],['Pasos','Unos pasos se aceleran y se detienen en seco.']],
  lock: [['Mechanism','A small mechanism turns and locks with a click.'],['Mécanisme','Un petit mécanisme tourne et se verrouille avec un clic.'],['Mecanismo','Un pequeño mecanismo gira y se cierra con un clic.']],
} as const satisfies Record<string, Words>;
const material = {
  wood: [['Wood','Hollow, textured wood resonance.'],['Bois','Résonance creuse du bois.'],['Madera','Resonancia hueca de la madera.']],
  metal: [['Metal','A bright metallic ring.'],['Métal','Résonance métallique brillante.'],['Metal','Resonancia metálica brillante.']],
  glass: [['Glass','A clear, high glass chime.'],['Verre','Tintement aigu et cristallin du verre.'],['Vidrio','Tintineo agudo y cristalino de vidrio.']],
  stone: [['Stone','Heavy, gritty stone texture.'],['Pierre','Texture lourde et granuleuse de la pierre.'],['Piedra','Textura pesada y granulada de piedra.']],
} as const satisfies Record<string, Words>;
const perspective = {
  close: [['Close','Close to the microphone, dry and detailed.'],['Proche','Tout près du micro, son sec et détaillé.'],['Cerca','Muy cerca del micrófono, sonido seco y detallado.']],
  far: [['Distant','Far away, with softened high frequencies.'],['Loin','Au loin, avec les aigus atténués.'],['Lejos','A lo lejos, con agudos atenuados.']],
  echo: [['With echo','A distinct echo that fades into silence.'],['Avec écho','Un écho distinct se dissipe dans le silence.'],['Con eco','Un eco definido se pierde en el silencio.']],
} as const satisfies Record<string, Words>;
const place = {
  city: [['City','Street ambience with distant traffic and footsteps.'],['Ville','Rue animée, circulation lointaine et bruits de pas.'],['Ciudad','Ambiente urbano con tráfico lejano y pasos.']],
  woods: [['Forest','Wind in the trees and rustling leaves.'],['Forêt','Vent dans les arbres et froissement des feuilles.'],['Bosque','Viento entre los árboles y crujido de hojas.']],
  sea: [['Sea','Waves rolling over pebbles, with a sea breeze.'],['Mer','Vagues sur les galets et souffle du large.'],['Mar','Olas sobre guijarros y brisa marina.']],
  room: [['Indoors','Room tone with soft reflections off the walls.'],['Intérieur','Fond sonore intérieur, légères réflexions sur les murs.'],['Interior','Sonido de sala con leves reflejos en las paredes.']],
} as const satisfies Record<string, Words>;
const atmosphere = {
  calm: [['Calm','A tranquil, steady background with long quiet stretches.'],['Calme','Fond paisible et stable avec de longues respirations.'],['Calma','Fondo tranquilo y estable con amplios silencios.']],
  busy: [['Lively','A bustling space with overlapping layers of activity.'],['Animée','Plusieurs mouvements se croisent dans un espace vivant.'],['Animada','Varias capas de actividad se cruzan en un espacio lleno de vida.']],
  tense: [['Tense','Uneasy stillness broken by occasional sudden noises.'],['Tendue','Silence inquiet ponctué de bruits soudains.'],['Tensa','Silencio inquietante interrumpido por ruidos repentinos.']],
} as const satisfies Record<string, Words>;
const moment = {
  day: [['Day','Daytime ambience with movement in the distance.'],['Jour','Ambiance de jour, mouvement en arrière-plan.'],['Día','Ambiente diurno con movimiento de fondo.']],
  night: [['Night','Late at night, with sparse sounds in the distance.'],['Nuit','En pleine nuit, quelques sons lointains.'],['Noche','De madrugada, con algunos sonidos lejanos.']],
  rain: [['Rain','Fine, continuous rain in the background.'],['Pluie','Pluie fine et continue en fond.'],['Lluvia','Lluvia fina y continua de fondo.']],
} as const satisfies Record<string, Words>;

export function audioSoundGuide(locale: string) {
  const language = locale.startsWith('fr') ? 1 : locale.startsWith('es') ? 2 : 0;
  const label = (values: Labels) => values[language];
  const group = (title: Labels, entries: Record<string, Words>): Group => ({
    label: label(title),
    values: Object.entries(entries).map(([id, words]) => ({
      id, label: words[language][0], text: words[language][1], versions: words.map(word => word[1]),
    })),
  });
  const genre = group(['Style','Style','Estilo'],style);
  return {
    arrangement: label(['Music','Musique','Música']),
    instrumental: label(['Instrumental','Instrumentale','Instrumental']),
    withVocals: label(['With vocals','Avec voix','Con voz']),
    energy: label(['Energy','Énergie','Energía']),
    levels: {
      subtle: label(['Under speech','Sous une voix','Bajo una voz']),
      standard: label(['Balanced','Équilibrée','Equilibrada']),
      intense: label(['Powerful','Intense','Intensa']),
    },
    options: {
      music: [genre],
      song: [genre,group(['Vocals','Chant','Voz'],singing)],
      sfx: [group(['Sound','Son','Sonido'],sound),group(['Material','Matière','Material'],material),group(['Distance','Distance','Distancia'],perspective)],
      ambience: [group(['Place','Lieu','Lugar'],place),group(['Activity','Activité','Actividad'],atmosphere),group(['Scene','Scène','Escena'],moment)],
    },
  };
}

function findLine(line: string, group: Group) {
  return group.values.find(idea => idea.versions.includes(line));
}
export function selectedDirection(prompt: string, group: Group) {
  return prompt.split('\n').map(line => findLine(line,group)).find(Boolean)?.id;
}

/** Each shortcut adds one visible, editable line. Manually edited lines always belong to the author. */
export function changeDirection(prompt: string, group: Group, value: Idea) {
  const lines = prompt.split('\n');
  const index = lines.findIndex(line => Boolean(findLine(line,group)));
  if (index < 0) return prompt ? prompt + '\n' + value.text : value.text;
  if (findLine(lines[index],group)?.id === value.id) lines.splice(index,1);
  else lines[index] = value.text;
  return lines.join('\n');
}

/** Prime only the unused arrangement. Returning to a saved version never replaces it. */
export function acrossMusicVariants(target: 'music' | 'song', source: AudioCreationDraft, saved: AudioCreationDraft): AudioCreationDraft {
  if (saved.arrangementEdited || saved.prompt || saved.lyrics || saved.durationSec !== 30 || saved.bpm !== 110 || saved.mood !== 'dreamy'
    || saved.intensity !== 'standard' || audioQualityOptions(target,saved)?.choice !== 'quality') return saved;
  const from = target === 'song' ? 'music' : 'song';
  const examples = ['en','fr','es'].flatMap(lang => audioCreationGuide(lang).examples[from]);
  const vocals = audioSoundGuide('en').options.song[1];
  const prompt = source.prompt.split('\n')
    .filter(line => target === 'song' || !findLine(line,vocals))
    .map(line => examples.find(example => example.text === line)?.alternate ?? line).join('\n');
  const eco = audioQualityOptions(from,source)?.choice === 'eco';
  const durationSec = from === 'song' && !source.soundModel ? saved.durationSec : source.durationSec;
  return {
    ...saved, prompt, durationSec,
    ...(target === 'music' && eco ? { musicModel: durationSec === 30 ? 'clip' : 'pro' } : {}),
    ...(target === 'song' && eco ? { soundModel:'ace-step' } : {}),
  };
}
