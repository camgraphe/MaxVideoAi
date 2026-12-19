import creative from '../../../docs/model-launch/seedance-2-6/creative.json';
import frames from '../../../docs/model-launch/seedance-2-6/frames.json';
import scorePlan from '../../../docs/model-launch/seedance-2-6/score-plan.json';
import later from '../../../docs/model-launch/seedance-2-6/source-video.json';
import methodology from '../../../data/benchmarks/benchmark-methodology.v1.json';
import standardEn from '../../../content/models/en/seedance-2-6.json';
import standardFr from '../../../content/models/fr/seedance-2-6.json';
import standardEs from '../../../content/models/es/seedance-2-6.json';
import flashEn from '../../../content/models/en/seedance-2-6-flash.json';
import flashFr from '../../../content/models/fr/seedance-2-6-flash.json';
import flashEs from '../../../content/models/es/seedance-2-6-flash.json';

export type Shot = {
  id: string;
  engineId: string;
  category: 'launch' | 'page' | 'image' | 'score' | 'later';
  mode: string;
  title: string;
  usage: string;
  review: string;
  requires: string[];
  prompt: string;
  aspectRatio: string;
  durationSec?: number;
  resolution?: string;
  generateAudio?: boolean;
  translations?: { fr: string; es: string };
  copy?: typeof creative[number]['copy'];
  criteria?: string[];
  experimental?: boolean;
  twin?: string;
};

const standard = standardEn.cinematic.modelSlug;
const flash = flashEn.cinematic.modelSlug;
const pages = {
  [standard]: { en: standardEn, fr: standardFr, es: standardEs },
  [flash]: { en: flashEn, fr: flashFr, es: flashEs },
};
function fromPage(engineId: string, id: string) {
  function tab(locale: 'en' | 'fr' | 'es') {
    const item = pages[engineId][locale].prompting.tabs.find(t => t.id === id);
    if (!item) throw new Error('Missing prompt ' + [locale, engineId, id].join('/'));
    return item;
  }
  return { title: tab('fr').title, prompt: tab('en').copy, translations: { fr: tab('fr').copy, es: tab('es').copy } };
}

function launch(engineId: string): Shot[] {
  return ['vertical', 'match', 'hero'].map(slot => {
    const film = creative.find(f => f.engineId === engineId && f.slot === slot)!;
    return {
      ...film, category: 'launch', title: film.copy.fr.title, mode: 't2v', requires: [],
      usage: slot === 'match' ? 'Comparaison à réglages identiques' : slot === 'hero' ? 'Film d’ouverture' : 'Premier essai vertical',
      twin: slot === 'match' ? creative.find(f => f.engineId !== engineId && f.slot === slot)!.id : undefined,
    };
  });
}

function page(engineId: string): Shot[] {
  const film = (id: string, usage: string, durationSec: number, aspectRatio: string, resolution: string, generateAudio: boolean, review: string): Shot =>
    ({ id, engineId, category: 'page', usage, mode: 't2v', durationSec, aspectRatio, resolution, generateAudio, review,
      requires: [], ...fromPage(engineId, id) });
  const result = engineId === standard ? [
    film('tracking', 'Créer · mouvement et arrêt caméra', 14, '16:9', '720p', true,
      'Regarder le seuil de la cuisine dès que la roue touche la flaque. Le cadre se fixe, le vélo continue, les cuisiniers apparaissent. La livreuse doit rendre leur geste.'),
    film('downbeat', 'Prompt Lab · caméra fixe', 14, '9:16', '720p', true,
      'Le vent continue de déplacer le tissu pendant que la vague attend. Le téléphone reste à gauche, la baguette à droite. Vérifier la réplique puis la rupture de la vague au coup de poignet.'),
  ] : [
    film('opening', 'Créer · prise A', 10, '9:16', '1080p', true,
      'Voir les téléphones, le parapluie qui masque le baiser puis le talon rouge qui se lève. Aucun visage du couple ne doit dépasser une fois le cercle formé.'),
    film('variation', 'Prompt Lab · prise B', 10, '9:16', '1080p', true,
      'Isoler le retard de deux secondes à l’ouverture. Garder cadrage, scène, durée et son identiques. Comparer le premier instant où l’on comprend la complicité de la photographe.'),
  ];
  for (const scene of frames.filter(s => s.engineId === engineId)) {
    const { aspectRatio, resolution, durationSec, generateAudio, inputs } = scene;
    for (const input of inputs) {
      result.push({ id: input.id, engineId, category: 'image', title: input.title.fr, aspectRatio,
        mode: input.editOf ? 'edit' : 'still', requires: input.editOf ? [input.editOf] : [],
        usage: input.editOf ? 'Dernière image · retoucher le départ' : 'Image de départ',
        prompt: input.prompt, review: input.review });
    }
    result.push({
      id: scene.shotId,
      engineId, category: 'page', mode: 'i2v', usage: scene.id === 'image' ? 'Animer · image seule' : 'Relier · départ et arrivée',
      aspectRatio, durationSec, resolution, generateAudio, review: scene.review, requires: inputs.map(i => i.id),
      ...(scene.tabId ? fromPage(engineId, scene.tabId) : { title: scene.title.fr, prompt: scene.prompt! }),
    });
  }
  return result;
}

const scoreTitles: Record<string, string> = {
  'hands-object': 'Les mains du céramiste', 'two-character-continuity': 'Deux personnages et une carte',
  'fast-motion-camera': 'Suivi d’un vélo en mouvement', 'product-text': 'Lire les deux lignes sur la canette',
  'cinematic-materials': 'Reflets, vapeur et matières', 'camera-control': 'Travelling vers une chaise rouge',
  'dialogue-lipsync': 'Synchroniser la phrase et les lèvres', 'three-shot-sequence': 'Trois plans avec le même appareil photo',
};

function score(engineId: string): Shot[] {
  return scorePlan.shots.map(s => {
    const prompt = methodology.promptPack.find(p => p.id === s.id)!.prompt;
    return { ...s, id: 'score-' + s.id + (engineId === flash ? '-flash' : ''), engineId, category: 'score',
      title: scoreTitles[s.id], usage: 'Scoreboard · protocole ' + scorePlan.methodologyVersion, prompt, requires: [] };
  });
}

function sourceVideos(engineId: string): Shot[] {
  return later.filter(s => s.engineId === engineId).map(s => ({
    ...s, category: 'later', usage: s.mode === 'v2v' ? 'Modifier' : s.mode === 'extend' ? 'Prolonger' : 'Références mixtes',
    aspectRatio: ['eclipse', 'photographer'].includes(s.id) ? '9:16' : '16:9', resolution: engineId === standard ? '720p' : '1080p', generateAudio: true,
  }));
}

/** Local, server-only working material. No unpublished copy belongs in a browser preset registry. */
export function plannedShots(): Shot[] {
  const shots = [launch, page, score, sourceVideos].flatMap(group => [standard, flash].flatMap(group));
  const ids = new Set<string>();
  for (const s of shots) {
    if (!s.id || ids.has(s.id) || !s.title || !s.prompt?.trim() || s.requires.some(id => !ids.has(id))) {
      throw new Error('Invalid or out-of-order brief ' + s.id);
    }
    ids.add(s.id);
  }
  return shots;
}
