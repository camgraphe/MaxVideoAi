export type OverallInputs = {
  fidelity?: number | null;
  motion?: number | null;
  consistency?: number | null;
  reviewStatus?: string;
  editorialOverall?: number;
};

export function computeBenchmarkOverall(score: OverallInputs): number | null {
  const values = [score.fidelity, score.motion, score.consistency].filter(
    (value): value is number => typeof value === 'number'
  );
  if (!values.length) return null;
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.round(average * 10) / 10;
}

export function hasEditorialOverall(score: OverallInputs): score is OverallInputs & { editorialOverall: number } {
  const { editorialOverall } = score;
  return score.reviewStatus === 'editorial-estimated' && typeof editorialOverall === 'number'
    && editorialOverall > 0 && editorialOverall <= 10;
}

/** Keep an explicitly assigned editorial grade separate from the three-criterion mean. */
export function resolvePublishedOverall(score?: OverallInputs | null): number | null {
  if (!score) return null;
  return hasEditorialOverall(score) ? score.editorialOverall : computeBenchmarkOverall(score);
}
