import { activeAccountStats, deltaText, type OverviewTrend } from '@/lib/admin/overview-trends';

const number = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 2 });
const metrics = [
  ['unique', 'Comptes uniques sur la période'],
  ['daily', 'Comptes actifs par jour en moyenne'],
  ['daysPerAccount', 'Jours actifs par compte en moyenne'],
] as const;

export function ActiveAccountSummary({ trend, days, compare }: {
  trend: OverviewTrend;
  days: number;
  compare: boolean;
}) {
  const current = activeAccountStats(trend.current, days);
  if (!current) return null;
  const previous = compare ? activeAccountStats(trend.previous, days) : null;

  return <dl className="ov-active-summary" aria-label="Activité des comptes">
    {metrics.map(([key, label]) => {
      const value = current[key];
      const prior = previous?.[key];
      const direction = value != null && prior != null ? Math.sign(value - prior) : 0;
      return <div key={key}>
        <dt>{label}</dt>
        <dd>
          <strong>{value == null ? '—' : number.format(value)}</strong>
          {previous && <span>contre {prior == null ? '—' : number.format(prior)}<span className="sr-only"> sur la période précédente</span></span>}
          {value != null && prior != null && <span data-direction={direction}>
            {prior > 0 && (direction > 0 ? '+' : direction < 0 ? '−' : '')}{deltaText(value, prior)}
          </span>}
        </dd>
      </div>;
    })}
  </dl>;
}
