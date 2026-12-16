import type { ChartGranularity, ChartPoint } from './insights-types';

export function aggregateChartPoints(points: ChartPoint[], granularity: ChartGranularity, bucketValues?: number[]): ChartPoint[] {
  if (granularity === 'daily') return points;

  const buckets: ChartPoint[] = [];
  const firstBucketDays = points.length % 7 || 7;
  for (let index = 0; index < points.length;) {
    const bucketDays = index === 0 ? firstBucketDays : 7;
    const group = points.slice(index, index + bucketDays);
    index += bucketDays;
    const first = group[0];
    const last = group[group.length - 1];
    if (!first || !last) continue;
    const lastRegistrationWindow = group.flatMap((point) => point.registrationWindow ?? []).at(-1);
    const registrationWindow = first.registrationWindow && lastRegistrationWindow
      ? { from: first.registrationWindow.from, to: lastRegistrationWindow.to }
      : undefined;
    buckets.push({
      date: last.date,
      label: first.label === last.label ? first.label : `${first.label}–${last.label}`,
      value: bucketValues?.[buckets.length] ?? group.reduce((sum, point) => sum + point.value, 0),
      bucketDays: group.length,
      ...(registrationWindow ? { registrationWindow } : {}),
    });
  }
  return buckets;
}

export function chartLabelIndices(length: number, maxLabels = 5): number[] {
  if (length <= 0) return [];
  if (length === 1) return [0];
  const count = Math.min(length, Math.max(2, maxLabels));
  return Array.from(new Set(Array.from({ length: count }, (_, step) => Math.round((step * (length - 1)) / (count - 1)))));
}
