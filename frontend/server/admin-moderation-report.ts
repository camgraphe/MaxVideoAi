import { query, type QueryExecutor } from '@/lib/db';
import type { ModerationSurface, ModerationModelRow } from '@/lib/admin/moderation-filters';
import { buildModerationSurfaceFilterClause } from './admin-moderation-filters';

/**
 * Operational model jobs only. Count once per generation, irrespective of how
 * many media variants it produced. Do not use editorial publication as a rating.
 */
export async function readModerationModelReport(surface: ModerationSurface, period: number, db: QueryExecutor = { query }) {
  const days = [1, 7, 30].includes(period) ? period : 7;
  const params: Array<string | string[]> = [];
  const clause = buildModerationSurfaceFilterClause(surface, params);
  const rows = await db.query<ModerationModelRow>(`
    WITH jobs AS (
      SELECT job_id, engine_id, engine_label, created_at, lower(trim(coalesce(status, ''))) AS state
      FROM app_jobs
      WHERE NOT coalesce(hidden, false) AND (${clause})
        AND created_at >= now() - $${params.length + 1}::int * interval '24 hours' AND created_at <= now()
    )
    SELECT engine_id AS "engineId", coalesce(max(nullif(engine_label, '')), engine_id, 'Inconnu') AS label,
      count(*)::int AS total,
      count(*) FILTER (WHERE state IN ('completed','succeeded','success'))::int AS completed,
      count(*) FILTER (WHERE state IN ('failed','error','errored'))::int AS failed,
      count(*) FILTER (WHERE state IN ('cancelled','canceled','aborted'))::int AS canceled,
      (array_agg(job_id ORDER BY created_at DESC, job_id DESC) FILTER (WHERE state IN ('failed','error','errored')))[1] AS "latestFailure"
    FROM jobs
    GROUP BY engine_id
    ORDER BY total DESC, engine_id ASC`, [...params, days]);
  return { rows, days, surface };
}
