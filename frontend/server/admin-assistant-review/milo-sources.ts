import {ADMIN_EXCLUDED_USER_IDS} from '@/lib/admin/exclusions';
import {ADMIN_TIME_ZONE} from '@/lib/admin/reporting-window';
import {query, type QueryExecutor} from '@/lib/db';
import {sourceKinds, type SourceKind} from '@/server/studio/public-sources/types';
import {sourceConfigured,sourcesEnabled} from '@/server/studio/public-sources/policy';

export type SourceSetting = {kind:SourceKind; enabled:boolean; revision:number};
export type SourceCost = {priced:number; unpriced:number; minUsd:number; maxUsd:number};
export type SourceUsage = SourceCost & {
  reads:number; ok:number; failed:number; unknown:number; pending:number;
  searches:number; input:number; output:number; video:number; audio:number;
};
export type SourceStats = SourceUsage & {kind:SourceKind; admin:boolean};
export type SourceDay = SourceUsage & {day:string};
export type MiloSources = {
  settings:(SourceSetting & {configured:boolean})[];
  canManage:boolean;
  rows:SourceStats[];
  days:SourceDay[];
  clients:SourceUsage;
  admin:SourceUsage;
};

export function sumUsage(rows:SourceUsage[]): SourceUsage {
  const sums:SourceUsage={reads:0,ok:0,failed:0,unknown:0,pending:0,searches:0,input:0,output:0,video:0,audio:0,
    priced:0,unpriced:0,minUsd:0,maxUsd:0};
  for (const row of rows) {
    for (const key of Object.keys(sums) as (keyof SourceUsage)[]) sums[key]+=row[key];
  }
  return sums;
}

// Keep use of disabled features and deleted projects visible in the period in
// which their provider call began. No customer ID, URLs or content leave SQL.
const aggregate = `WITH usage AS (
  SELECT kind, user_id = ANY($3::text[]) AS admin,
    (created_at AT TIME ZONE '${ADMIN_TIME_ZONE}')::date AS day,
    CASE WHEN state='reading' AND created_at<clock_timestamp()-interval '2 minutes'
      THEN 'unknown' ELSE state END AS status,
    search_calls, input_tokens, output_tokens, video_tokens, audio_tokens, min_nano_usd, max_nano_usd
  FROM studio_source_reads WHERE created_at >= $1 AND created_at < $2
)
SELECT kind, admin, day::text, COUNT(*)::int reads,
  (COUNT(*) FILTER (WHERE status='ok'))::int ok,
  (COUNT(*) FILTER (WHERE status='failed'))::int failed,
  (COUNT(*) FILTER (WHERE status='unknown'))::int unknown,
  (COUNT(*) FILTER (WHERE status='reading'))::int pending,
  (COUNT(*) FILTER (WHERE max_nano_usd IS NOT NULL))::int priced,
  (COUNT(*) FILTER (WHERE max_nano_usd IS NULL AND status<>'reading'))::int unpriced,
  COALESCE(SUM(search_calls),0)::float8 searches,
  COALESCE(SUM(input_tokens),0)::float8 input, COALESCE(SUM(output_tokens),0)::float8 output,
  COALESCE(SUM(video_tokens),0)::float8 video, COALESCE(SUM(audio_tokens),0)::float8 audio,
  COALESCE(SUM(min_nano_usd),0)::float8/1e9::float8 AS "minUsd",
  COALESCE(SUM(max_nano_usd),0)::float8/1e9::float8 AS "maxUsd"
FROM usage GROUP BY admin,day,kind ORDER BY day DESC`;

export async function loadMiloSources(from:string,to:string,db:QueryExecutor={query}):Promise<MiloSources|null> {
  try {
    const [records,settings]=await Promise.all([
      db.query<SourceStats & {day:string}>(aggregate,[from,to,ADMIN_EXCLUDED_USER_IDS]),
      db.query<SourceSetting>('SELECT kind,enabled,revision FROM studio_source_settings'),
    ]);
    if(!sourceKinds.every(kind=>settings.some(row=>row.kind===kind))) return null;
    const rows=[false,true].flatMap(admin=>sourceKinds.map(kind=>({
      kind,admin,...sumUsage(records.filter(r=>r.admin===admin && r.kind===kind)),
    })));
    const clients=records.filter(row=>!row.admin);
    const days=Array.from(new Set(clients.map(row=>row.day)),day=>({
      day,...sumUsage(clients.filter(row=>row.day===day)),
    }));
    return {
      rows, days, clients:sumUsage(clients), admin:sumUsage(records.filter(row=>row.admin)),
      canManage:sourcesEnabled(),
      settings:sourceKinds.map(kind=>({...settings.find(s=>s.kind===kind)!,configured:sourceConfigured(kind)})),
    };
  } catch {
    // Deployments without the optional source ledger must keep chat reporting.
    return null;
  }
}
