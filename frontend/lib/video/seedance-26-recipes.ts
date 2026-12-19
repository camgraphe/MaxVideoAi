import records from '@/config/seedance-26-public-recipes.json';

type Recipe = {
  model: string;
  kind: string;
  id: string;
  mode: string;
  frames: { id: string; url: string; width: number; height: number }[];
  prompt: string;
  settings: { durationSec: number; resolution: string; aspectRatio: string; audio: boolean };
};

// This public projection never imports unselected models, draft films or local decisions.
const scenes: Recipe[] = records;

export function getSeedanceScene(model: string, kind: string) {
  return scenes.find(scene => scene.model === model && scene.kind === kind);
}

export function getSeedanceSceneFrame(model: string, id: string) {
  return scenes.filter(scene => scene.model === model).flatMap(scene => scene.frames).find(frame => frame.id === id);
}

export function getSeedanceScenePreset(engineId: string, exampleId: string) {
  const scene = scenes.find(entry => entry.model === engineId && entry.id === exampleId);
  if (!scene || (scene.mode !== 't2v' && scene.mode !== 'i2v'
    && scene.mode !== 'ref2v' && scene.mode !== 'v2v' && scene.mode !== 'extend')) return null;
  const { mode, prompt, settings } = scene;
  return { engineId, mode, prompt, snapshot: {
    schemaVersion: 1, surface: 'video', engineId, inputMode: mode, prompt, core: settings, refs: {},
  } };
}
