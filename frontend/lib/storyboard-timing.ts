import type { GridCount } from './storyboard-grid';

const DEFAULT_CUTS = {
  4: [0, 1.5, 3, 4.5, 6],
  6: [0, 2, 3.5, 5, 6.5, 8, 10],
  8: [0, 2, 4, 6, 7.5, 9, 11, 13, 15],
} as const;

export const SHOT_TIMING_KEY = 'Shot boundaries in seconds';
export const MIN_SHOT_TENTHS = 2;

export function validStoryboardCuts(count: number, duration: number, cuts?: readonly number[]): cuts is number[] {
  return Boolean(cuts && cuts.length === count + 1 && cuts[0] === 0 && cuts[count] === duration &&
    cuts.every((time, i) => Number.isSafeInteger(time * 10) &&
      (i === 0 || time * 10 - cuts[i - 1] * 10 >= MIN_SHOT_TENTHS)));
}

/** Absolute cut positions in seconds, including the first and last endpoints. */
export function storyboardCuts(count: GridCount, duration?: number, saved?: readonly number[]): number[] {
  const pattern = DEFAULT_CUTS[count];
  const preset = pattern[pattern.length - 1];
  const total = duration && Number.isFinite(duration) && duration > 0 ? duration : preset;
  if (validStoryboardCuts(count, total, saved)) return [...saved];
  if (total === preset) return [...pattern];
  // Legacy sheets may use another total. Round absolute positions, never accumulate rounding errors.
  return Array.from({ length: count + 1 }, (_, index) => Math.round(index * total * 10 / count) / 10);
}

export function changeStoryboardCut(cuts: readonly number[], index: number, time: number) {
  const next = [...cuts];
  if (!Number.isInteger(index) || index <= 0 || index >= cuts.length - 1 || !Number.isFinite(time)) return next;
  const min = cuts[index - 1] * 10 + MIN_SHOT_TENTHS;
  const max = cuts[index + 1] * 10 - MIN_SHOT_TENTHS;
  next[index] = Math.min(max, Math.max(min, Math.round(time * 10))) / 10;
  return next;
}

export function shotTime(cuts: readonly number[], index: number) {
  return `${cuts[index]}–${cuts[index + 1]} s`;
}

export function shotTimingLine(count: GridCount, duration: number, saved?: number[]) {
  return `${SHOT_TIMING_KEY}: ${storyboardCuts(count, duration, saved).join(' | ')}`;
}

export function readStoryboardCuts(line: string | null | undefined, count: number, duration: number): number[] | undefined {
  if (!line || !/^\d+(?:\.\d)?(?: *\| *\d+(?:\.\d)?){4,8}$/.test(line)) return;
  const cuts = line.split('|').map(Number);
  return validStoryboardCuts(count, duration, cuts) ? cuts : undefined;
}
