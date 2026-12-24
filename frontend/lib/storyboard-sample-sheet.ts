import { storyboardFilmSheets } from './storyboard-film';
import { isStoryboardDuration } from './storyboard-timing';
import type { StoryboardGeneratorHandoff } from './storyboard-generator-handoff';
import { isGridCount, visualBoardSize, type GridCount } from './storyboard-grid';

// Include the grid generation in the original path. Every responsive size
// must miss cached pre-v2 crops when the physical rows or columns change.
const SHEET_PREFIX = '/assets/tools/atelier-v1/high-tide-v2-';
export const HIGH_TIDE_SHEET = SHEET_PREFIX + '6-landscape.webp';

export type StoryboardIllustration = 'original' | 'rescue' | 'key' | 'gate';

/** Shared by the preview, the clean download and the Create handoff. */
export function storyboardSampleSheet(count: GridCount, portrait: boolean, rescue = false, part?: 'key' | 'gate') {
  if (part && count !== 6) throw new Error('Unsupported storyboard sample.');
  const shape = count + (portrait ? '-portrait' : '-landscape') + (part ? '-' + part : rescue && count === 6 ? '-rescue' : '');
  const src = SHEET_PREFIX + shape + '.webp';
  return { src, id: 'public-high-tide-' + shape, ...visualBoardSize(count, portrait, 1920) };
}

export function storyboardIllustration(count: GridCount, portrait: boolean, illustration: StoryboardIllustration) {
  return storyboardSampleSheet(count, portrait, illustration === 'rescue',
    illustration === 'key' || illustration === 'gate' ? illustration : undefined);
}

export function identifiedStoryboardSample(id: string, url: string | null | undefined, origin: string) {
  const parts = /^public-high-tide-([468])-(portrait|landscape)(?:-(rescue|key|gate))?$/.exec(id);
  const count = Number(parts?.[1]);
  if (!parts || !isGridCount(count) || (parts[3] && count !== 6)) return null;
  const sample = storyboardIllustration(count, parts[2] === 'portrait', (parts[3] || 'original') as StoryboardIllustration);
  return url === origin + sample.src ? sample : null;
}

/** Public handoffs only use an exact same-origin illustration. No job IDs,
 * remote media, thumbnails or start images may cross the guest boundary. */
export function sampleFromHandoff(handoff: StoryboardGeneratorHandoff, origin: string) {
  const count = handoff.frameCount;
  if (!isGridCount(count) || handoff.mode !== 'ref2v' || handoff.jobId || handoff.thumbUrl || handoff.imageRef ||
      handoff.startFrameImageUrl || handoff.startFrameJobId || handoff.startFrameRef || handoff.startFrameThumbUrl ||
      !isStoryboardDuration(handoff.durationSec)) return null;
  const portrait = handoff.aspectRatio === '9:16';
  if (handoff.film) {
    const sheets = storyboardFilmSheets(handoff);
    if (!sheets || sheets.some((sheet, i) => {
      const expected = storyboardSampleSheet(6, portrait, false, i === 1 ? 'key' : i === 2 ? 'gate' : undefined);
      return sheet.frameCount !== 6 || sheet.width !== expected.width || sheet.height !== expected.height ||
        (sheet.imageUrl !== origin + expected.src && (i !== 0 || sheet.imageUrl !== origin + storyboardSampleSheet(6, portrait, true).src));
    })) return null;
  }
  const samples = [storyboardSampleSheet(count, portrait)];
  if (count === 6) samples.push(storyboardSampleSheet(count, portrait, true),
    storyboardIllustration(count, portrait, 'key'), storyboardIllustration(count, portrait, 'gate'));
  return samples.find(sample => handoff.imageUrl === origin + sample.src &&
    handoff.width === sample.width && handoff.height === sample.height) ?? null;
}
