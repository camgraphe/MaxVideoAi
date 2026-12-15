import type { ReviewMedia } from './moderation-media';

/** A transient cue has no URL. A replay always obtains a new authorized file list. */
export type ReviewCue = {
  kind: ReviewMedia['kind'];
  index: number;
  count: number;
  seconds?: number;
};

export function captureCue(outputs: ReviewMedia[], index: number, player?: HTMLMediaElement | null): ReviewCue | undefined {
  const file = outputs[index];
  if (!file || file.thumbnailOnly) return;
  const cue: ReviewCue = { kind: file.kind, index, count: outputs.length };
  if (file.kind !== 'image' && player && !player.ended && Number.isFinite(player.currentTime) && player.currentTime >= 0.1) {
    cue.seconds = Math.floor(player.currentTime * 10) / 10;
  }
  return cue;
}

export function matchCue(cue: ReviewCue | undefined, outputs: ReviewMedia[]) {
  if (!cue || cue.count !== outputs.length) return;
  const media = outputs[cue.index];
  return media && !media.thumbnailOnly && media.kind === cue.kind ? cue : undefined;
}

export function restoreCue(player: HTMLMediaElement, seconds: number | undefined) {
  if (!seconds || seconds < 0 || !Number.isFinite(seconds) || !(seconds < player.duration)) return;
  // Streams without range access can still be played from the beginning.
  try { player.currentTime = seconds; } catch { /* Browser disallows seeking on this source. */ }
}

export function cueText(cue: ReviewCue) {
  const label = { image: 'Image', video: 'Vidéo', audio: 'Audio' }[cue.kind];
  const variant = cue.count > 1 ? ' · Variante ' + (cue.index + 1) + '/' + cue.count : '';
  const position = cue.seconds ? ' · ' + Math.floor(cue.seconds / 60) + ':'
    + (cue.seconds % 60).toFixed(1).padStart(4, '0').replace('.', ',') : '';
  return label + variant + position;
}
