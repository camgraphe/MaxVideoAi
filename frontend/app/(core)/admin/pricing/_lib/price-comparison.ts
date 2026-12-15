import {
  filterProviderComparisonRows, formatProviderComparisonScenario,
  type ProviderComparisonFilters, type ProviderCostComparisonRowView as Row,
} from './pricing-cockpit-view-model';
import { pricingDecisionMetrics } from './pricing-decision';

const brands: Record<string,string> = { bytedance:'ByteDance' };
const providers: Record<string,string> = { byteplus_modelark:'BytePlus ModelArk', fal:'Fal' };
const models: Record<string,string> = {
  'seedance-2-0-mini':'Seedance 2.0 Mini', 'seedance-2-0-fast':'Seedance 2.0 Fast',
  'seedance-2-0':'Seedance 2.0', 'seedance-2-5':'Seedance 2.5',
  seedream:'Seedream 5.0 Lite', 'seedream-5-0-pro':'Seedream 5.0 Pro',
};
function label(id:string, labels: Record<string,string>) {
  return Object.hasOwn(labels,id) ? labels[id] : id.split(/[-_]/).map(part=>part.charAt(0).toUpperCase()+part.slice(1)).join(' ');
}
export const brandLabel = (id:string)=>label(id,brands);
export const providerLabel = (id:string)=>label(id,providers);
export const modelLabel = (id:string)=>label(id,models);
export const issues = [
  ['all','Tous les scénarios'], ['loss','Marge négative'], ['incomplete','Données manquantes'],
  ['other','Autre fournisseur'], ['unavailable','Route indisponible'],
] as const;
export type Issue = (typeof issues)[number][0];
export type Order = {key:'name'|'scenario'|'supplier'|'customer'|'margin'|'total'|'gross'; direction:1|-1};
export function comparisonLine(row:Row) {
  const metrics = pricingDecisionMetrics(row);
  const flags = {
    all:true,
    loss:metrics.grossTotalUsd!==null && metrics.grossTotalUsd<0 && metrics.costBasis!=='other_provider',
    incomplete:metrics.supplierUnitUsd==null || metrics.customerUnitUsd==null,
    other:metrics.costBasis==='other_provider',
    unavailable:row.routeConfigured===false,
  };
  const labels = {
    name:models[row.engineId] || row.engineLabel || modelLabel(row.engineId),scenario:formatProviderComparisonScenario(row),
    supplier:metrics.supplierUnitUsd,customer:metrics.customerUnitUsd,margin:flags.other?null:metrics.marginPercent,
    gross:flags.other?null:metrics.grossUnitUsd,total:metrics.customerTotalUsd,
  };
  return {row,flags,metrics,labels,estimated:metrics.costBasis!=='contract'||row.tokenEvidence==='scenario_estimate'||row.mediaType==='image'};
}
export type ComparisonLine = ReturnType<typeof comparisonLine>;

export function comparisonLines(rows:Row[], filters:ProviderComparisonFilters) {
  const visible = filterProviderComparisonRows(rows,filters);
  return visible.map(comparisonLine);
}
const collator=new Intl.Collator('fr',{numeric:true,sensitivity:'base'});
export function sortLines(lines:ComparisonLine[], issue:Issue, order:Order|null) {
  const selected = lines.filter(line=>line.flags[issue]);
  if (!order) return selected;
  return selected.sort((a,b)=>{
    const x=a.labels[order.key],y=b.labels[order.key];
    if (x==null||y==null) return Number(x==null)-Number(y==null);
    return order.direction*(typeof x==='number' && typeof y==='number' ? x-y : collator.compare(String(x),String(y)));
  });
}
