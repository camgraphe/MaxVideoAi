import type { InfraCostsReport, InfraCostProviderId } from '@/server/infra-costs-types';

export type CostDay = Record<InfraCostProviderId, number | null> & { date: string; provisional: boolean };
export const sources = ['neon', 'vercel', 's3'] as const;
export const providerName = { neon: 'Neon', vercel: 'Vercel', s3: 'AWS S3' };

export function providerStatus(report: InfraCostsReport, name: InfraCostProviderId) {
  const item = report.providers[name];
  if (!item.configured) return 'Non configuré';
  if (!item.details || item.error) return 'Indisponible';
  if (name === 's3' && report.providers.s3.details?.estimated) return 'Provisoire';
  return item.money.source === 'estimated' ? 'Estimé' : 'Facturé';
}

export function costCoverage(report: InfraCostsReport) {
  const active = sources.filter(name => report.providers[name].details && !report.providers[name].error);
  const known = active.length;
  const sum = (field: 'currentUsd' | 'projectedMonthUsd') => known
    ? active.reduce((total, key) => total + report.providers[key].money[field], 0) : null;
  return { known, current: sum('currentUsd'), projected: sum('projectedMonthUsd') };
}

export function costDays(report: InfraCostsReport): CostDay[] {
  const { neon, vercel, s3 } = report.providers;
  const rows = new Map<string, CostDay>();
  const first = Date.parse(report.period.startIso);
  const end = Math.min(Date.parse(report.period.endIso), Date.parse(report.period.monthEndIso) - 1);
  for (let ms = first; ms <= end && rows.size < 31; ms += 86_400_000) {
    const date = new Date(ms).toISOString().slice(0,10);
    rows.set(date, { date, neon: null, vercel: null, s3: null, provisional: false });
  }
  // Neon daily estimates exclude public transfer. Apply the shared monthly allowance once,
  // in chronological order across all projects, without changing the provider's cost model.
  if (neon.details && !neon.error) {
    const daily = new Map<string, number>();
    for (const point of neon.details.dailyRows) {
      const row = rows.get(point.date);
      if (!row) continue;
      row.neon = (row.neon ?? 0) + point.estimatedUsd;
      daily.set(point.date, (daily.get(point.date) ?? 0) + point.publicTransferGb);
    }
    let remaining = neon.details.rates.includedPublicTransferGb;
    for (const row of rows.values()) {
      if (row.neon === null) continue;
      const traffic = daily.get(row.date) ?? 0;
      row.neon += Math.max(0, traffic - remaining) * neon.details.rates.publicTransferGbUsd;
      remaining = Math.max(0, remaining - traffic);
    }
  }
  if (vercel.details && !vercel.error) for (const point of vercel.details.dailyRows) {
    const row = rows.get(point.date);
    if (row) row.vercel = point.billedUsd;
  }
  if (s3.details && !s3.error) for (const point of s3.details.dailyRows) {
    const row = rows.get(point.date);
    if (row) {
      row.s3 = point.billedUsd;
      row.provisional = point.estimated;
    }
  }
  return [...rows.values()];
}
