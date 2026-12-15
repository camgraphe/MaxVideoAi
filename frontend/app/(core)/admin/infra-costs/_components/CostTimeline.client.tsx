'use client';

import { useState } from 'react';
import { ChartColumn, Table2 } from 'lucide-react';
import { ReportTable } from '@/components/admin/reports/ReportTable.client';
import { formatUsd } from '../_lib/admin-infra-costs-format';
import { type CostDay, sources, providerName } from '../_lib/cost-days';
import './costs.css';

type Provider = typeof sources[number];
const day = new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', day: 'numeric', month: 'short' });
const label = (item: CostDay) => day.format(new Date(item.date + 'T00:00:00Z'));
function value(item: CostDay, name: Provider) {
  const cost = item[name];
  if (cost === null) return '—';
  return formatUsd(cost) + (name === 's3' && item.provisional ? ' *' : '');
}

export function CostTimeline({ days }: { days: CostDay[] }) {
  const [index, select] = useState<number | null>(null);
  const [source, setSource] = useState<Provider | 'all'>('all');
  const [table, showTable] = useState(false);
  const available = sources.filter(name => days.some(item => item[name] !== null));
  if (!available.length) return <p className="ar-empty">Aucune mesure quotidienne disponible pour le moment.</p>;
  const selected = available.filter(name => source === 'all' || source === name);
  const bars = selected.length ? selected : available;
  const points = days.flatMap(item => bars.map(name => item[name] ?? 0));
  const top = Math.max(...points, 0);
  const bottom = Math.min(...points, 0);
  const range = top - bottom || 1;
  const zero = -bottom / range * 100;
  const last = days.reduce((latest, item, i) => bars.some(name => item[name] != null) ? i : latest, 0);
  const active = Math.max(0, Math.min(days.length - 1, index ?? last));
  const describe = (item: CostDay) => [label(item), ...bars.map(name => providerName[name] + ' ' + value(item, name))].join(' · ');
  function pointer(x: number, container: HTMLElement) {
    const rect = container.getBoundingClientRect();
    select(Math.max(0, Math.min(days.length - 1, Math.floor((x - rect.left) / rect.width * days.length))));
  }
  return <section className="cost-trend">
    <div className="ar-line mb-3">
      <h2>Par jour · USD</h2>
      <div className="ar-tools">
        <select className="ad-input" aria-label="Fournisseur du graphique" value={source}
          onChange={event => { setSource(event.target.value as Provider | 'all'); select(null); }}>
          <option value="all">Tous les fournisseurs</option>
          {available.map(name => <option key={name} value={name}>{providerName[name]}</option>)}
        </select>
        <div className="ad-switch" role="group" aria-label="Affichage des coûts">
          <button type="button" aria-label="Graphique" aria-pressed={!table} onClick={() => showTable(false)}><ChartColumn size={15}/></button>
          <button type="button" aria-label="Tableau" aria-pressed={table} onClick={() => showTable(true)}><Table2 size={15}/></button>
        </div>
      </div>
    </div>
    {table ? <ReportTable label="Coûts quotidiens" limitHeight headings={['Date · UTC', ...bars.map(name => providerName[name])]}
      rows={days.map(item => ({
        key: item.date, values: [item.date, ...bars.map(name => item[name])],
        display: [label(item), ...bars.map(name => value(item, name))],
      }))}/> : <>
      <div className="cost-legend">
        <strong>{label(days[active])} · UTC</strong>
        {bars.map(name => <span key={name} data-cost={name}>{providerName[name]} {value(days[active], name)}</span>)}
      </div>
      <div className="cost-graph">
        <div className="cost-scale" aria-hidden="true">
          <span>{formatUsd(top || (bottom < 0 ? 0 : 1))}</span>
          {bottom < 0 && top > 0 && zero > 13 && zero < 87 && <span style={{bottom: zero+'%'}}>0</span>}
          <span>{formatUsd(bottom)}</span>
        </div>
        <div tabIndex={0} role="slider" aria-label="Coûts quotidiens en USD" className="cost-columns"
          aria-valuemin={1} aria-valuemax={days.length} aria-valuenow={active + 1} aria-valuetext={describe(days[active])}
          onKeyDown={event => {
            const steps: Record<string, number> = { ArrowRight: active+1, ArrowLeft: active-1, ArrowUp: active+1, ArrowDown: active-1, Home: 0, End: days.length-1 };
            if (Object.hasOwn(steps, event.key)) {
              event.preventDefault();
              select(Math.max(0, Math.min(days.length - 1, steps[event.key])));
            }
          }}
          onPointerDown={event => pointer(event.clientX, event.currentTarget)}
          onPointerMove={event => { if (event.pointerType === 'mouse') pointer(event.clientX, event.currentTarget); }}>
          <span className="cost-zero" style={{bottom: zero+'%'}}/>
          {days.map((item, i) => <div data-active={active === i || undefined} key={item.date} aria-hidden="true">
            {bars.map(name => {
              const amount = item[name];
              return <i key={name} data-cost={name} data-empty={amount === null || undefined}
                style={{height: Math.abs(amount ?? 0) / range * 100 + '%', bottom: (zero + Math.min(0, amount ?? 0) / range * 100)+'%'}}/>;
            })}
            {i % Math.max(1, Math.ceil(days.length / 7)) === 0 && <span>{item.date.slice(-2)}</span>}
          </div>)}
        </div>
      </div>
    </>}
    <p className="ar-note">Jours en UTC. Les barres manquantes indiquent une donnée absente. La journée en cours est partielle.
      {bars.includes('neon') && ' Neon est estimé.'}{bars.includes('s3') && days.some(item => item.provisional) && ' * Montant AWS provisoire.'}</p>
  </section>;
}
