import { query } from '@/lib/db';
import type { MetricsRange } from '@/lib/admin/types';
import { adminCalendarDayStart } from '@/lib/admin/reporting-window';
import { applicationJobSql } from './app-job-origin';

export type ModelWindow = Pick<MetricsRange,'from'|'to'> & { excluded: string[] };
export type ModelOutcome = {
  id:string; label:string; total:number; completed:number; failed:number; canceled:number; latestFailure:string|null;
};
type OutcomeRow = ModelOutcome & { start:Date|string|null };

const scope = `${applicationJobSql('j')} AND j.user_id IS NOT NULL AND j.user_id <> ALL($3::text[])
  AND j.created_at >= $1::timestamptz AND j.created_at < $2::timestamptz`;

/** Count jobs once. One request may have many events and provider attempts. */
export async function loadModelOutcomes(range: MetricsRange, excluded:string[]) {
  const hour = range.days === 1;
  const stamp = hour ? "date_bin(interval '1 hour', j.created_at, $1::timestamptz)"
    : "date_trunc('day', j.created_at AT TIME ZONE 'Europe/Madrid') AT TIME ZONE 'Europe/Madrid'";
  const rows = await query<OutcomeRow>(`
    WITH jobs AS (
      SELECT COALESCE(NULLIF(j.engine_id,''),'unknown') AS model, NULLIF(j.engine_label,'') AS label,
        j.job_id, j.created_at, ${stamp} AS bucket, j.status AS state
      FROM app_jobs j WHERE ${scope}
    )
    SELECT model AS id, COALESCE(max(label),model) AS label, bucket AS start, count(*)::int AS total,
      count(*) FILTER (WHERE state='completed')::int AS completed,
      count(*) FILTER (WHERE state IN ('failed','error','errored'))::int AS failed,
      count(*) FILTER (WHERE state IN ('cancelled','canceled','aborted'))::int AS canceled,
      (array_agg(job_id ORDER BY created_at DESC,job_id DESC) FILTER (WHERE state IN ('failed','error','errored')))[1] AS "latestFailure"
    FROM jobs GROUP BY GROUPING SETS ((model),(bucket))
    ORDER BY total DESC,model ASC`, [range.from,range.to,excluded]);
  const buckets = new Map<number,OutcomeRow>();
  const models:ModelOutcome[] = [];
  for (const {start,...row} of rows) {
    if (start == null) models.push(row);
    else buckets.set(new Date(start).getTime(), {...row,start});
  }
  const timeline = [];
  const first = new Date(range.from);
  for (let point=first; point.getTime()<Date.parse(range.to);
    point=hour ? new Date(point.getTime()+3_600_000) : adminCalendarDayStart(point,1)) {
    const row = buckets.get(point.getTime());
    timeline.push({start: point.toISOString(), total:row?.total ?? 0, part:row?.failed ?? 0});
  }
  return {models,timeline};
}

export type ModelSpend = {
  id:string; label:string; available:number; attempts:number; untracked:number; amount:number|null;
};

/** A missing attempt or an unpriced attempt is not a zero-dollar generation. */
export async function loadProviderSpend({from,to,excluded}:ModelWindow) {
  return query<ModelSpend>(`
    SELECT COALESCE(NULLIF(j.engine_id,''),'unknown') AS id,
      COALESCE(max(NULLIF(j.engine_label,'')),COALESCE(NULLIF(j.engine_id,''),'unknown')) AS label,
      count(p.id)::int AS attempts, count(p.provider_cost_usd)::int AS available,
      count(*) FILTER (WHERE p.id IS NULL)::int AS untracked,
      sum(p.provider_cost_usd)::float8 AS amount
    FROM app_jobs j LEFT JOIN provider_attempts p ON p.job_id=j.id
    WHERE ${scope}
    GROUP BY COALESCE(NULLIF(j.engine_id,''),'unknown')
    ORDER BY amount DESC NULLS LAST, id`,[from,to,excluded]);
}

export function failureRate({completed,failed}:Pick<ModelOutcome,'completed'|'failed'>) {
  return completed+failed > 0 ? failed/(completed+failed) : null;
}
