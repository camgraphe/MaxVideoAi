import type { Bucket } from '@/server/openai-plugin-analytics/types';
import s from './plugin.module.css';

export const number = (value: number | null | undefined) => value == null ? '—' : value.toLocaleString('fr-FR');
export const percent = (value: number, base: number) => base ? (value / base).toLocaleString('fr-FR', { style: 'percent', maximumFractionDigits: 0 }) : '—';
const clock = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit' });
const day = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Madrid', day: 'numeric', month: 'short' });
export const stamp = (date: string) => `${day.format(new Date(date))} · ${clock.format(new Date(date))}`;

export function JourneyBars({ steps }: { steps: [string, number][] }) {
  const max = steps[0][1];
  return <ol className={s.steps}>{steps.map(([label, value], index) => <li key={label}>
    <div className={s.stepHead}><span>{label}</span><strong>{number(value)}</strong></div>
    <div className={s.track}><div style={{ width: `${max ? value / max * 100 : 0}%`, background: `var(--step-${index})` }} /></div>
  </li>)}</ol>;
}

export function AcquisitionChart({ data }: { data: Bucket[] }) {
  const ceiling = Math.max(1, ...data.map(row => row.granted));
  const daily = data.length > 1 && Date.parse(data[1].start) - Date.parse(data[0].start) > 12 * 3_600_000;
  const caption = (v: Bucket) => daily ? day.format(new Date(v.start)) : clock.format(new Date(v.start));
  return <div>
    <div className={s.legend}><span><i className={s.grantKey} />Autorisations</span><span><i className={s.activeKey} />Dont activées</span></div>
    <div aria-label="Autorisations et activations par date d’autorisation" className={s.plot}>
      <div className={s.axisY}><span>{number(ceiling)}</span><span>0</span></div>
      <div className={s.plotBody}>{data.map(row => <div className={s.bin} key={row.start} tabIndex={0}
        aria-label={`${stamp(row.start)} · ${row.granted} autorisations, ${row.active} activées`}>
        <div className={s.column} style={{ height: `${row.granted / ceiling * 100}%` }}>
          <div style={{ height: `${row.granted ? row.active / row.granted * 100 : 0}%` }} />
        </div>
        <span className={s.tip}>{stamp(row.start)}<br />{row.granted} autor. · {row.active} act.</span>
      </div>)}</div>
    </div>
    <div className={s.axisX}>{data.length > 0 && [0, ...(data.length > 4 ? [Math.floor(data.length / 2)] : []), ...(data.length > 1 ? [data.length - 1] : [])].map(i =>
      <span key={i}>{caption(data[i])}</span>)}</div>
    <details className={s.details}><summary>Données du graphique</summary><table><thead><tr><th>Début · Madrid</th><th>Autorisations</th><th>Activées</th></tr></thead>
      <tbody>{data.map(row => <tr key={row.start}><td>{stamp(row.start)}</td><td>{row.granted}</td><td>{row.active}</td></tr>)}</tbody></table></details>
  </div>;
}
