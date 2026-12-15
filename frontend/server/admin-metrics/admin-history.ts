import { isDatabaseConfigured, query } from '@/lib/db';
import { ADMIN_EXCLUDED_USER_IDS } from '@/lib/admin/exclusions';
import type { MetricsRange } from '@/lib/admin/types';
import { adminCalendarMonthStart, adminMonthlyReportingWindow } from '@/lib/admin/reporting-window';
import { applicationJobSql } from '../app-job-origin';
import { adminUsdReceiptSql, RENDER_CHARGE_SQL } from '../wallet-receipt-classification';
import { boundedRead } from '../admin-overview-read';
import { manualAdminCreditExclusionClause } from './admin-topup-filter';
import { readAdminRegistrations, selectAdminRegistrations } from '../admin-registrations';
import { buildMonthlySignupSeries, readSignupConversion } from './admin-registration-series';

function read<T>(source:()=>Promise<T>) {
  return isDatabaseConfigured() ? boundedRead(source,6500) : Promise.resolve(null);
}

const month = "date_trunc('month', created_at, 'Europe/Madrid')";
type MonthFlow = { start:Date; topups:number; charges:number; refunds:number };
type MonthJobs = { start:Date; active:number; renders:number };

export async function readMonthlyHistory(to:string,excludeInternal:boolean) {
  const excluded=excludeInternal ? ADMIN_EXCLUDED_USER_IDS : [];
  const {from}=adminMonthlyReportingWindow(to);
  const scope=[from,to,excluded];
  const [accounts,flow,jobs] = await Promise.all([
    boundedRead(readAdminRegistrations,5000),
    read(()=>query<MonthFlow>(`
      SELECT ${month} AS start, COALESCE(sum(amount_cents) FILTER (WHERE type='topup'),0)::float8 AS topups,
        COALESCE(sum(amount_cents) FILTER (WHERE ${RENDER_CHARGE_SQL}),0)::float8 AS charges,
        COALESCE(sum(amount_cents) FILTER (WHERE type='refund'),0)::float8 AS refunds
      FROM app_receipts WHERE created_at >= $1::timestamptz AND created_at < $2::timestamptz
        AND (user_id IS NULL OR user_id <> ALL($3::text[])) AND ${adminUsdReceiptSql()}
        ${manualAdminCreditExclusionClause(excludeInternal)} GROUP BY 1`,scope)),
    read(()=>query<MonthJobs>(`
      SELECT ${month} AS start,count(DISTINCT user_id)::int AS active,count(*)::int AS renders
      FROM app_jobs WHERE ${applicationJobSql('app_jobs')} AND status='completed' AND user_id IS NOT NULL
        AND created_at >= $1::timestamptz AND created_at < $2::timestamptz AND user_id <> ALL($3::text[]) GROUP BY 1`,scope)),
  ]);
  const signups = accounts && new Map(buildMonthlySignupSeries(selectAdminRegistrations(accounts,{from,to},excluded),to)
    .map(row=>[row.date,row.value]));
  const wallet = new Map(flow?.map(row=>[new Date(row.start).toISOString(),row]));
  const activity = new Map(jobs?.map(row=>[new Date(row.start).toISOString(),row]));
  return Array.from({length:12},(_,i)=>{
    const start=adminCalendarMonthStart(new Date(to),-i).toISOString();
    const end=i===0 ? to : adminCalendarMonthStart(new Date(to),1-i).toISOString();
    const balance=wallet.get(start);
    const model=activity.get(start);
    return {
      start,end,signups:signups ? signups.get(start)??0 : null,active:jobs ? model?.active??0 : null,
      renders:jobs ? model?.renders??0 : null,topups:flow ? balance?.topups??0 : null,
      charges:flow ? balance?.charges??0 : null,refunds:flow ? balance?.refunds??0 : null,
    };
  });
}

type Activation = {
  payers:number; converted:number; mature:number; matureConverted:number; averageDays:number|null;
  avgRenders:number|null; medianRenders:number|null; returning:number;
};
type TopAccount = { id:string; charges:number; topups:number; renders:number; first:Date; last:Date|null };

/** A user who generated before their first top-up can still activate afterwards. */
export async function readActivationHistory(range:MetricsRange,excludeInternal:boolean) {
  const excluded = excludeInternal ? ADMIN_EXCLUDED_USER_IDS : [];
  const params = [range.to,excluded,range.from];
  const credit = manualAdminCreditExclusionClause(excludeInternal);
  const accounts = boundedRead(readAdminRegistrations,5000);
  const conversion = accounts.then(records=>records && read(()=>readSignupConversion(
    selectAdminRegistrations(records,range,excluded),range.to,excludeInternal)));
  const summary = read(async()=> (await query<Activation>(`
    WITH payments AS (
      SELECT user_id,min(created_at) AS paid FROM app_receipts
      WHERE type='topup' AND amount_cents>0 ${credit} AND created_at<$1::timestamptz
        AND user_id IS NOT NULL AND user_id <> ALL($2::text[]) GROUP BY user_id
    ), activity AS (
      SELECT j.user_id,min(j.created_at) FILTER(WHERE j.created_at>=p.paid) AS activated,
        count(*) FILTER(WHERE j.created_at>=$3::timestamptz AND j.created_at>=p.paid) AS renders,
        bool_or(j.created_at>=$1::timestamptz-interval '168 hours') AS recent,
        bool_or(j.created_at>=$1::timestamptz-interval '336 hours' AND j.created_at<$1::timestamptz-interval '168 hours') AS prior
      FROM app_jobs j LEFT JOIN payments p ON j.user_id=p.user_id
      WHERE ${applicationJobSql('j')} AND j.status='completed' AND j.user_id IS NOT NULL
        AND j.user_id <> ALL($2::text[]) AND j.created_at<$1::timestamptz GROUP BY j.user_id
    )
    SELECT count(*)::int AS payers,count(*) FILTER (WHERE activated<paid+interval '720 hours')::int AS converted,
      count(*) FILTER(WHERE paid+interval '720 hours'<=$1::timestamptz)::int AS mature,
      count(*) FILTER(WHERE paid+interval '720 hours'<=$1::timestamptz AND activated<paid+interval '720 hours')::int AS "matureConverted",
      avg(extract(epoch FROM activated-paid)/86400)::float8 AS "averageDays",
      avg(COALESCE(renders,0))::float8 AS "avgRenders",
      percentile_cont(0.5) WITHIN GROUP (ORDER BY COALESCE(renders,0)) AS "medianRenders",
      (SELECT count(*)::int FROM activity WHERE recent AND prior) AS returning
    FROM payments LEFT JOIN activity USING(user_id)`,params))[0]);
  const top = read(()=>query<TopAccount>(`
    WITH accounts AS (
      SELECT user_id AS id,sum(amount_cents) FILTER(WHERE type='topup')::float8 AS topups,
        COALESCE(sum(amount_cents) FILTER(WHERE ${RENDER_CHARGE_SQL}),0)::float8 AS charges,
        min(created_at) FILTER(WHERE type='topup') AS first
      FROM app_receipts WHERE created_at<$1::timestamptz AND user_id IS NOT NULL
        AND user_id <> ALL($2::text[]) AND ${adminUsdReceiptSql()} ${credit}
      GROUP BY user_id HAVING sum(amount_cents) FILTER(WHERE type='topup')>0
      ORDER BY charges DESC,topups DESC,id LIMIT 10
    )
    SELECT a.*,count(j.id)::int AS renders,max(j.created_at) AS last
    FROM accounts a LEFT JOIN app_jobs j ON j.user_id=a.id AND j.created_at<$1::timestamptz AND j.status='completed'
      AND ${applicationJobSql('j')}
    GROUP BY a.id,a.topups,a.charges,a.first ORDER BY charges DESC,topups DESC,a.id`,params.slice(0,2)));
  const [signup,usage,best,records]=await Promise.all([conversion,summary,top,accounts]);
  const names=new Map(records?.map(account=>[account.id,account.email]));
  return { signup,usage,top:best?.map(row=>({...row,label:names.get(row.id) || row.id})) ?? null };
}
