'use client';

import Link from 'next/link';
import { useEffect, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import {
  Activity, ArrowDownRight, ArrowUpRight, CalendarDays, ChartColumn, ChartLine, ChevronDown, CircleDollarSign,
  Download, Eye, EyeOff, Info, RefreshCw, Table2, UserPlus, Wallet,
} from 'lucide-react';
import type { MetricsRange, MetricsRangeLabel } from '@/lib/admin/types';
import {
  deltaText, overviewKeys, periodCaption, trendCsv, trendIntervals, trendNames, trendUnits, trendValue,
  type OverviewTrend, type TrendGrain, type TrendKey, type TrendStyle,
} from '@/lib/admin/overview-trends';
import { buildActivityReceiptsHref } from '@/lib/admin/transaction-history';
import { buildAdminUsersHref } from '@/lib/admin/registration-reporting';
import { CustomPeriod } from '@/components/admin/reports/CustomPeriod.client';
import { buildInsightsHref } from '../insights/_lib/insights-navigation';
import { ActiveAccountSummary } from './ActiveAccountSummary';
import { OverviewPlot, OverviewSpark } from './OverviewPlot.client';

type Props = {
  range: MetricsRange;
  prior: MetricsRange;
  trends: OverviewTrend[];
  excludeInternal: boolean;
  focus?: TrendKey;
  format?: TrendStyle;
  weekly: boolean;
  compare: boolean;
  asOf?: string;
};
// Keep automatic selection separate from a chosen metric, including an explicit signup view.
type ChartView = { key?: TrendKey; compare: boolean; weekly: boolean; style: TrendStyle };

function setChartParams(params: URLSearchParams, view: ChartView) {
  const values = {
    focus: view.key ?? null,
    grain: view.weekly ? 'weekly' : null,
    compare: view.compare ? null : '0',
    view: view.style === 'lines' ? null : view.style,
  };
  for (const [name, value] of Object.entries(values)) {
    if (value === null) params.delete(name);
    else params.set(name, value);
  }
}

const periods = [['today', 'Aujourd’hui'], ['24h','24 h'], ['7d','7 j'], ['30d','30 j'], ['90d','90 j']] as const;
const formats = [['lines', 'Courbes', ChartLine], ['bars', 'Barres', ChartColumn], ['table', 'Tableau', Table2]] as const;
const icons = { signups: UserPlus, active: Activity, topups: Wallet, charges: CircleDollarSign };
const descriptions = {
  signups: 'Comptes créés, confirmés ou non. Ouvre un point pour retrouver les inscriptions correspondantes.',
  active: 'La date retenue est celle du lancement. Les simples connexions, les essais en attente, les échecs et les imports externes ne comptent pas.',
  topups: 'Crédits ajoutés au portefeuille en USD. Les encaissements Stripe sont détaillés séparément dans l’historique, par devise.',
  charges: 'Débits de génération en USD avant remboursements. Les reprises de crédit sont exclues.',
};

function Metric({ metric, compare, selected, select }: {
  metric: OverviewTrend; compare: boolean; selected: boolean; select: () => void;
}) {
  const { current, previous, key } = metric;
  const Icon = icons[key];
  const direction = current && previous ? Math.sign(current.total - previous.total) : 0;
  return <button type="button" className="ov-metric" data-metric={key} aria-pressed={selected} onClick={select}>
    <span>
      <Icon size={16} strokeWidth={1.7}/>
      {key === 'active' ? 'Comptes actifs uniques' : <>{trendNames[key]}<OverviewSpark data={current}/></>}
    </span>
    <span>
      {current ? <strong>{trendValue(key, current.total)}</strong> : <strong className="ov-unavailable">Indisponible</strong>}
      {compare && current && previous ? <small data-direction={direction}
        title={`Période précédente · ${trendValue(key, previous.total)}`}>
        {direction > 0 ? <ArrowUpRight size={14}/> : direction < 0 ? <ArrowDownRight size={14}/> : null}
        <span className="sr-only">{direction < 0 ? 'Baisse de ' : direction > 0 ? 'Hausse de ' : 'Stable '}</span>
        {deltaText(current.total, previous.total)}
      </small> : null}
    </span>
  </button>;
}

function saveCsv(key: TrendKey, content: string, range: MetricsRange, grain: TrendGrain, exclude: boolean) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
  link.download = `maxvideoai-${key}-${grain}-${range.label}-${range.to.slice(0,10)}-${exclude ? 'hors-admin' : 'complet'}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 5000);
}

export function DashboardActivity({ range, prior, trends, excludeInternal, asOf, ...initial }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const [view, setView] = useState<ChartView>({
    key: initial.focus,
    compare: initial.compare,
    weekly: initial.weekly,
    style: initial.format ?? 'lines',
  });
  const { compare, weekly, style } = view;
  const key = view.key ?? trends.find(item => item.current)?.key ?? overviewKeys[0];
  function changeView(patch: Partial<ChartView>) {
    const next = { ...view, ...patch };
    setView(next);
    // The series are already loaded. Keep refresh and bookmarks in sync without another report request.
    const url = new URL(window.location.href);
    setChartParams(url.searchParams, next);
    window.history.replaceState(null, '', url.pathname + url.search + url.hash);
  }
  const [info, setInfo] = useState(false);
  const grain: TrendGrain = range.days === 1 ? 'hour' : weekly && range.days >= 14 ? 'week' : 'day';
  const trend = trends.find(row => row.key === key)!;
  const current = trendIntervals(trend.current, grain);
  const previous = compare ? trendIntervals(trend.previous, grain) : [];
  const title = `${trendNames[key]} par ${trendUnits[grain]}`;
  const href = (period: MetricsRangeLabel, excluded = excludeInternal, fixed = asOf) => {
    const params = new URLSearchParams({ range: period });
    if (!excluded) params.set('excludeAdmin', '0');
    if (period === 'custom') params.set('days', String(range.days));
    setChartParams(params, view);
    if (fixed) params.set('asOf', fixed);
    return '/admin?' + params;
  };
  const detailsHref = buildInsightsHref({ range: range.label, days: range.days, excludeAdmin: excludeInternal,
    focus: key, grain: grain === 'week' ? 'weekly' : 'daily', compare, asOf: range.to });
  const caption = range.days === 1 ? periodCaption(range, true) : periodCaption(range);
  const exclusionLabel = key === 'active' || key === 'signups'
    ? 'Compte admin exclu.' : 'Compte admin et crédits manuels exclus.';
  const year = new Date(range.to).toLocaleDateString('fr-FR', { timeZone: 'Europe/Madrid', year: 'numeric' });
  return <section className="ov-activity" data-metric={key} aria-labelledby="admin-title" aria-busy={!ready || pending}>
    <fieldset className="ov-controls" aria-label="Commandes du graphique" disabled={!ready}>
      <header className="ad-heading">
        <div>
          <h1 id="admin-title">Vue d’ensemble</h1>
          <div className="ov-period">
            <CalendarDays size={14}/><span title={periodCaption(range, true)}>{caption}{range.days > 1 ? ' ' + year : ''}</span>
            <span>·</span><Link prefetch={false} href={href(range.label,!excludeInternal)}
              title={excludeInternal ? 'Inclure les comptes et les crédits internes' : 'Exclure les comptes et les crédits internes'}>
              {excludeInternal ? 'Hors admin' : 'Admin inclus'}
            </Link>
          </div>
        </div>
        <div className="ov-tools">
          <nav className="ad-switch" aria-label="Période du rapport">
            {periods.map(([id,label]) => <Link key={id} href={href(id)} prefetch={false}
              aria-current={range.label === id ? 'page' : undefined}>{label}</Link>)}
            <CustomPeriod days={range.days} active={range.label==='custom'} href={href('custom',excludeInternal,range.to)}/>
          </nav>
          <button type="button" className="ad-icon" aria-label="Actualiser" title="Actualiser jusqu’à maintenant"
            onClick={() => startTransition(() => asOf ? router.replace(href(range.label, excludeInternal, '')) : router.refresh())}>
            <RefreshCw size={15} className={pending ? 'animate-spin' : ''}/>
          </button>
          <button type="button" className="ad-icon" aria-label="Exporter la série en CSV" disabled={!current.length} title="Exporter la série en CSV"
            onClick={() => saveCsv(key, trendCsv(key,current,previous),range,grain,excludeInternal)}><Download size={16}/></button>
        </div>
      </header>
      <div className="ov-metrics" role="group" aria-label="Indicateur">
        {trends.map(metric => <Metric key={metric.key} metric={metric} selected={key === metric.key} compare={compare} select={() => changeView({ key: metric.key })}/>)}
      </div>
      <div className="ov-chart-bar">
        <h2>{range.days >= 14 ? <label>
          {title}<ChevronDown size={14}/>
          <select aria-label="Regrouper les valeurs" value={grain} onChange={event => changeView({ weekly: event.target.value === 'week' })}>
            <option value="day">Par jour</option><option value="week">Par semaine</option>
          </select>
        </label> : title}</h2>
        <button type="button" className="ov-details" aria-expanded={info} onClick={() => setInfo(!info)}><Info size={14}/>Détails</button>
        <div className="ov-legend">
          <span>{periodCaption(range)}</span>
          <button type="button" aria-pressed={compare} aria-label="Comparer avec la période précédente"
            title={compare ? 'Masquer la période précédente' : 'Comparer avec la période précédente'} onClick={() => changeView({ compare: !compare })}>
            {compare ? <><span>{periodCaption(prior)}</span><Eye size={14}/></> : <><EyeOff size={14}/> Comparer</>}
          </button>
        </div>
        <div className="ad-switch" role="group" aria-label="Représentation">
          {formats.map(([id,label,Icon]) => <button key={id} type="button" aria-label={label} title={label}
            aria-pressed={style === id} onClick={() => changeView({ style: id })}><Icon size={15}/></button>)}
        </div>
      </div>
    </fieldset>
    {key === 'active' && <ActiveAccountSummary trend={trend} days={range.days} compare={compare}/>}
    {key === 'active' ? <p className="ov-muted" role="note" aria-label="Calcul des comptes actifs">
      Un compte avec au moins une génération réussie apparaît une fois par {trendUnits[grain]} sur le graphique et une seule fois dans le total.
      {range.days > 1 && ' La moyenne quotidienne inclut les jours sans activité et la journée en cours.'}
    </p> : null}
    {info ? <div className="ov-method">
      <p>{descriptions[key]} {excludeInternal ? exclusionLabel : 'Activité interne comprise.'}</p>
      {key === 'active' && range.days > 1 && <p>Si un compte est actif trois jours, il contribue aux trois totaux quotidiens. On additionne ces totaux puis on divise par le nombre de jours de la période pour obtenir la moyenne quotidienne, ou par le nombre de comptes uniques pour obtenir la fréquence moyenne.</p>}
      <p>{periodCaption(range,true)}{compare ? ' · Comparaison du ' + periodCaption(prior,true) : ''}</p>
      {range.label !== '24h' ? <p>La dernière journée est en cours. Les deux périodes sont arrêtées à durée écoulée comparable.</p> : null}
      {grain === 'week' && range.days % 7 ? <p>Premier groupe de {range.days % 7} j, puis tranches de 7 jours.</p> : null}
    </div> : null}
    {trend.current ? <OverviewPlot key={`${key}-${grain}-${style}`} metric={key} style={style} grain={grain} excludeInternal={excludeInternal}
      current={current} previous={previous}/> :
      <p className="ov-empty" role="status">{key === 'signups' ? 'Inscriptions indisponibles' : 'Données indisponibles'} pour cette période.
        <button type="button" disabled={!ready} onClick={() => startTransition(() => router.refresh())}>Réessayer</button></p>}
    <nav className="ov-drill" aria-label="Détail des indicateurs">
      {range.label!=='24h' && <span className="ov-partial">{grain==='hour'?'Heure en cours':grain==='week'?'Dernière semaine en cours':'Dernière journée en cours'}</span>}
      {key === 'charges' || key === 'topups'
        ? <Link prefetch={false} href={buildActivityReceiptsHref(range, excludeInternal, key)}>
            {key === 'charges' ? 'Voir les débits' : 'Voir les recharges'}
          </Link>
        : key==='active' ? <Link prefetch={false} href={'/admin/engines?'+detailsHref.split('?')[1]}>Répartition par modèle</Link>
        : <Link prefetch={false} href={buildAdminUsersHref(range,excludeInternal)}>Comptes de la période</Link>}
      <Link prefetch={false} href={detailsHref}>Historique et paiements</Link>
    </nav>
  </section>;
}
