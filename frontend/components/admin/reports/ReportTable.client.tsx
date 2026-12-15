'use client';

import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight } from 'lucide-react';
import { Fragment, useState, type ReactNode } from 'react';

type Scalar = string | number | null;
export type ReportRow = {
  key: string;
  values: Scalar[];
  display?: (ReactNode | undefined)[];
  details?: ReactNode;
};
type Props = {
  label: string;
  headings: string[];
  rows: ReportRow[];
  alignLeft?: number[];
  noSort?: number[];
  empty?: string;
  limitHeight?: boolean;
  footer?: ReactNode;
};

const number = new Intl.NumberFormat('fr-FR', {maximumFractionDigits:2});
const compare = new Intl.Collator('fr', {numeric:true,sensitivity:'base'});

export function ReportTable({label,headings,rows,empty,alignLeft=[0],noSort=[],limitHeight,footer}: Props) {
  const [sort,setSort] = useState<{ column:number; direction: 1|-1 } | null>(null);
  const [expanded,setExpanded] = useState<string|null>(null);
  const sorted = sort ? [...rows].sort((a,b) => {
    const x = a.values[sort.column], y = b.values[sort.column];
    if (x == null || y == null) return Number(x == null)-Number(y == null);
    return sort.direction * (typeof x === 'number' && typeof y === 'number' ? x-y : compare.compare(String(x),String(y)));
  }) : rows;
  if (!rows.length) return <p className="ar-empty">{empty || 'Aucun résultat sur cette période.'}</p>;
  const alignment = (index:number) => alignLeft.includes(index) ? undefined : 'ad-num';
  return <div className="ad-grid ar-table" data-scroll={limitHeight || undefined} tabIndex={0} role="region" aria-label={label}>
    <table aria-label={label}>
      <thead><tr>{headings.map((title,column) => {
        const direction = sort?.column===column ? sort.direction : null;
        const Icon = direction===1 ? ArrowUp : direction===-1 ? ArrowDown : ArrowUpDown;
        return <th scope="col" key={column} className={alignment(column)}
          aria-sort={direction===1 ? 'ascending' : direction===-1 ? 'descending' : undefined}>
          {noSort.includes(column) ? title : <button type="button" onClick={() => setSort({
            column,direction:direction===null ? (alignLeft.includes(column)?1:-1) : direction === 1 ? -1 : 1,
          })}>{title}<Icon size={12}/></button>}
        </th>;
      })}</tr></thead>
      <tbody>{sorted.map(({key,values,display,details}) => <Fragment key={key}>
        <tr data-selected={expanded===key || undefined}>{values.map((value,i) => {
          const text = display?.[i] ?? (value==null ? <span className="ar-missing" title="Indisponible">—</span>
            : typeof value === 'number' ? number.format(value) : value);
          return <td key={i} className={alignment(i)}>{!i && details ?
            <button type="button" className="ar-expand" aria-expanded={key===expanded}
              onClick={() => setExpanded(key===expanded ? null : key)}>{text}<ChevronRight size={14}/></button> : text}
          </td>;
        })}</tr>
        {details && key===expanded && <tr><td className="ar-detail" colSpan={headings.length}>{details}</td></tr>}
      </Fragment>)}</tbody>
      {footer && <tfoot>{footer}</tfoot>}
    </table>
  </div>;
}
