'use client';

import { ArrowDown, ArrowUp, ArrowUpDown, ChevronRight, RotateCcw } from 'lucide-react';
import { useMemo, useState } from 'react';
import { AdminDrawer } from '@/components/admin/AdminDrawer.client';
import {
  formatUsdCents, summarizeProviderDraftFinalPairs,
  type ProviderComparisonFilters, type ProviderCostComparisonRowView as Row,
} from '../_lib/pricing-cockpit-view-model';
import { brandLabel, providerLabel, comparisonLines, issues, sortLines, type Issue, type Order } from '../_lib/price-comparison';
import { decisionBasisLabel, decisionPercent, decisionUsd } from '../_lib/pricing-decision';
import { PricingDecisionPanel } from './PricingDecisionPanel.client';

type Props = {
  rows: Row[];
  disabled: boolean;
  onInspect: (row: Row) => void;
  onSaved?: () => void | Promise<void>;
  fixedMediaType?: 'video' | 'image';
};
const amount = (value:number|null)=>value===null?'—':decisionUsd(value);

export function ProviderPriceComparisonTable({rows,disabled,onInspect,onSaved,fixedMediaType}:Props) {
  const initial:ProviderComparisonFilters = {brandId:'all',executionProvider:'all',mediaType:fixedMediaType??'all',query:''};
  const [filters,setFilters] = useState(initial);
  const [issue,setIssue] = useState<Issue>('all');
  const [order,setOrder] = useState<Order|null>(null);
  const [selected,setSelected] = useState<string|null>(null);
  const [busy,setBusy] = useState(false);
  const options = useMemo(()=>({
    brands:[...new Set(rows.map(row=>row.familyId??row.brandId))].sort(),
    providers:[...new Set(rows.map(row=>row.executionProvider))].sort(),
  }),[rows]);
  const filtered = useMemo(()=>comparisonLines(rows,filters),[rows,filters]);
  const visible = useMemo(()=>sortLines(filtered,issue,order),[filtered,issue,order]);
  const pairs = useMemo(()=>summarizeProviderDraftFinalPairs(visible.map(line=>line.row)),[visible]);
  const index = visible.findIndex(line=>line.row.scenarioId===selected);
  const active = visible[index];
  const single=filters.mediaType==='all' && rows.every(row=>row.mediaType===rows[0]?.mediaType)?rows[0]?.mediaType:filters.mediaType;
  const unit = single==='video'?'/s':single==='image'?'/image':'/unité';
  const reset = ()=>{ setFilters(initial);setIssue('all');setOrder(null); };
  const update = (patch:Partial<ProviderComparisonFilters>)=>setFilters(current=>({...current,...patch}));
  return <section className="pc-catalogue" aria-label="Comparaison des prix">
    <div className="ad-filter">
      <input type="search" aria-label="Rechercher un modèle ou scénario" disabled={disabled}
        className="ad-input" placeholder="Modèle, mode, résolution…" value={filters.query}
        onChange={event=>update({query:event.target.value})}/>
      {!fixedMediaType && <select className="ad-input" aria-label="Média" value={filters.mediaType} disabled={disabled}
        onChange={event=>update({mediaType:event.target.value as ProviderComparisonFilters['mediaType']})}>
        <option value="all">Tous les médias</option><option value="video">Vidéo</option><option value="image">Image</option>
      </select>}
      <select className="ad-input" aria-label="Famille de modèles" disabled={disabled} value={filters.brandId}
        onChange={event=>update({brandId:event.target.value})}>
        <option value="all">Toutes les familles</option>
        {options.brands.map(id=><option key={id} value={id}>{brandLabel(id)}</option>)}
      </select>
      <select className="ad-input" aria-label="Fournisseur d’exécution" disabled={disabled} value={filters.executionProvider}
        onChange={event=>update({executionProvider:event.target.value})}>
        <option value="all">Tous les fournisseurs</option>
        {options.providers.map(id=><option key={id} value={id}>{providerLabel(id)}</option>)}
      </select>
      <select className="ad-input" aria-label="Vérifications" value={issue} disabled={disabled}
        onChange={event=>setIssue(event.target.value as Issue)}>
        {issues.map(([key,label])=><option key={key} value={key}>{label} ({filtered.filter(line=>line.flags[key]).length})</option>)}
      </select>
      <button className="ad-icon" type="button" disabled={disabled} aria-label="Réinitialiser les filtres et le tri"
        title="Réinitialiser les filtres et le tri" onClick={reset}><RotateCcw size={14}/></button>
    </div>
    <div className="pc-explain"><span role="status">{visible.length} sur {rows.length} scénarios</span>
      <span>USD · Marge sur vente avant frais · ≈ estimation · — indisponible{filtered.some(line=>line.flags.unavailable)?' · * route indisponible':''}</span></div>
    <div className="ad-grid pc-price-grid" tabIndex={0} role="region" aria-label="Prix par scénario">
      <table aria-label="Prix client et coût fournisseur">
        <thead><tr>{([
          ['name','Modèle'],['scenario','Scénario'],['supplier','Coût '+unit],['customer','Client '+unit],
          ['margin','Marge'],['gross','Écart '+unit],['total','Total client'],
        ] as const).map(([key,title],column)=>{
          const current=order?.key===key?order.direction:null;
          const Icon=current===1?ArrowUp:current===-1?ArrowDown:ArrowUpDown;
          return <th key={key} scope="col" className={column>1?'ad-num':undefined}
            aria-sort={current===1?'ascending':current===-1?'descending':'none'}>
            <button type="button" disabled={disabled} onClick={()=>setOrder({key,
              direction:current==null?(column>1?-1:1):current===1?-1:1})}>{title}<Icon size={12}/></button>
          </th>;
        })}<th scope="col">Source</th><th aria-label="Détail" scope="col"/></tr></thead>
        <tbody>
          {visible.map(({row,metrics,labels,flags,estimated})=>{
            const route = row.generationDisabledReason==='local_sandbox'?'Génération désactivée en local':'Route indisponible';
            return <tr data-selectable={!disabled||undefined} key={row.scenarioId} data-selected={selected===row.scenarioId||undefined}
              onClick={()=>{if(!disabled) setSelected(row.scenarioId);}}>
              <td><button className="ad-clip pc-open" disabled={disabled} type="button" title={labels.name}
                aria-label={labels.name+' · '+labels.scenario} onClick={event=>{
                  event.stopPropagation();setSelected(row.scenarioId);
                }}>{labels.name}</button></td>
              <td><span className="ad-clip pc-scenario" title={labels.scenario}>{labels.scenario}</span></td>
              <td className="ad-num">{amount(labels.supplier)}</td>
              <td className="ad-num font-semibold">{amount(labels.customer)}</td>
              <td className="ad-num" data-loss={flags.loss||undefined} title={flags.other?'Coût d’un autre fournisseur':undefined}>
                {labels.margin==null?'—':(estimated?'≈ ':'')+decisionPercent(labels.margin)}
              </td>
              <td className="ad-num" data-loss={flags.loss||undefined}>{amount(labels.gross)}</td>
              <td className="ad-num">{amount(labels.total)}</td>
              <td><span title={flags.unavailable?route:providerLabel(row.executionProvider)} className="ad-dot"
                data-tone={flags.incomplete||flags.other||flags.unavailable?'warn':estimated?undefined:'good'}>
                {decisionBasisLabel(metrics.costBasis)}
                {flags.unavailable?' *':''}
              </span></td>
              <td><ChevronRight size={14} aria-hidden/></td>
            </tr>;
          })}
        </tbody>
      </table>
      {!visible.length && <div className="ad-grid-empty">Aucun scénario pour cette recherche.
        <button type="button" onClick={reset} disabled={disabled} className="ad-button">Retirer les filtres</button>
      </div>}
    </div>
    {pairs.length>0 && <details className="ar-info">
      <summary>Brouillon et rendu final · total des deux étapes facturées séparément</summary>
      {pairs.map(pair=><p key={pair.workflowPairId}>{pair.workflowPairId} · client {pair.customerTotalCents==null?'—':formatUsdCents(pair.customerTotalCents)}
        {' · '}catalogue fournisseur {amount(pair.supplierListUsd)}</p>)}
    </details>}
    {active && <AdminDrawer wide busy={busy} title={active.labels.name} subtitle={providerLabel(active.row.executionProvider)+' · '+(index+1)+' / '+visible.length}
      previous={index>0?()=>setSelected(visible[index-1].row.scenarioId):undefined}
      next={index<visible.length-1?()=>setSelected(visible[index+1].row.scenarioId):undefined}
      label="Scénario" onClose={()=>setSelected(null)}>
      <PricingDecisionPanel key={active.row.scenarioId} row={active.row} disabled={disabled} onInspect={onInspect}
        enabled onBusy={setBusy} onSaved={onSaved}/>
    </AdminDrawer>}
  </section>;
}
