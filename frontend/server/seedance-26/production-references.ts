import directions from '../../../docs/model-launch/seedance-2-6/production-references.json';
import type { Shot } from './shot-list';

// Kept outside the film digest. A guide is optional and never replaces an
// approved text-only prompt, a required frame or a measured test.
export const referenceCue = 'Use the supplied stills as casting and art direction. Take identity, wardrobe and the feel of the location from them. Choose a fresh opening composition and build the transitions through movement and sound. Keep the story beats below. The photographs are free references, never first or last frames.';

export function imageDirection(shot: Pick<Shot, 'mode' | 'id' | 'category'>) {
  if (shot.mode !== 't2v' || !['launch', 'page'].includes(shot.category) || !Object.hasOwn(directions, shot.id)) return null;
  return directions[shot.id as keyof typeof directions];
}

/** Select a variant by private ID only. No path, URL, attachment or owner is supplied by the caller. */
export function referenceVariant<T extends Shot>(shot: T) {
  if (!imageDirection(shot)) return null;
  return { ...shot, mode: 'ref2v' as const, prompt: referenceCue + '\n\n' + shot.prompt };
}

export function productionShot<T extends Shot>(shots: T[], key: string) {
  if (!key.endsWith('-refs')) return shots.find(shot => shot.id === key);
  const base = shots.find(shot => shot.id + '-refs' === key);
  return base && referenceVariant(base);
}
