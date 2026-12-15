import { isDatabaseConfigured, query, type QueryExecutor } from '@/lib/db';
import { ADMIN_EXCLUDED_USER_IDS } from '@/lib/admin/exclusions';

export type MobilePlatform = 'ios'|'android'|'unknown';
export type MobileStatus = 'ready'|'failed'|'cancelled'|'pending'|'missing';
export type MobileSelection = { from:Date; to:Date; platform:MobilePlatform|'all'; excludeAdmin:boolean };
export type MobileCounts = {
  accounts:number; submitted:number; ready:number; failed:number; cancelled:number; pending:number; missing:number;
};
export type MobileSummary = MobileCounts & { name:string };
export type MobileSample = {
  jobId:string; confirmedAt:string; model:string; platform:MobilePlatform; media:string; origin:string; outcome:MobileStatus;
};
export type MobileReport = {
  totals:MobileCounts; platforms:MobileSummary[]; media:MobileSummary[]; models:MobileSummary[];
  origins:MobileSummary[]; trend:MobileSummary[]; recent:MobileSample[];
};

export type MobileData = { report:MobileReport; unavailable?:never } | { report:null; unavailable:'storage'|'schema'|'query' };

const ready = `SELECT (SELECT COUNT(*)=5 FROM pg_attribute
  WHERE attrelid=to_regclass('public.mcp_generation_quotes') AND NOT attisdropped
    AND attname IN ('claimed_at','confirmation_platform','user_id','job_id','auth_origin'))
  AND (SELECT COUNT(*)=5 FROM pg_attribute WHERE attrelid=to_regclass('public.app_jobs') AND NOT attisdropped
    AND attname IN ('user_id','job_id','status','surface','engine_label')) AS ready`;

// A mobile Create claim establishes the channel even when the OS is unknown.
// Studio runs on the web too, so require a native confirmation on that channel.
// Never expose a job link for a missing/mismatched owner. The aggregate keeps this gap visible.
export const MOBILE_REPORT_SQL = `/* admin:mobile-confirmations */
WITH native AS (
  SELECT q.user_id, q.job_id, MIN(q.claimed_at) AS instant,
    CASE WHEN COUNT(DISTINCT q.confirmation_platform)=1 AND COUNT(q.confirmation_platform)=COUNT(*)
      THEN MIN(q.confirmation_platform) ELSE 'unknown' END AS platform,
    CASE WHEN COUNT(DISTINCT q.auth_origin)>1 THEN 'unknown'
      WHEN MIN(q.auth_origin)='mobile-session' THEN 'create' ELSE 'studio' END AS origin
  FROM mcp_generation_quotes q
  WHERE q.claimed_at >= $1::timestamptz AND q.claimed_at < $2::timestamptz
    AND q.job_id IS NOT NULL AND q.user_id IS NOT NULL AND q.user_id::text <> ALL($3::text[])
    AND (q.auth_origin='mobile-session'
      OR (q.auth_origin='studio-session' AND q.confirmation_platform IN ('ios','android')))
  GROUP BY q.user_id, q.job_id
), items AS MATERIALIZED (
  SELECT n.user_id, j.job_id, n.instant, n.platform, n.origin,
    COALESCE(j.surface,'unknown') AS media, COALESCE(NULLIF(j.engine_label,''),'—') AS model,
    FLOOR(EXTRACT(EPOCH FROM n.instant - $1::timestamptz)/$5::integer)::integer AS bucket,
    CASE WHEN j.job_id IS NULL THEN 'missing'
      WHEN j.status='completed' THEN 'ready'
      WHEN j.status IN ('failed','error') THEN 'failed'
      WHEN j.status IN ('cancelled','canceled') THEN 'cancelled'
      ELSE 'pending' END AS outcome
  FROM native n LEFT JOIN app_jobs j ON j.job_id=n.job_id AND j.user_id=n.user_id
  WHERE $4::text='all' OR n.platform=$4::text
), groups AS (
  SELECT platform, media, origin, model, bucket,
    COUNT(DISTINCT user_id)::int AS accounts, COUNT(*)::int AS submitted,
    COUNT(*) FILTER (WHERE outcome='ready')::int AS ready,
    COUNT(*) FILTER (WHERE outcome='failed')::int AS failed,
    COUNT(*) FILTER (WHERE outcome='cancelled')::int AS cancelled,
    COUNT(*) FILTER (WHERE outcome='pending')::int AS pending,
    COUNT(*) FILTER (WHERE outcome='missing')::int AS missing
  FROM items GROUP BY GROUPING SETS ((),(platform),(media),(origin),(model),(bucket))
), latest AS (
  SELECT job_id AS "jobId", instant AS "confirmedAt", model, platform, media, origin, outcome
  FROM items WHERE job_id IS NOT NULL ORDER BY instant DESC, job_id DESC LIMIT 100
)
SELECT COALESCE((SELECT jsonb_agg(g ORDER BY submitted DESC) FROM groups g),'[]'::jsonb) AS aggregates,
  COALESCE((SELECT jsonb_agg(l ORDER BY "confirmedAt" DESC, "jobId" DESC) FROM latest l),'[]'::jsonb) AS recent`;

type Breakdown = 'platform'|'media'|'origin'|'model';
type Row = MobileCounts & Record<Breakdown,string|null> & {bucket:number|null};
function counts(row:MobileCounts):MobileCounts {
  const {accounts,submitted,ready,failed,cancelled,pending,missing} = row;
  if (ready+failed+cancelled+pending+missing!==submitted || accounts>submitted) throw Error('Invalid mobile totals');
  return {accounts,submitted,ready,failed,cancelled,pending,missing};
}

export async function loadAdminMobileReport(
  selection:MobileSelection, db:QueryExecutor = {query}, configured = isDatabaseConfigured(),
):Promise<MobileData> {
  const {from,to,platform,excludeAdmin} = selection;
  const span = to.getTime()-from.getTime();
  if (!Number.isFinite(span) || span<=0 || span>90*86_400_000) throw Error('Invalid mobile reporting window');
  if (!configured) return {report:null,unavailable:'storage'};
  try {
    if (!(await db.query<{ready:boolean}>(ready))[0]?.ready) return {report:null,unavailable:'schema'};
    const seconds = span<=86_400_000 ? 3600 : 86_400;
    const [result] = await db.query<{aggregates:Row[];recent:MobileSample[]}>(MOBILE_REPORT_SQL,[
      from,to,excludeAdmin ? ADMIN_EXCLUDED_USER_IDS : [],platform,seconds,
    ]);
    const { aggregates, recent } = result;
    const totals = aggregates.find(r=>[r.platform,r.media,r.model,r.origin,r.bucket].every(v=>v==null));
    if (!totals) throw Error('Missing mobile aggregate');
    const group = (key:Breakdown) => aggregates.flatMap(row=> {
      const name = row[key];
      return name==null ? [] : [{name,...counts(row)}];
    });
    const buckets = new Map(aggregates.filter(row=>row.bucket!=null).map(row=>[row.bucket,counts(row)]));
    const trend = Array.from({length:Math.ceil(span/(seconds*1000))},(_,i)=>({
      name:new Date(from.getTime()+i*seconds*1000).toISOString(),
      ...(buckets.get(i) ?? {accounts:0,submitted:0,ready:0,failed:0,cancelled:0,pending:0,missing:0}),
    }));
    return {report:{totals:counts(totals),platforms:group('platform'),media:group('media'),
      origins:group('origin'),models:group('model'),trend,recent}};
  } catch {
    return {report:null,unavailable:'query'};
  }
}
