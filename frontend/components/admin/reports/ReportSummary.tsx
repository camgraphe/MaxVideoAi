import type { ReactNode } from 'react';
import { AdminDensity } from '../AdminDensity.client';

export type SummaryItem = { label:string; value:ReactNode; note?:ReactNode; tone?:'blue'|'green'|'amber'|'purple'|'red' };
export function ReportSummary({items, label = 'Indicateurs'}: {items:SummaryItem[]; label?:string}) {
  return <dl className="ar-stats" aria-label={label} data-columns={items.length}>
    {items.map(({label,value,note,tone}) => <div key={label} data-tone={tone}>
      <dt>{label}</dt><dd>{value ?? <span className="ar-missing" title="Indisponible">—</span>}</dd>
      {note && <dd>{note}</dd>}
    </div>)}
  </dl>;
}

export function ReportRows({title, rows, description}: {
  title?:string; rows:[string,ReactNode][]; description?:ReactNode;
}) {
  return <section>
    {title && <h2>{title}</h2>}
    <dl className="ar-rows">{rows.map(([name,value]) => <div key={name}>
      <dt>{name}</dt><dd>{value ?? '—'}</dd>
    </div>)}</dl>
    {description && <p className="ar-note">{description}</p>}
  </section>;
}

export function ReportTools({children}: {children?:ReactNode}) {
  return <div className="ar-tools">{children}<AdminDensity/></div>;
}
