/** Aggregate-only timing contract; never send job identities or prompts to the browser. */
export type GenerationTimingCell = {
  mode: string | null;
  durationSec: number | null;
  resolution: string | null;
  sampleCount: number;
  averageDurationMs: number;
  recentSampleCount: number;
  recentAverageDurationMs: number | null;
  priorMedianDurationMs?: number | null;
  recentMedianDurationMs?: number | null;
  stdDevDurationMs?: number | null;
  recentStdDevDurationMs?: number | null;
};

/** The legacy field name carries the selected wait estimate in milliseconds. */
export type GenerationTimingSelection = { averageDurationMs: number; sampleCount: number };
const MIN_REFERENCE_SAMPLES = 5;
const MAX_NEIGHBOR_DURATION_RATIO = 1.5;

export function normalizeTimingResolution(value: string | null | undefined): string | null {
  return value?.trim().toLowerCase() || null;
}

function guardedMean(cell: GenerationTimingCell): GenerationTimingSelection | null {
  if (!(cell.sampleCount > 0) || !Number.isFinite(cell.averageDurationMs) || cell.averageDurationMs <= 0) return null;
  const recentCount = cell.recentSampleCount;
  const oldCount = cell.sampleCount - recentCount;
  const oldWeight = Math.min(MIN_REFERENCE_SAMPLES, oldCount);
  // Sparse cells and older API responses use the original guarded mean.
  const recentAverage = cell.recentAverageDurationMs ?? 0;
  const oldAverage = oldCount > 0
    ? (cell.averageDurationMs * cell.sampleCount - recentAverage * recentCount) / oldCount : 0;
  const useRecent = recentCount >= MIN_REFERENCE_SAMPLES && cell.recentAverageDurationMs != null;
  const averageDurationMs = useRecent ? recentAverage
    : (recentAverage * recentCount + oldAverage * oldWeight) / (recentCount + oldWeight);
  const sampleCount = useRecent ? recentCount : cell.sampleCount;
  const deviation = useRecent ? cell.recentStdDevDurationMs : cell.stdDevDurationMs;
  if (deviation != null && deviation / Math.sqrt(sampleCount) > averageDurationMs / 4) return null;
  return { averageDurationMs, sampleCount };
}

function engineCell(cells: GenerationTimingCell[]) {
  return cells.find(cell => cell.mode === null && cell.durationSec === null && cell.resolution === null);
}

/** The engine picker labels this value as an average. */
export function selectEngineAverageTiming(cells: GenerationTimingCell[]) {
  const root = engineCell(cells);
  return root ? guardedMean(root) : null;
}

function cellEstimate(cell: GenerationTimingCell): GenerationTimingSelection | null {
  if (!(cell.sampleCount > 0) || !Number.isFinite(cell.averageDurationMs) || cell.averageDurationMs <= 0) return null;
  const recentCount = cell.recentSampleCount;
  // A median limits the influence of a delayed completion on a typical wait.
  if (cell.sampleCount >= MIN_REFERENCE_SAMPLES) {
    if (recentCount >= MIN_REFERENCE_SAMPLES && cell.recentMedianDurationMs != null) {
      return { averageDurationMs: cell.recentMedianDurationMs, sampleCount: recentCount };
    }
    if (recentCount < MIN_REFERENCE_SAMPLES && cell.priorMedianDurationMs != null &&
        (recentCount === 0 || cell.recentMedianDurationMs != null)) {
      const oldWeight = Math.min(MIN_REFERENCE_SAMPLES, cell.sampleCount - recentCount);
      const total = cell.priorMedianDurationMs * oldWeight + (cell.recentMedianDurationMs ?? 0) * recentCount;
      return { averageDurationMs: total / (oldWeight + recentCount), sampleCount: cell.sampleCount };
    }
  }
  return guardedMean(cell);
}

function nearbyDurationEstimate(
  cells: GenerationTimingCell[], mode: string, resolution: string, duration: number,
): GenerationTimingSelection | null {
  type Neighbor = { duration: number; median: number; count: number };
  let lower: Neighbor | undefined;
  let upper: Neighbor | undefined;
  for (const cell of cells) {
    const seconds = cell.durationSec;
    const median = cell.recentMedianDurationMs;
    if (cell.mode !== mode || cell.resolution !== resolution || !seconds || seconds === duration ||
        cell.recentSampleCount < MIN_REFERENCE_SAMPLES || median == null ||
        Math.max(seconds, duration) / Math.min(seconds, duration) > MAX_NEIGHBOR_DURATION_RATIO) continue;
    const point = { duration: seconds, median, count: cell.recentSampleCount };
    if (seconds < duration && (!lower || seconds > lower.duration)) lower = point;
    if (seconds > duration && (!upper || seconds < upper.duration)) upper = point;
  }
  if (lower && upper) {
    const fraction = (duration - lower.duration) / (upper.duration - lower.duration);
    return {
      averageDurationMs: lower.median * (1 - fraction) + upper.median * fraction,
      sampleCount: Math.min(lower.count, upper.count),
    };
  }
  const neighbor = lower ?? upper;
  return neighbor ? { averageDurationMs: neighbor.median, sampleCount: neighbor.count } : null;
}

function blend(parent: GenerationTimingSelection | null, child: GenerationTimingSelection | null, count: number) {
  if (!child || count === 0) return parent;
  if (!parent || count >= MIN_REFERENCE_SAMPLES) return child;
  const weight = count / MIN_REFERENCE_SAMPLES;
  return { averageDurationMs: child.averageDurationMs * weight + parent.averageDurationMs * (1 - weight), sampleCount: child.sampleCount };
}

/** Resolve from the broadest observed group to comparable output settings. */
export function selectGenerationTiming(
  cells: GenerationTimingCell[] | null | undefined,
  input: { mode?: string | null; durationSec?: number | null; resolution?: string | null }
): GenerationTimingSelection | null {
  if (!cells?.length) return null;
  const mode = input.mode?.trim().toLowerCase();
  const resolution = normalizeTimingResolution(input.resolution);
  const root = engineCell(cells);
  let result = root ? cellEstimate(root) : null;
  if (!mode) return result;
  const modeCell = cells.find(cell => cell.mode === mode && cell.durationSec === null && cell.resolution === null);
  if (modeCell) result = blend(result, cellEstimate(modeCell), modeCell.sampleCount);
  const duration = input.durationSec;
  if (!resolution || !duration || duration <= 0) return result;
  const exact = cells.find(cell => cell.mode === mode && cell.durationSec === duration && cell.resolution === resolution);
  const neighbor = (exact?.recentSampleCount ?? 0) < MIN_REFERENCE_SAMPLES
    ? nearbyDurationEstimate(cells, mode, resolution, duration) : null;
  if (!exact) return neighbor ?? result;
  if (neighbor) {
    const exactRecent = exact.recentMedianDurationMs;
    return blend(neighbor, exactRecent == null ? null : {
      averageDurationMs: exactRecent, sampleCount: exact.recentSampleCount,
    }, exact.recentSampleCount);
  }
  return blend(result, cellEstimate(exact), exact.sampleCount);
}
