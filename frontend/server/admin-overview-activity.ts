import { getPartnerBrandMark } from '@/lib/brand-partners';
import { isDatabaseConfigured, query } from '@/lib/db';
import { ADMIN_EXCLUDED_USER_IDS } from '@/lib/admin/exclusions';
import type { MetricsRange } from '@/lib/admin/types';
import { applicationJobSql } from './app-job-origin';
import { boundedRead } from './admin-overview-read';
import { manualAdminCreditExclusionClause } from './admin-metrics/admin-topup-filter';
import { unresolvedFailedCondition } from './admin-metrics/admin-metrics-helpers';
import { loadEngineUsageRows } from './admin-metrics/admin-metrics-engine-usage';
import { listCatalogPage } from './videos-catalog-page';

const read = <T>(source: () => Promise<T>) => isDatabaseConfigured() ? boundedRead(source, 4500) : Promise.resolve(null);

export function readOverviewActivity(range: MetricsRange, excludeInternal: boolean) {
  const excluded = excludeInternal ? ADMIN_EXCLUDED_USER_IDS : [];
  const params = [range.from, range.to, excluded];
  const manual = manualAdminCreditExclusionClause(excludeInternal);
  return {
    gallery: read(async () => {
      const { total, items } = await listCatalogPage({ sort: 'playlist', offset: 0, limit: 4 });
      return { total, posters: items.map(item => item.thumbUrl ?? null) };
    }),
    models: read(async () => {
      const rows = await loadEngineUsageRows(excluded, range);
      return rows.map(row => ({
        icon: getPartnerBrandMark({ id: row.engine_id })?.light.src ?? null,
        id: row.engine_id || '', label: row.engine_label || row.engine_id || 'Inconnu',
        count: Number(row.render_count), users: Number(row.user_count), cents: Number(row.amount_cents),
      }));
    }),
    failures: read(async () => {
      const rows = await query<{ count: string }>(
        `SELECT COUNT(*) AS count FROM app_jobs j WHERE ${applicationJobSql('j')} AND ${unresolvedFailedCondition('j')}
          AND j.created_at >= $1::timestamptz AND j.created_at < $2::timestamptz
          AND (j.user_id IS NULL OR j.user_id <> ALL($3::text[]))`, params);
      return Number(rows[0]?.count ?? 0);
    }),
    recent: read(async () => {
      const rows = await query<{
        id: number; user_id: string | null; type: string; amount_cents: number; currency: string; created_at: string;
      }>(
        `SELECT id, user_id, type, amount_cents, currency, created_at FROM app_receipts
          WHERE created_at >= $1::timestamptz AND created_at < $2::timestamptz
            AND (user_id IS NULL OR user_id <> ALL($3::text[])) ${manual}
          ORDER BY created_at DESC, id DESC LIMIT 12`, params);
      return rows.map(row => ({ ...row, created_at: new Date(row.created_at).toISOString() }));
    }),
  };
}

export type OverviewActivity = ReturnType<typeof readOverviewActivity>;
