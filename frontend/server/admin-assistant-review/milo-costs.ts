import { query } from '@/lib/db';
import { ADMIN_EXCLUDED_USER_IDS } from '@/lib/admin/exclusions';
import { MILO_LEVELS, MILO_ASTRA, MILO_ASTRA_STANDARD, MILO_ASTRA_MAX } from '@/lib/studio/assistance-contract';
import { studioAssistancePolicy } from '@/server/studio/assistance-policy';
import { launchBudget } from '@/server/studio/milo-launch';

type CostRow = {
  level: 'Lite' | 'Standard' | 'Max' | 'Other' | 'Total';
  priced: number;
  unpriced: number;
  minUsd: number;
  maxUsd: number;
};
type LaunchBudget = Pick<Awaited<ReturnType<typeof launchBudget>>, 'grossUsd' | 'limitUsd' | 'giftCents' | 'alert'>;
type WorkspaceCost = {
  workspace: 'Create' | 'Studio';
  minUsd: number;
  maxUsd: number;
  included: number;
  purchased: number;
  input: number;
  cached: number;
};
export type MiloCosts = { total: CostRow; levels: CostRow[]; workspaces: WorkspaceCost[] | null; launch?: LaunchBudget | null };

// Collapse split allocations before aggregating. A refunded pack does not reduce API usage.
async function workspaceCosts(from: string, to: string) {
  return query<WorkspaceCost>(`
    WITH calls AS (
      SELECT id, user_id, CASE WHEN project_id LIKE 'composer:%' THEN 'Create' ELSE 'Studio' END AS workspace,
        provider_min_nano_usd, provider_max_nano_usd, usage_facts
      FROM studio_assistance_calls
      WHERE created_at >= $1 AND created_at < $2 AND user_id <> ALL($3::text[])
        AND state = 'settled' AND provider_min_nano_usd IS NOT NULL AND provider_max_nano_usd IS NOT NULL
    ), credits AS (
      SELECT c.id,
        SUM(a.charged_credits - COALESCE(r.refund_credits,0)) FILTER (WHERE l.kind IN ('included','launch')) AS included,
        SUM(a.charged_credits - COALESCE(r.refund_credits,0)) FILTER (WHERE l.kind = 'purchased') AS purchased
      FROM calls c
      JOIN studio_assistance_credit_allocations a ON a.call_id = c.id AND a.charged_credits IS NOT NULL
      JOIN studio_assistance_credit_lots l ON l.id = a.lot_id AND l.user_id = c.user_id
      LEFT JOIN studio_assistance_output_refund_allocations r ON r.call_id = a.call_id AND r.lot_id = a.lot_id
      GROUP BY c.id
    )
    SELECT workspace, SUM(provider_min_nano_usd)::float8 / 1e9::float8 AS "minUsd",
      SUM(provider_max_nano_usd)::float8 / 1e9::float8 AS "maxUsd",
      COALESCE(SUM(included),0)::float8 AS included, COALESCE(SUM(purchased),0)::float8 AS purchased,
      COALESCE(SUM((usage_facts->>'inputTokens')::bigint),0)::float8 AS input,
      COALESCE(SUM((usage_facts->>'cachedTokens')::bigint),0)::float8 AS cached
    FROM calls LEFT JOIN credits USING (id)
    GROUP BY workspace ORDER BY workspace`, [from, to, ADMIN_EXCLUDED_USER_IDS]);
}

// Use the original supplier ledger, including calls on projects deleted since settlement.
// Reservations, customer credit consumption and the independent analysis pilot are separate.
export async function loadMiloCosts(from: string, to: string): Promise<MiloCosts | null> {
  try {
    const rows = await query<CostRow>(`
      WITH calls AS (
        SELECT CASE WHEN mode='sponsored_luna' OR model=$4 THEN 'Lite'
          WHEN model=$5 OR (model=$7 AND tariff_version=$8) THEN 'Standard'
          WHEN model=$6 OR (model=$7 AND tariff_version=$9) THEN 'Max' ELSE 'Other' END AS level,
          state = 'settled' AND provider_min_nano_usd IS NOT NULL AND provider_max_nano_usd IS NOT NULL AS priced,
          provider_min_nano_usd, provider_max_nano_usd
        FROM studio_assistance_calls
        WHERE created_at >= $1 AND created_at < $2 AND user_id <> ALL($3::text[])
      )
      SELECT COALESCE(level, 'Total') AS level, (COUNT(*) FILTER (WHERE priced))::int AS priced,
        (COUNT(*) FILTER (WHERE NOT priced))::int AS unpriced,
        COALESCE(SUM(provider_min_nano_usd) FILTER (WHERE priced), 0)::float8 / 1e9::float8 AS "minUsd",
        COALESCE(SUM(provider_max_nano_usd) FILTER (WHERE priced), 0)::float8 / 1e9::float8 AS "maxUsd"
      FROM calls GROUP BY ROLLUP(level)
      ORDER BY CASE level WHEN 'Lite' THEN 1 WHEN 'Standard' THEN 2 WHEN 'Max' THEN 3 ELSE 4 END`,
    [from, to, ADMIN_EXCLUDED_USER_IDS, MILO_LEVELS.lite.model, MILO_LEVELS.standard.model, MILO_LEVELS.max.model,
      MILO_ASTRA, MILO_ASTRA_STANDARD.version, MILO_ASTRA_MAX.version]);
    const total = rows.find(row => row.level === 'Total');
    if (!total) return null;
    const launch = studioAssistancePolicy().launch;
    const workspaces = await workspaceCosts(from, to).catch(() => null);
    return { total, levels: rows.filter(row => row.level !== 'Total'), workspaces,
      ...(launch ? {launch: await launchBudget({query},launch).catch(() => null)} : {}) };
  } catch {
    return null;
  }
}
