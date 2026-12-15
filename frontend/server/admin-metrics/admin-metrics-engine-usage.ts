import { applicationJobSql } from '@/server/app-job-origin';
import { adminUsdReceiptSql, RENDER_CHARGE_SQL } from '@/server/wallet-receipt-classification';
import { isDatabaseConfigured, query } from '@/lib/db';
import { ensureBillingSchema } from '@/lib/schema';
import type { EngineUsage } from '@/lib/admin/types';
import {
  ENGINE_USAGE_WINDOW_DAYS,
  mapEngineUsage,
  safeQuery,
  type EngineAggRow,
} from '@/server/admin-metrics/admin-metrics-helpers';

export async function loadEngineUsageRows(excludedUserIds?: string[], window?: { from: string; to: string }): Promise<EngineAggRow[]> {
  const filteredUserIds = (excludedUserIds ?? []).map((userId) => userId.trim()).filter(Boolean);
  const hasExcludedUsers = filteredUserIds.length > 0;
  const excludeUserIdClause = hasExcludedUsers ? 'AND user_id <> ALL($1::text[])' : '';
  const params: unknown[] = hasExcludedUsers ? [filteredUserIds] : [];
  const since = params.length + 1;
  const timeSql = window ? `created_at >= $${since}::timestamptz AND created_at < $${since + 1}::timestamptz`
    : `created_at >= NOW() - INTERVAL '${ENGINE_USAGE_WINDOW_DAYS} days'`;
  if (window) params.push(window.from, window.to);

  const read = window ? query : safeQuery;
  return read<EngineAggRow>(
    `
      WITH recent_jobs AS (
        SELECT
          job_id,
          COALESCE(NULLIF(engine_id, ''), 'unknown') AS engine_id,
          COALESCE(NULLIF(engine_label, ''), COALESCE(NULLIF(engine_id, ''), 'unknown')) AS engine_label,
          user_id
        FROM app_jobs
        WHERE ${applicationJobSql('app_jobs')} AND status = 'completed'
          AND ${timeSql}
          AND user_id IS NOT NULL
          ${excludeUserIdClause}
      ),
      charge_window AS (
        SELECT job_id, COALESCE(SUM(amount_cents), 0)::bigint AS amount_cents
        FROM app_receipts
        WHERE ${RENDER_CHARGE_SQL} AND ${adminUsdReceiptSql()}
          AND ${timeSql}
        GROUP BY job_id
      )
      SELECT
        r.engine_id,
        MAX(r.engine_label) AS engine_label,
        COUNT(*)::bigint AS render_count,
        COUNT(DISTINCT r.user_id)::bigint AS user_count,
        COALESCE(SUM(c.amount_cents), 0)::bigint AS amount_cents
      FROM recent_jobs r
      LEFT JOIN charge_window c ON c.job_id = r.job_id
      GROUP BY r.engine_id
      ORDER BY amount_cents DESC NULLS LAST
    `,
    params
  );
}

export async function fetchEngineUsageMetrics(window?: { from: string; to: string; excluded: string[] }): Promise<EngineUsage[]> {
  if (!isDatabaseConfigured()) {
    return [];
  }
  if (!window) await ensureBillingSchema();
  const rows = await loadEngineUsageRows(window?.excluded,window);
  return mapEngineUsage(rows);
}
