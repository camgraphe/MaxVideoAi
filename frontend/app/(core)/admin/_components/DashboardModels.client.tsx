'use client';

import { useState } from 'react';
import { ArrowDown, ArrowUp, Layers3 } from 'lucide-react';
import Image from 'next/image';
import { trendValue } from '@/lib/admin/overview-trends';
import type { OverviewActivity } from '@/server/admin-overview-activity';

type Sort = 'label' | 'count' | 'cents';
const columns = [['label', 'Modèle'], ['count', 'Générations'], ['cents', 'Débits']] as const;

export function DashboardModels({ models }: { models: Awaited<OverviewActivity['models']> }) {
  const [sort, setSort] = useState<Sort>('cents');
  const [asc, setAsc] = useState(false);
  if (!models?.length) return <p className="ov-quiet">{models ? 'Aucune génération terminée sur cette période.' : 'Classement indisponible.'}</p>;
  const rows = [...models].sort((a,b) => {
    const delta = sort === 'label' ? a.label.localeCompare(b.label, 'fr') : a[sort] - b[sort];
    return (asc ? delta : -delta) || b.count - a.count || a.id.localeCompare(b.id);
  }).slice(0,4);
  const field = sort === 'count' ? 'count' : 'cents';
  const max = Math.max(1, ...models.map(model => model[field]));
  return <table className="ov-models">
    <thead><tr>{columns.map(([key,label]) =>
      <th key={key} scope="col" aria-sort={sort === key ? asc ? 'ascending' : 'descending' : 'none'}>
        <button type="button" onClick={() => { setSort(key); setAsc(key === sort ? !asc : key === 'label'); }}>
          {label}{sort === key ? asc ? <ArrowUp size={12}/> : <ArrowDown size={12}/> : null}
        </button>
      </th>)}</tr></thead>
    <tbody>{rows.map(row => <tr key={row.id + ':' + row.label} title={`${row.label} · ${row.users} compte(s) distinct(s)`}>
      <td><span>{row.icon ? <Image unoptimized src={row.icon} width={18} height={18} alt=""/> : <Layers3 size={16}/> }
        <span>{row.label}</span></span></td>
      <td>{row.count.toLocaleString('fr-FR')}</td>
      <td><div><span className="ov-bar" aria-hidden="true"><i style={{ width: row[field] / max * 100 + '%' }}/></span>{trendValue('charges', row.cents)}</div></td>
    </tr>)}</tbody>
  </table>;
}
