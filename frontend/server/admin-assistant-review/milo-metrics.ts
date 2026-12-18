import { ADMIN_EXCLUDED_USER_IDS } from '@/lib/admin/exclusions';
import { ADMIN_TIME_ZONE } from '@/lib/admin/reporting-window';
import { query } from '@/lib/db';
import { resolveRange } from '@/server/admin-metrics/admin-metrics-helpers';
import { applicationJobSql } from '@/server/app-job-origin';
import type { MiloRange } from './contracts';
import { loadMiloCosts, type MiloCosts } from './milo-costs';
import { loadMiloSources, type MiloSources } from './milo-sources';
import { sourceDefinitions } from './sources';

export type MiloCounts = {
  source: 'composer' | 'studio' | 'all';
  accounts: number;
  activeCreators: number;
  creatorsUsingMilo: number;
  repeatAccounts: number;
  largestAccountRequests: number;
  requests: number;
  complete: number;
  partial: number;
  failed: number;
  spendingLimits: number;
  proposals: number;
  useful: number;
  needsWork: number;
};

type StudioJobs = { linked: number; completed: number; accounts: number };
type Window = { from: string; to: string };
export type MiloMetrics = Window & (
  | { status: 'unavailable' }
  | { status: 'available'; total: MiloCounts; composer: MiloCounts; studio: MiloCounts; studioJobs: StudioJobs | null; costs: MiloCosts | null; sources?: MiloSources | null }
);

const { composer, studio } = sourceDefinitions;
const inWindow = 't.created_at >= $1 AND t.created_at < $2 AND t.user_id <> ALL($3::text[])';

// Native turns, not provider calls. No free text, account IDs or conversation keys leave SQL.
// Roll up each account across both workspaces before counting repeat days and creator overlap.
const metricsSql = `
  WITH turns AS (
    SELECT 'composer' AS source, t.user_id, ${composer.scope} AS scope_id, t.request_id, t.created_at,
      t.state = 'complete' AS saved, false AS partial, t.state = 'failed' AS failed,
      t.state = 'failed' AND t.error = 'SPENDING_LIMIT_EXCEEDED' AS spending_limit,
      t.state = 'complete' AND jsonb_typeof(t.reply_json->'text') = 'string'
        AND t.reply_json->'text' <> '""'::jsonb AS proposal
    FROM ${composer.from} WHERE ${composer.where} AND ${inWindow}
    UNION ALL
    SELECT 'studio', t.user_id, ${studio.scope}, t.request_id, t.created_at,
      t.state = 'ready', t.state = 'ready' AND COALESCE(t.draft_json->'continuation' <> 'null'::jsonb, false),
      t.state = 'failed', false, false
    FROM ${studio.from} WHERE ${studio.where} AND ${inWindow}
  ), per_account AS (
    SELECT COALESCE(r.source, 'all') AS source, r.user_id,
      COUNT(DISTINCT (r.created_at AT TIME ZONE '${ADMIN_TIME_ZONE}')::date) AS days,
      COUNT(*) AS requests,
      COUNT(*) FILTER (WHERE saved AND NOT partial) AS complete,
      COUNT(*) FILTER (WHERE partial) AS partial,
      COUNT(*) FILTER (WHERE failed) AS failed,
      COUNT(*) FILTER (WHERE spending_limit) AS spending_limits,
      COUNT(*) FILTER (WHERE proposal) AS proposals,
      COUNT(*) FILTER (WHERE a.verdict = 'useful') AS useful,
      COUNT(*) FILTER (WHERE a.verdict = 'needs_work') AS needs_work
    FROM turns r
    LEFT JOIN LATERAL (
      SELECT verdict FROM admin_assistant_review_annotations a
      WHERE a.source = r.source AND a.user_id = r.user_id
        AND a.scope_id = r.scope_id AND a.request_id = r.request_id
      ORDER BY a.created_at DESC, a.id DESC LIMIT 1
    ) a ON true
    GROUP BY GROUPING SETS ((r.source, r.user_id), (r.user_id))
  ), creators AS (
    SELECT DISTINCT j.user_id FROM (
      SELECT user_id, settings_snapshot FROM app_jobs
      WHERE created_at >= $1 AND created_at < $2 AND status = 'completed'
        AND user_id IS NOT NULL AND user_id <> ALL($3::text[])
    ) j WHERE ${applicationJobSql('j')}
  )
  SELECT s.source, COUNT(u.user_id)::int AS accounts,
    (SELECT COUNT(*)::int FROM creators) AS "activeCreators",
    COUNT(c.user_id)::int AS "creatorsUsingMilo",
    (COUNT(*) FILTER (WHERE u.days >= 2))::int AS "repeatAccounts",
    COALESCE(MAX(u.requests), 0)::int AS "largestAccountRequests",
    COALESCE(SUM(u.requests), 0)::int AS requests,
    COALESCE(SUM(u.complete), 0)::int AS complete,
    COALESCE(SUM(u.partial), 0)::int AS partial,
    COALESCE(SUM(u.failed), 0)::int AS failed,
    COALESCE(SUM(u.spending_limits), 0)::int AS "spendingLimits",
    COALESCE(SUM(u.proposals), 0)::int AS proposals,
    COALESCE(SUM(u.useful), 0)::int AS useful,
    COALESCE(SUM(u.needs_work), 0)::int AS "needsWork"
  FROM (VALUES ('all'), ('composer'), ('studio')) s(source)
  LEFT JOIN per_account u ON u.source = s.source
  LEFT JOIN creators c ON c.user_id = u.user_id
  GROUP BY s.source`;

// Only retained Studio turns have a durable quote → job link. Never attribute jobs by time alone.
const studioJobsSql = `
  WITH linked AS (
    SELECT DISTINCT q.user_id, q.job_id
    FROM ${studio.from}
    JOIN mcp_generation_quotes q ON q.quote_id = t.quote_id AND q.user_id = t.user_id
      AND q.studio_project_id = t.project_id AND q.auth_origin = 'studio-session'
    WHERE ${studio.where} AND ${inWindow} AND q.job_id IS NOT NULL
  )
  SELECT COUNT(*)::int AS linked, (COUNT(*) FILTER (WHERE j.status = 'completed'))::int AS completed,
    (COUNT(DISTINCT l.user_id) FILTER (WHERE j.status = 'completed'))::int AS accounts
  FROM linked l LEFT JOIN app_jobs j ON j.user_id = l.user_id AND j.job_id = l.job_id`;

export async function loadMiloMetrics(period: MiloRange = '30d', now = new Date()): Promise<MiloMetrics> {
  const { from, to } = resolveRange(period, undefined, now);
  const params = [from, to, ADMIN_EXCLUDED_USER_IDS];
  try {
    const [rows, jobs, costs, sources] = await Promise.all([
      query<MiloCounts>(metricsSql, params),
      query<StudioJobs>(studioJobsSql, params).catch(() => []),
      loadMiloCosts(from, to),
      loadMiloSources(from, to),
    ]);
    const total = rows.find(row => row.source === 'all');
    const create = rows.find(row => row.source === 'composer');
    const studioCounts = rows.find(row => row.source === 'studio');
    if (!total || !create || !studioCounts) return { status: 'unavailable', from, to };
    return { status: 'available', from, to, total, composer: create, studio: studioCounts, studioJobs: jobs[0] ?? null, costs, sources };
  } catch {
    return { status: 'unavailable', from, to };
  }
}
