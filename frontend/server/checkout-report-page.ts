import { query } from '@/lib/db';
import type { CheckoutReportRange, CheckoutReportStatus } from './checkout-report';

export type CheckoutReportRecentRow = {
  id: number | string; user_id: string; amount_cents: number | string; payment_currency: string | null;
  mode:'hosted'|'express_checkout'; outcome:string; status:CheckoutReportStatus; reason:string|null;
  captcha_required:boolean; captcha_passed:boolean; stripe_checkout_session_id:string|null;
  has_receipt:boolean; created_at:string; stamp:string;
};
const statuses=['passed','abandoned','blocked','challenged','open','failed'] as const;
export type CheckoutFilter = { status:CheckoutReportStatus|''; mode:'hosted'|'express_checkout'|''; q:string; cursor:string };
export function checkoutFilter(params?:Record<string,string|string[]|undefined>):CheckoutFilter {
  const value=(key:string)=>typeof params?.[key]==='string'?params[key].trim():'';
  const mode=value('mode');
  return {
    status:statuses.find(item=>item===value('status'))??'',
    mode:mode==='hosted'||mode==='express_checkout'?mode:'',
    q:value('q').slice(0,160),cursor:value('cursor').slice(0,1024),
  };
}
const windows:Record<CheckoutReportRange,string>={'24h':'24 hours','7d':'168 hours','30d':'720 hours'};
const stamp=/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{6}Z$/;
type Cursor={at:string;id:string;back:boolean;until:string};
function parseCursor(token:string):Cursor|null {
  try {
    const v=JSON.parse(Buffer.from(token,'base64url').toString());
    if (typeof v.at!=='string'||typeof v.id!=='string'||typeof v.until!=='string'||!stamp.test(v.at)||!Number.isFinite(Date.parse(v.at))||!Number.isFinite(Date.parse(v.until))||
        new Date(v.until).toISOString()!==v.until||Date.parse(v.until)>Date.now()||typeof v.back!=='boolean'||
        !/^[1-9]\d{0,18}$/.test(v.id)||BigInt(v.id)>BigInt('9223372036854775807')) return null;
    return v;
  } catch { return null; }
}

export function checkoutScope(range:CheckoutReportRange,filter:CheckoutFilter) {
  const cursor=parseCursor(filter.cursor);
  const until=cursor?.until??new Date().toISOString();
  const interval=windows[range];
  const statusSql=`CASE
      WHEN receipt.id IS NOT NULL THEN 'passed'
      WHEN attempt.outcome IN ('rate_limited', 'captcha_failed') THEN 'blocked'
      WHEN attempt.outcome = 'captcha_required' THEN 'challenged'
      WHEN attempt.outcome = 'session_failed' THEN 'failed'
      WHEN attempt.outcome = 'session_created' AND attempt.created_at <= $1::timestamptz - INTERVAL '30 minutes' THEN 'abandoned'
      WHEN attempt.outcome IN ('session_created', 'pending') THEN 'open'
      ELSE 'failed'
    END`;
  const scopedSql=`FROM checkout_attempts attempt
    LEFT JOIN LATERAL (
      SELECT 1 AS id FROM app_receipts r WHERE r.stripe_checkout_session_id = attempt.stripe_checkout_session_id
        AND r.type='topup' LIMIT 1
    ) receipt ON true
    WHERE attempt.created_at >= $1::timestamptz - INTERVAL '${interval}' AND attempt.created_at <= $1::timestamptz`;
  return {cursor,until,interval,statusSql,scopedSql,filter};
}

export async function readCheckoutPage({cursor,until,statusSql,scopedSql,filter}:ReturnType<typeof checkoutScope>) {
  const params=[until];
  const conditions:string[]=[];
  if (filter.mode) conditions.push(`attempt.mode=$${params.push(filter.mode)}`);
  if (filter.status) conditions.push(`(${statusSql})=$${params.push(filter.status)}`);
  if (/^#\d+$/.test(filter.q)) {
    conditions.push(`attempt.id::text=$${params.push(filter.q.slice(1))}`);
  } else if (filter.q) {
    const key='$'+params.push(filter.q);
    conditions.push(`(attempt.id::text=${key} OR strpos(lower(attempt.user_id),lower(${key}))>0
      OR strpos(lower(attempt.stripe_checkout_session_id),lower(${key}))>0 OR strpos(lower(attempt.reason),lower(${key}))>0)`);
  }
  if (cursor) conditions.push(`(attempt.created_at,attempt.id) ${cursor.back?'>':'<'}
    ($${params.push(cursor.at)}::timestamptz,$${params.push(cursor.id)}::bigint)`);
  const order=cursor?.back?'ASC':'DESC';
  const rows=await query<CheckoutReportRecentRow>(`
    SELECT attempt.id,attempt.user_id,attempt.amount_cents,attempt.metadata->>'currency' AS payment_currency,
      attempt.mode,attempt.outcome,${statusSql} AS status,attempt.reason,attempt.captcha_required,attempt.captcha_passed,
      attempt.stripe_checkout_session_id,(receipt.id IS NOT NULL) AS has_receipt,attempt.created_at,
      to_char(attempt.created_at AT TIME ZONE 'UTC','YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS stamp
    ${scopedSql} ${conditions.map(condition=>' AND '+condition).join('')}
    ORDER BY attempt.created_at ${order},attempt.id ${order} LIMIT 101`,params);
  const page=rows.slice(0,100);
  if (cursor?.back) page.reverse();
  function encode(row:CheckoutReportRecentRow|undefined,back:boolean) {
    return row?Buffer.from(JSON.stringify({id:String(row.id),at:row.stamp,back,until})).toString('base64url'):null;
  }
  return {
    page,until,
    previous:(cursor?.back?rows.length>100:!!cursor)?encode(page[0],true):null,
    next:(cursor?.back||rows.length>100)?encode(page.at(-1),false):null,
  };
}
