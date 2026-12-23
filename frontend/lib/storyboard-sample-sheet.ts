import type { StoryboardGeneratorHandoff } from './storyboard-generator-handoff';
import { isGridCount, visualBoardSize, type GridCount } from './storyboard-grid';

export const HIGH_TIDE_SHEET = '/assets/tools/atelier-v1/high-tide-board.webp';

/** Shared by the preview, the clean download and the Create handoff. */
export function storyboardSampleSheet(count: GridCount, portrait: boolean, rescue = false) {
  const shape = count + (portrait ? '-portrait' : '-landscape') + (rescue && count === 6 ? '-rescue' : '');
  const src = count === 6 && !portrait && !rescue ? HIGH_TIDE_SHEET : '/assets/tools/atelier-v1/high-tide-' + shape + '.webp';
  return { src, id: 'public-high-tide-' + shape, ...visualBoardSize(count, portrait, 1920) };
}

export function identifiedStoryboardSample(id: string, url: string | null | undefined, origin: string) {
  const parts = /^public-high-tide-([468])-(portrait|landscape)(-rescue)?$/.exec(id);
  const count = Number(parts?.[1]);
  if (!parts || !isGridCount(count) || (parts[3] && count !== 6)) return null;
  const sample = storyboardSampleSheet(count, parts[2] === 'portrait', !!parts[3]);
  return url === origin + sample.src ? sample : null;
}

/** Public handoffs only use an exact same-origin illustration. No job IDs,
 * remote media, thumbnails or start images may cross the guest boundary. */
export function sampleFromHandoff(handoff: StoryboardGeneratorHandoff, origin: string) {
  const count = handoff.frameCount;
  if (!isGridCount(count) || handoff.mode !== 'ref2v' || handoff.jobId || handoff.thumbUrl || handoff.imageRef ||
      handoff.startFrameImageUrl || handoff.startFrameJobId || handoff.startFrameRef || handoff.startFrameThumbUrl ||
      handoff.durationSec !== ({ 4: 6, 6: 10, 8: 15 })[count]) return null;
  const portrait = handoff.aspectRatio === '9:16';
  const samples = [storyboardSampleSheet(count, portrait)];
  if (count === 6) samples.push(storyboardSampleSheet(count, portrait, true));
  return samples.find(sample => handoff.imageUrl === origin + sample.src &&
    handoff.width === sample.width && handoff.height === sample.height) ?? null;
}
