import { MCP_CLIENT_FAMILIES } from '@/server/mcp/client-family';

export type McpOutcomeRelations = {
  audit: boolean;
  quotes: boolean;
  jobs: boolean;
  profiles: boolean;
  funnel: boolean;
  clientFamily: boolean;
  quoteAuthOrigin: boolean;
};

const REPORTED_CLIENTS_SQL = MCP_CLIENT_FAMILIES
  .filter((client) => client !== 'other')
  .map((client) => `'${client}'`)
  .join(', ');

export const MCP_OUTCOME_RELATIONS_SQL = `/* admin-mcp:outcome-relations */
  SELECT
    to_regclass('public.mcp_audit_events') IS NOT NULL AS audit,
    to_regclass('public.mcp_generation_quotes') IS NOT NULL AS quotes,
    to_regclass('public.app_jobs') IS NOT NULL AS jobs,
    to_regclass('public.profiles') IS NOT NULL AS profiles,
    to_regclass('public.mcp_funnel_events') IS NOT NULL AS funnel,
    EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'mcp_audit_events'
        AND column_name = 'client_family') AS "clientFamily",
    EXISTS (SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'mcp_generation_quotes'
        AND column_name = 'auth_origin') AS "quoteAuthOrigin"`;

export function buildMcpClientEvidenceSql(relations: Pick<McpOutcomeRelations, 'clientFamily' | 'funnel'>): string {
  const reportedClients = relations.clientFamily
    ? `SELECT user_id, oauth_client_id, client_family AS client,
              created_at AS observed_at, 0 AS priority
         FROM mcp_audit_events
        WHERE event_type = 'connection_initialized'
          AND outcome = 'success'
          AND client_family IN (${REPORTED_CLIENTS_SQL})`
    : `SELECT NULL::text AS user_id, NULL::text AS oauth_client_id,
              NULL::text AS client, NULL::timestamptz AS observed_at,
              0 AS priority WHERE FALSE`;
  const landingClients = relations.funnel
    ? `UNION ALL
       SELECT user_id, oauth_client_id, acquisition_client, occurred_at, 1
         FROM mcp_funnel_events
        WHERE event_type = 'oauth_connection_completed'
          AND acquisition_client IN ('chatgpt', 'claude', 'codex')`
    : '';
  return `${reportedClients} ${landingClients}`;
}

// Both reports use $2 as their exclusive end. Retain earlier evidence, even
// before $1. Once the client identifies itself, landing attribution cannot
// override it. The RANGE frame includes all observations at the same instant.
function buildClientPeriodsSql(relations: McpOutcomeRelations): string {
  return `WITH ranked AS (
    SELECT user_id, oauth_client_id, observed_at, client, priority,
           MIN(priority) OVER (
             PARTITION BY user_id, oauth_client_id ORDER BY observed_at
             RANGE BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
           ) AS best_priority
      FROM (${buildMcpClientEvidenceSql(relations)}) evidence
     WHERE observed_at < $2 AND oauth_client_id IS NOT NULL
  ), preferred AS (
    SELECT user_id, oauth_client_id, observed_at, MIN(client) AS client
      FROM ranked
     WHERE priority = best_priority
     GROUP BY user_id, oauth_client_id, observed_at
  ), changes AS (
    SELECT *, LAG(client) OVER (
      PARTITION BY user_id, oauth_client_id ORDER BY observed_at
    ) AS previous_client
    FROM preferred
  )
  SELECT user_id, oauth_client_id, client, observed_at,
         LEAD(observed_at) OVER (
           PARTITION BY user_id, oauth_client_id ORDER BY observed_at
         ) AS next_change
    FROM changes
   WHERE client IS DISTINCT FROM previous_client`;
}

export function buildMcpGenerationItemsSql(relations: McpOutcomeRelations): string {
  return `/* admin-mcp:generation-items */
  WITH auth_clients AS (
    SELECT * FROM jsonb_to_recordset($3::jsonb -> 'clients')
      AS c(oauth_client_id text, family text)
  ), client_periods AS (
    ${buildClientPeriodsSql(relations)}
  ), attributed_jobs AS (
    SELECT DISTINCT ON (job.job_id)
           job.job_id,
           job.surface,
           job.engine_id,
           job.engine_label,
           job.status,
           job.created_at,
           COALESCE(identity.client, auth_client.family, 'other') AS client
      FROM mcp_generation_quotes quote
      JOIN app_jobs job
        ON job.job_id = quote.job_id
       AND job.user_id = quote.user_id
      LEFT JOIN auth_clients auth_client
        ON auth_client.oauth_client_id = quote.oauth_client_id
      LEFT JOIN client_periods identity
        ON identity.user_id = job.user_id
       AND identity.oauth_client_id = quote.oauth_client_id
       AND identity.observed_at <= job.created_at
       AND (identity.next_change IS NULL OR job.created_at < identity.next_change)
     WHERE quote.auth_origin = 'oauth'
       AND job.created_at >= $1
       AND job.created_at < $2
       AND job.surface IN ('video', 'image', 'audio')
     ORDER BY job.job_id, quote.created_at DESC, quote.oauth_client_id DESC
  )
  SELECT job_id, surface, engine_id, engine_label, status, created_at, client
    FROM attributed_jobs
   ORDER BY created_at DESC, job_id DESC
   LIMIT $4`;
}

// Only fixed SQL fragments depend on schema readiness. All reporting dates are parameters.
export function buildMcpOutcomesSql(relations: McpOutcomeRelations): string {
  return `/* admin-mcp:outcomes */
    WITH auth_profiles AS (
      SELECT * FROM jsonb_to_recordset($3::jsonb -> 'profiles') AS p(user_id text, registered_at timestamptz)
    ), auth_clients AS (
      SELECT * FROM jsonb_to_recordset($3::jsonb -> 'clients') AS c(oauth_client_id text, family text)
    ), client_periods AS (${buildClientPeriodsSql(relations)}),
    excluded_quote_origins AS (
      SELECT COUNT(*) FILTER (WHERE auth_origin = 'studio-session') AS studio,
             COUNT(*) FILTER (WHERE auth_origin = 'toolbox-session') AS toolbox,
             COUNT(*) FILTER (WHERE auth_origin = 'mobile-session') AS mobile,
             COUNT(*) FILTER (WHERE auth_origin IS NULL
               OR auth_origin NOT IN ('oauth', 'studio-session', 'toolbox-session', 'mobile-session')) AS unknown
        FROM mcp_generation_quotes WHERE created_at < $2
    ),
    account_activity AS (
      SELECT created_at AS observed_at, user_id, oauth_client_id
        FROM mcp_audit_events
       WHERE created_at < $2 AND (
         (event_type IN ('connection_initialized', 'tool_discovery') AND outcome = 'success')
         OR event_type = 'tool_call')
      UNION ALL
      SELECT created_at, user_id, oauth_client_id FROM mcp_generation_quotes
       WHERE created_at < $2 AND auth_origin = 'oauth'
    ), latest_accounts AS (
      SELECT MAX(observed_at) AS observed_at, user_id, oauth_client_id
        FROM account_activity GROUP BY user_id, oauth_client_id
    ), generation_jobs AS (
      SELECT DISTINCT ON (job.job_id)
             job.created_at, job.user_id, quote.oauth_client_id,
             job.surface, job.job_id, job.status
        FROM mcp_generation_quotes quote
        JOIN app_jobs job ON job.job_id = quote.job_id AND job.user_id = quote.user_id
       WHERE quote.auth_origin = 'oauth'
         AND job.created_at >= $1 AND job.created_at < $2
         AND job.surface IN ('video', 'image', 'audio')
       ORDER BY job.job_id, quote.created_at DESC, quote.oauth_client_id DESC
    ), facts AS (
      SELECT account.observed_at, account.user_id, account.oauth_client_id,
             'account'::text AS kind, NULL::text AS job_id, NULL::text AS status
        FROM latest_accounts account
      UNION ALL
      SELECT created_at, user_id, oauth_client_id, surface, job_id, status
        FROM generation_jobs
    ), attributed AS (
      SELECT facts.*, COALESCE(identity.client, auth_client.family, 'other') AS client,
             COALESCE(${relations.profiles ? 'CASE WHEN profile.synced_from_supabase THEN profile.created_at END' : 'NULL::timestamptz'}, auth_profile.registered_at) AS registered_at,
             (${relations.profiles ? 'COALESCE(profile.synced_from_supabase, FALSE)' : 'FALSE'} OR auth_profile.registered_at IS NOT NULL) AS profile_known
        FROM facts
        LEFT JOIN auth_profiles auth_profile ON auth_profile.user_id = facts.user_id
        LEFT JOIN auth_clients auth_client ON auth_client.oauth_client_id = facts.oauth_client_id
        LEFT JOIN client_periods identity
          ON identity.user_id = facts.user_id
         AND identity.oauth_client_id = facts.oauth_client_id
         AND identity.observed_at <= facts.observed_at
         AND (identity.next_change IS NULL OR facts.observed_at < identity.next_change)
        ${relations.profiles ? 'LEFT JOIN profiles profile ON profile.id::text = facts.user_id' : ''}
    )
    SELECT COALESCE(client, 'all') AS client,
      (SELECT studio FROM excluded_quote_origins) AS studio_quotes_excluded,
      (SELECT toolbox FROM excluded_quote_origins) AS toolbox_quotes_excluded,
      (SELECT mobile FROM excluded_quote_origins) AS mobile_quotes_excluded,
      (SELECT unknown FROM excluded_quote_origins) AS unknown_origin_quotes_excluded,
      COUNT(DISTINCT user_id) FILTER (WHERE kind = 'account')::bigint AS accounts,
      (ARRAY_AGG(DISTINCT user_id) FILTER (WHERE kind = 'account' AND NOT profile_known))[1:101] AS missing_user_ids,
      (ARRAY_AGG(DISTINCT oauth_client_id) FILTER (WHERE client = 'other' AND oauth_client_id IS NOT NULL))[1:101] AS unknown_client_ids,
      COUNT(DISTINCT user_id) FILTER (WHERE kind = 'account' AND NOT profile_known)::bigint AS missing_profiles,
      COUNT(DISTINCT user_id) FILTER (WHERE kind = 'account' AND profile_known
        AND registered_at >= $1 AND registered_at < $2)::bigint AS new_signups,
      COUNT(DISTINCT user_id) FILTER (WHERE kind = 'video' AND status = 'completed')::bigint AS generators,
      COUNT(DISTINCT job_id) FILTER (WHERE kind = 'video')::bigint AS submitted,
      COUNT(DISTINCT job_id) FILTER (WHERE kind = 'video' AND status = 'completed')::bigint AS videos,
      COUNT(DISTINCT job_id) FILTER (WHERE kind = 'video' AND status IN ('failed', 'error', 'cancelled', 'canceled'))::bigint AS failed,
      COUNT(DISTINCT job_id) FILTER (WHERE kind = 'video' AND COALESCE(status,'') NOT IN ('completed', 'failed', 'error', 'cancelled', 'canceled'))::bigint AS pending,
      COUNT(DISTINCT user_id) FILTER (WHERE kind = 'image' AND status = 'completed')::bigint AS image_generators,
      COUNT(DISTINCT job_id) FILTER (WHERE kind = 'image')::bigint AS images_submitted,
      COUNT(DISTINCT job_id) FILTER (WHERE kind = 'image' AND status = 'completed')::bigint AS images,
      COUNT(DISTINCT job_id) FILTER (WHERE kind = 'image' AND status IN ('failed', 'error', 'cancelled', 'canceled'))::bigint AS image_failed,
      COUNT(DISTINCT job_id) FILTER (WHERE kind = 'image' AND COALESCE(status,'') NOT IN ('completed', 'failed', 'error', 'cancelled', 'canceled'))::bigint AS image_pending,
      COUNT(DISTINCT user_id) FILTER (WHERE kind = 'audio' AND status = 'completed')::bigint AS audio_generators,
      COUNT(DISTINCT job_id) FILTER (WHERE kind = 'audio')::bigint AS audios_submitted,
      COUNT(DISTINCT job_id) FILTER (WHERE kind = 'audio' AND status = 'completed')::bigint AS audios,
      COUNT(DISTINCT job_id) FILTER (WHERE kind = 'audio' AND status IN ('failed', 'error', 'cancelled', 'canceled'))::bigint AS audio_failed,
      COUNT(DISTINCT job_id) FILTER (WHERE kind = 'audio' AND COALESCE(status,'') NOT IN ('completed', 'failed', 'error', 'cancelled', 'canceled'))::bigint AS audio_pending
    FROM attributed GROUP BY GROUPING SETS ((), (client))`;
}
