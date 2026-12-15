import { getBaseEngines, getBaseEnginesByCategory } from '@/lib/engines';
import { ADMIN_EXCLUDED_USER_IDS } from '@/lib/admin/exclusions';
import type { EngineUsage, MetricsRange } from '@/lib/admin/types';
import type { SummaryItem } from '@/components/admin/reports/ReportSummary';
import { fetchEngineUsageMetrics } from '@/server/admin-metrics/admin-metrics-engine-usage';
import { fetchEngineOverridesReadOnly, fetchEngineSettingsReadOnly } from '@/server/engine-configuration-read';
import { projectSeededEngineSettings } from '@/server/engine-settings-defaults';
import { projectConfiguredEngine, applyConfiguredEngineRuntimeOptions } from '@/server/engine-configuration-projection';
import { boundedRead } from '@/server/admin-overview-read';
import { failureRate, loadModelOutcomes, loadProviderSpend, type ModelOutcome } from '@/server/admin-model-activity';
import { fetchEnginePerformanceMetrics, type EnginePerformanceMetric } from '@/server/generate-metrics';

export type AdminEnginesViewModel = Awaited<ReturnType<typeof loadAdminEnginesViewModel>>;
export type AdminEngineConfigEntry = Awaited<ReturnType<typeof loadEngineConfigEntries>>[number];
export type EngineConfigSnapshot = ReturnType<typeof buildConfigSnapshot>;

async function loadEngineConfigEntries() {
  const [settings, overrides] = await Promise.all([fetchEngineSettingsReadOnly(),fetchEngineOverridesReadOnly()]);
  const effective = projectSeededEngineSettings(getBaseEngines(), settings);
  return getBaseEnginesByCategory('all').map(base => {
    const { engine, disabled } = projectConfiguredEngine(base,effective,overrides);
    return { base, engine:applyConfiguredEngineRuntimeOptions(engine), disabled, override:overrides.get(base.id) };
  });
}

export function buildInitialForm({engine,disabled}:AdminEngineConfigEntry) {
  return {
    active:!disabled, availability:engine.availability, status:engine.status ?? 'live', latencyTier:engine.latencyTier,
    maxDurationSec:engine.maxDurationSec ?? null, resolutions:engine.resolutions ?? [],
    currency:engine.pricingDetails?.currency ?? 'USD',
    perSecondCents:engine.pricingDetails?.perSecondCents?.default ?? null,
    flatCents:engine.pricingDetails?.flatCents?.default ?? null,
  };
}

export function buildBaseline(entry:AdminEngineConfigEntry) {
  return buildInitialForm({...entry,engine:entry.base,disabled:false});
}

export function buildConfigSnapshot(entry:AdminEngineConfigEntry) {
  return { engineId:entry.engine.id, engineLabel:entry.engine.label, ...buildInitialForm(entry),
    baseline:buildBaseline(entry), adjusted:!!entry.override };
}

export function summarizeConfig(rows:EngineConfigSnapshot[]) {
  return { total:rows.length, active:rows.filter(row=>row.active).length, attention:rows.filter(needsConfigAttention).length };
}

export function needsConfigAttention(config:EngineConfigSnapshot) {
  return !config.active || config.availability !== 'available' || !['live','busy'].includes(config.status);
}

export const formatNumber = new Intl.NumberFormat('fr-FR',{maximumFractionDigits:2}).format;
const currency = new Intl.NumberFormat('fr-FR',{minimumFractionDigits:2,maximumFractionDigits:4});
export function formatCurrency(amount:number|null, code='USD') {
  return amount==null ? '—' : currency.format(amount)+' '+code;
}
export function formatDuration(ms:number|null) {
  if (ms==null) return '—';
  if (ms<1000) return Math.round(ms)+' ms';
  const seconds = Math.round(ms/100)/10;
  return seconds<60 ? formatNumber(seconds)+' s' : Math.floor(seconds/60)+' min '+Math.floor(seconds%60)+' s';
}
export const percent = new Intl.NumberFormat('fr-FR',{style:'percent',maximumFractionDigits:2}).format;

export function buildOverviewCards(outcomes:ModelOutcome[]|null,usage:EngineUsage[]|null):SummaryItem[] {
  const completed = outcomes?.reduce((sum,r)=>sum+r.completed,0);
  const failed = outcomes?.reduce((sum,r)=>sum+r.failed,0);
  const canceled = outcomes?.reduce((sum,r)=>sum+r.canceled,0);
  const total = outcomes?.reduce((sum,r)=>sum+r.total,0);
  const rate = completed==null || failed==null ? null : failureRate({completed,failed});
  const amount = usage?.reduce((sum,r)=>sum+r.rendersAmount30dUsd,0);
  return [
    {label:'Demandes',value:total==null ? null : formatNumber(total),note:outcomes ? outcomes.length+' modèles utilisés' : null,tone:'blue'},
    {label:'Terminées',value:completed==null ? null : formatNumber(completed),note:canceled==null ? null : formatNumber(canceled)+' annulations',tone:'green'},
    {label:'Échecs',value:failed==null ? null : formatNumber(failed),note:rate==null?'Taux indisponible':percent(rate)+' des issues connues',tone:failed?'red':'amber'},
    {label:'Débits de génération',value:amount==null ? null : formatCurrency(amount),note:'Sur les demandes terminées',tone:'purple'},
  ];
}

export function buildOperationalRows(records:EnginePerformanceMetric[]) {
  return {
    durations: records.filter(r=>r.observedSampleCount).sort((a,b)=>(b.p95DurationMs??0)-(a.p95DurationMs??0)),
    events: records.filter(r=>!r.observedSampleCount).sort((a,b)=>b.rejectedCount-a.rejectedCount || b.failedCount-a.failedCount),
  };
}

export function buildCommercialRows(outcomes:ModelOutcome[]|null, usage:EngineUsage[]|null) {
  const costs = new Map(usage?.map(row=>[row.engineId,row]));
  return (outcomes ?? usage?.map(({engineId,engineLabel,rendersCount30d})=>({
    id:engineId,label:engineLabel,completed:rendersCount30d,total:null,failed:null,canceled:null,latestFailure:null,
  })) ?? []).map(row=>({
    ...row, rate:row.failed==null ? null : failureRate({completed:row.completed,failed:row.failed}),
    usage:costs.get(row.id) ?? null,
  })).sort((a,b)=>b.completed-a.completed || (b.failed??0)-(a.failed??0));
}

export async function loadAdminEnginesViewModel(range:MetricsRange,excludeInternal:boolean) {
  const excluded = excludeInternal ? ADMIN_EXCLUDED_USER_IDS : [];
  const window = {...range,excluded};
  const read = <T>(fn:()=>Promise<T>)=>process.env.DATABASE_URL ? boundedRead(fn,6500) : Promise.resolve(null);
  const [performance,usage,activity,spend,entries] = await Promise.all([
    read(()=>fetchEnginePerformanceMetrics(range.days,window)),
    read(()=>fetchEngineUsageMetrics(window)),
    read(()=>loadModelOutcomes(range,excluded)),
    read(()=>loadProviderSpend(window)),
    read(loadEngineConfigEntries),
  ]);
  const config = entries?.map(buildConfigSnapshot).sort((a,b)=>
    Number(needsConfigAttention(b))-Number(needsConfigAttention(a)) || a.engineLabel.localeCompare(b.engineLabel,'fr')) ?? null;
  const models = activity?.models ?? null;
  const overviewCards = buildOverviewCards(models,usage);
  return {
    range,excludeInternal,overviewCards,config,spend,
    commercialRows:buildCommercialRows(models,usage), operations:performance ? buildOperationalRows(performance) : null,
    timeline:activity?.timeline ?? null, hasUsage:!!usage, hasActivity:!!activity,
  };
}
