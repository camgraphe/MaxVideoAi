import { parseModerationSurface, PRIMARY_MODERATION_FILTERS, TOOL_MODERATION_FILTERS, type ModerationSurface } from './moderation-filters';
import { qualityReasons, qualitySummary, qualityTableCsv, type QualityGroup, type QualityReason, type QualitySession } from './quality-review';

export type QualityPeriod = 7 | 30 | 90;
export const retentionDays = 90;
export const day = 86_400_000;
const dayStart = (stamp:number) => Math.floor(stamp / day)*day;
export const archiveStart = (now:number) => dayStart(now)-(retentionDays-1)*day;
export const surfaceLabel = (id:ModerationSurface) =>
  id==='tool'?'Outil':[...PRIMARY_MODERATION_FILTERS,...TOOL_MODERATION_FILTERS].find(option=>option.id===id)?.label ?? 'Autre';

// Only anonymous totals can be retained. No key from the per-creation map is persisted.
export type QualityBatch = { savedAt:number; rows:QualityGroup[] };
export type QualityRecord = QualityBatch & { key:string };
type Filter = { model:string; surface:string };
function safeModel(value:string) {
  const clean=value.replace(/\s+/g,' ').trim();
  return clean.length>0 && clean.length<=112 && !/@|:\/\/|[?#=]|[\x00-\x1f]|[a-f0-9]{8}-[a-f0-9-]{27}/i.test(clean)
    ? clean : 'Inconnu';
}

export function qualityBatch(samples:QualitySession, savedAt:number):QualityBatch {
  return {savedAt,rows:qualitySummary(samples).map(row=>({...row,model:safeModel(row.model)}))};
}

export function serializeQuality(batch:QualityBatch) {
  return JSON.stringify({
    savedAt:batch.savedAt,
    rows:batch.rows.map(({surface,model,good,issue,reasons})=>({
      surface,model:safeModel(model),good,issue,reasons:Object.fromEntries(reasons),
    })),
  });
}

function validCount(value:unknown):value is number {
  return typeof value==='number' && Number.isSafeInteger(value) && value>=0 && value<=1_000_000;
}
function record(value:unknown):value is Record<string,unknown> {
  return typeof value==='object' && value!==null && !Array.isArray(value);
}

export function parseQuality(value:string):QualityBatch|null {
  if (!value || value.length>1_000_000) return null;
  let parsed:unknown;
  try { parsed=JSON.parse(value); } catch { return null; }
  if (!record(parsed) || typeof parsed.savedAt!=='number' || !Number.isSafeInteger(parsed.savedAt)
    || !Array.isArray(parsed.rows) || !parsed.rows.length || parsed.rows.length>2000) return null;
  const rows: QualityGroup[]=[];
  for(const raw of parsed.rows) {
    if (!record(raw)) return null;
    const {surface,model,good,issue,reasons}=raw;
    if (typeof surface!=='string' || parseModerationSurface(surface)!==surface
      || typeof model!=='string' || safeModel(model)!==model
      || !validCount(good) || !validCount(issue) || good+issue===0 || !record(reasons)) return null;
    const counts=new Map<QualityReason,number>();
    let total=0;
    for (const [reason,n] of Object.entries(reasons)) {
      if (!Object.hasOwn(qualityReasons,reason) || !validCount(n)) return null;
      counts.set(reason as QualityReason,n);
      total+=n;
    }
    if (total!==issue) return null;
    rows.push({surface:parseModerationSurface(surface),model,good,issue,reasons:counts});
  }
  return {savedAt:parsed.savedAt,rows};
}

export function reviewTrend(batches:QualityBatch[], days:QualityPeriod, now:number, filter:Filter) {
  const start=dayStart(now)-(days-1)*day;
  const priorStart=start-days*day;
  const current=new Map<string,QualityGroup>();
  const previous=new Map<string,{good:number;issue:number}>();
  const points=Array.from({length:days},(_,i)=>({start:new Date(start+i*day).toISOString(),total:0,part:0}));
  const details:{savedAt:number;group:QualityGroup}[]=[];
  for(const batch of batches) {
    if(batch.savedAt<Math.max(archiveStart(now),priorStart) || batch.savedAt>now) continue;
    for(const entry of batch.rows) {
      if((filter.model && filter.model!==entry.model) || (filter.surface && filter.surface!==entry.surface)) continue;
      const key=JSON.stringify([entry.surface,entry.model]);
      if(batch.savedAt<start) {
        if(days===retentionDays) continue;
        const prior=previous.get(key)??{good:0,issue:0};
        prior.good+=entry.good;
        prior.issue+=entry.issue;
        previous.set(key,prior);
        continue;
      }
      const point=points[Math.floor((batch.savedAt-start)/day)];
      point.total+=entry.good+entry.issue;
      point.part+=entry.issue;
      const group=current.get(key)??{model:entry.model,surface:entry.surface,good:0,issue:0,reasons:new Map<QualityReason,number>()};
      group.good+=entry.good;
      group.issue+=entry.issue;
      for(const [reason,n] of entry.reasons) group.reasons.set(reason,(group.reasons.get(reason)??0)+n);
      current.set(key,group);
      details.push({savedAt:batch.savedAt,group:entry});
    }
  }
  const rows=Array.from(current,([key,group])=>{
    const prior=previous.get(key);
    const rate=group.good/(group.good+group.issue);
    return {...group,rate,previous:prior?prior.good+prior.issue:0,
      delta:prior?(rate-prior.good/(prior.good+prior.issue))*100:null};
  }).sort((a,b)=>b.issue-a.issue || b.good-a.good || a.model.localeCompare(b.model,'fr'));
  return {points,rows,details,total:points.reduce((sum,p)=>sum+p.total,0),issues:points.reduce((sum,p)=>sum+p.part,0)};
}

export function reviewHistoryCsv(details:ReturnType<typeof reviewTrend>['details']) {
  return qualityTableCsv([...details].sort((a,b)=>a.savedAt-b.savedAt).map(({savedAt,group})=>({date:new Date(savedAt),group})));
}
