'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { buildActivityReceiptsHref } from '@/lib/admin/transaction-history';
import { buildAdminUsersHref } from '@/lib/admin/registration-reporting';
import {
  type Interval, type TrendGrain, type TrendKey, type TrendStyle, type TrendPeriod,
  periodCaption, pointCaption, trendNames, trendScale, trendValue,
} from '@/lib/admin/overview-trends';
import { chartLabelIndices } from '../insights/_lib/insights-chart-model';

type Props = {
  metric: TrendKey;
  grain: TrendGrain;
  style: TrendStyle;
  current: Interval[];
  previous: Interval[];
  excludeInternal: boolean;
};

export function OverviewSpark({ data }: { data: TrendPeriod | null }) {
  if (!data || data.points.length < 2) return null;
  const values = data.points.map(point => point.value);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const coords = values.map((value, i) => `${i / (values.length - 1) * 58 + 1},${max === min ? 10 : 17 - (value - min) / (max - min) * 14}`);
  return <svg className="ov-spark" width="60" height="20" viewBox="0 0 60 20" fill="none" aria-hidden="true">
    <polyline stroke="currentColor" strokeLinejoin="round" strokeWidth="1.25" points={coords.join(' ')}/>
  </svg>;
}

function dataDescription(item: Interval | undefined, metric: TrendKey) {
  return item ? periodCaption(item, true) + ' · ' + trendValue(metric, item.value) : 'Indisponible';
}

function pointHref(metric: TrendKey, point: Interval, excludeInternal: boolean) {
  if (metric === 'signups') return buildAdminUsersHref(point, excludeInternal);
  if (metric === 'topups' || metric === 'charges') return buildActivityReceiptsHref(point, excludeInternal, metric);
  return null;
}

function OverviewTable({ metric, current, previous, excludeInternal }: Props) {
  const drill = metric !== 'active';
  return <div className="ov-data" role="region" aria-label="Données de la courbe" tabIndex={0}>
    <table><thead><tr>
      <th>Intervalle · Madrid</th><th>{trendNames[metric]}</th>
      {previous.length ? <><th>Période précédente</th><th>{trendNames[metric]}</th></> : null}
    </tr></thead>
    <tbody>{Array.from({ length: Math.max(current.length, previous.length) }, (_, index) =>
      <tr key={index}>{[current[index], ...(previous.length ? [previous[index]] : [])].map((point, side) =>
        <td key={side} colSpan={2}>
          {point ? <div>
            {drill ? <Link prefetch={false} href={pointHref(metric, point, excludeInternal)!}>{periodCaption(point, true)}</Link>
              : <span>{periodCaption(point, true)}</span>}
            <strong>{trendValue(metric, point.value)}</strong>
          </div> : '—'}
        </td>)}</tr>)}
    </tbody></table>
  </div>;
}

export function OverviewPlot(props: Props) {
  const { current, previous, metric, grain, style, excludeInternal } = props;
  const id = useId();
  const router = useRouter();
  const plot = useRef<HTMLDivElement>(null);
  const [selected, setSelected] = useState<number | null>(null);
  const size = Math.max(current.length, previous.length);
  if (!size) return <p className="ov-empty">Aucun intervalle écoulé pour cette période.</p>;
  if (style === 'table') return <OverviewTable {...props}/>;
  const bars = style === 'bars' || size === 1;
  const { ticks, max } = trendScale(Math.max(...current.map(item => item.value), ...previous.map(item => item.value)));
  const peak = current.reduce((best, item, i) => item.value > (current[best]?.value ?? 0) ? i : best, 0);
  const x = (index: number) => 100 * (bars ? (index + .5) / size : index / Math.max(1, size - 1));
  const y = (value: number) => 100 * (1 - value / max);
  const path = (points: Interval[]) => points.map((point, index) => `${index ? 'L' : 'M'}${x(index)},${y(point.value)}`).join(' ');
  const clamp = (index: number) => Math.min(size - 1, Math.max(0, index));
  const pointIndex = (event: PointerEvent<HTMLDivElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const position = (event.clientX - rect.left) / Math.max(1, rect.width);
    return clamp(bars ? Math.floor(position * size) : Math.round(position * (size - 1)));
  };
  const index = clamp(selected ?? size - 1);
  const item = current[index];
  const last = current.at(-1);
  const jump = item ? pointHref(metric, item, excludeInternal) : null;
  const keyDown = (event: KeyboardEvent) => {
    const targets: Record<string, number> = {
      ArrowLeft: index - 1, ArrowDown: index - 1, ArrowRight: index + 1, ArrowUp: index + 1,
      Home: 0, End: size - 1, PageUp: index + 7, PageDown: index - 7,
    };
    if (event.key === 'Escape') { setSelected(null); return; }
    if (event.key === 'Enter' && jump) { router.push(jump); return; }
    if (Object.hasOwn(targets, event.key)) {
      event.preventDefault();
      setSelected(clamp(targets[event.key]));
    }
  };
  const width = 100 / size * (previous.length ? .35 : .65);
  const small = chartLabelIndices(size, 3);
  const labels = Array.from(new Set([...chartLabelIndices(size, 8), ...small])).sort((a,b) => a - b);
  const large = chartLabelIndices(size, 8);
  return <div className="ov-plot" ref={plot}>
    <div className="ov-axis" aria-hidden="true">
      <b className="invisible font-normal whitespace-nowrap">{trendValue(metric, max)}</b>
      {ticks.map(tick => <span key={tick} style={{ top: y(tick) + '%' }}>{trendValue(metric, tick)}</span>)}
    </div>
    <div className="ov-plane" tabIndex={0} role="slider" aria-label={trendNames[metric] + ' · parcourir les valeurs'}
      aria-valuemin={1} aria-valuemax={size} aria-valuenow={index + 1}
      aria-valuetext={[dataDescription(item, metric), ...(previous.length ? ['Comparaison ' + dataDescription(previous[index], metric)] : [])].join('. ')}
      onKeyDown={keyDown} onFocus={() => setSelected(value => value ?? size - 1)}
      onBlur={event => { if (!plot.current?.contains(event.relatedTarget)) setSelected(null); }}
      onPointerMove={event => { if (event.pointerType !== 'touch') setSelected(pointIndex(event)); }}
      onPointerDown={event => setSelected(pointIndex(event))}
      onClick={event => {
        if (event.detail && jump && window.matchMedia('(hover: hover)').matches) router.push(jump);
      }}
      onPointerLeave={event => {
        if (event.pointerType === 'mouse' && document.activeElement !== event.currentTarget) setSelected(null);
      }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity=".23"/><stop offset="100%" stopColor="currentColor" stopOpacity=".01"/>
        </linearGradient></defs>
        {ticks.map(tick => <line key={tick} x1="0" x2="100" y1={y(tick)} y2={y(tick)} vectorEffect="non-scaling-stroke"
          stroke="var(--ad-line)" strokeDasharray={tick === 0 ? undefined : '2 3'}/>)}
        {bars ? [previous, current].map((points, series) => <g key={series} fill={series ? 'currentColor' : 'var(--ad-muted)'} fillOpacity={series ? .9 : .4}>
          {points.map((point, i) => <rect key={point.from} x={x(i) - (previous.length ? (series ? 0 : width) : width / 2)}
            width={width} y={y(point.value)} height={100 - y(point.value)} />)}
        </g>) : <>
          {current.length ? <path d={path(current) + ` L${x(current.length-1)},100 L${x(0)},100 Z`} fill={`url(#${id})`}/> : null}
          {previous.length ? <path vectorEffect="non-scaling-stroke" d={path(previous)} stroke="var(--ad-muted)" strokeOpacity=".78"
            strokeDasharray="5 5" strokeWidth="1.6" strokeLinejoin="round" fill="none"/> : null}
          <path vectorEffect="non-scaling-stroke" d={path(current)} stroke="currentColor" fill="none" strokeWidth="2.4" strokeLinejoin="round"/>
        </>}
      </svg>
      {selected == null && current[peak]?.value > 0 ? <span className="ov-peak" aria-hidden="true" style={{
        left: `clamp(20px, ${x(peak)}%, 100% - 24px)`, top: y(current[peak].value) + '%',
      }}>{trendValue(metric, current[peak].value)}</span> : null}
      {!bars && last && selected == null ? <i className="ov-dot" style={{ left: x(current.length-1) + '%', top: y(last.value) + '%' }}/> : null}
      {selected != null ? <i className="ov-marker" style={{ left: x(index) + '%' }}>
        {item ? <i className="ov-dot" style={{ top: y(item.value) + '%' }}/> : null}
        {previous[index] ? <i className="ov-dot ov-muted" style={{ top: y(previous[index].value) + '%' }}/> : null}
      </i> : null}
      {labels.map(i => <span key={i} aria-hidden="true" data-mobile={small.includes(i)} data-desktop={large.includes(i)}
        className="ov-date" style={{ left: x(i) + '%', transform: `translateX(${i === size - 1 ? -85 : i === 0 ? -12 : -50}%)` }}>
        {pointCaption(current[i] ?? previous[i], grain)}
      </span>)}
    </div>
    {selected != null ? <div className="ov-tip" role="status" data-side={x(index) > 50 ? 'left' : 'right'}>
      <strong>{trendNames[metric]}</strong>
      <span>{dataDescription(item, metric)}</span>
      {previous.length ? <span className="ov-muted">{dataDescription(previous[index], metric)}</span> : null}
      {jump ? <Link href={jump} prefetch={false} onBlur={() => setSelected(null)}>{metric === 'signups' ? 'Voir les inscriptions' : 'Voir les reçus'} ↗</Link> : null}
    </div> : null}
  </div>;
}
