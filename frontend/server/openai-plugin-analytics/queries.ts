// Parameters are the published OAuth client, inclusive start, exclusive end, then the cohort.
// The account/status reads stay visible in tool totals but cannot activate a creative journey.
const meaningful = "tool_name <> 'get_account_status' AND tool_name !~ '_status$'";

export const ACTIVITY_SQL = `
WITH events AS MATERIALIZED (
 SELECT event_type, user_id, tool_name, outcome, error_code, created_at
 FROM mcp_audit_events WHERE oauth_client_id = $1 AND created_at >= $2 AND created_at < $3
), tools AS (
 SELECT tool_name AS name, count(*) AS calls, count(DISTINCT user_id) AS accounts,
        count(*) FILTER (WHERE outcome = 'failure') AS failures
 FROM events WHERE event_type = 'tool_call' GROUP BY tool_name
), errors AS (
 SELECT tool_name AS tool, coalesce(error_code, 'UNKNOWN') AS code, count(*) AS calls, count(DISTINCT user_id) AS accounts
 FROM events WHERE event_type = 'tool_call' AND outcome = 'failure' GROUP BY 1,2
)
SELECT jsonb_build_object(
 'initialized', count(DISTINCT user_id) FILTER (WHERE event_type='connection_initialized' AND outcome='success'),
 'active', count(DISTINCT user_id) FILTER (WHERE event_type='tool_call' AND outcome='success' AND ${meaningful}),
 'calls', count(*) FILTER (WHERE event_type='tool_call'),
 'failures', count(*) FILTER (WHERE event_type='tool_call' AND outcome='failure'),
 'recent', count(DISTINCT user_id) FILTER (WHERE event_type='tool_call' AND outcome='success' AND ${meaningful}
                                          AND created_at >= $3::timestamptz - interval '15 minutes'),
 'technical', count(*) FILTER (WHERE event_type='tool_call' AND NOT (${meaningful})),
 'tools', (SELECT coalesce(jsonb_agg(to_jsonb(tools) ORDER BY calls DESC,name), '[]') FROM tools),
 'errors', (SELECT coalesce(jsonb_agg(to_jsonb(errors) ORDER BY calls DESC,tool,code), '[]') FROM errors)
) AS result FROM events`;

export const COHORT_SQL = `
WITH members AS MATERIALIZED (
 SELECT key, since, session_seen FROM jsonb_to_recordset($4::jsonb) m(key text,since timestamptz,session_seen boolean)
), events AS MATERIALIZED (
 SELECT m.key, e.created_at, e.event_type, e.tool_name
 FROM mcp_audit_events e JOIN members m ON m.key = encode(sha256(convert_to(e.user_id,'UTF8')),'hex')
 WHERE e.oauth_client_id=$1 AND e.created_at >= $2 AND e.created_at < $3
   AND e.created_at >= m.since AND e.outcome='success'
), init AS (
 SELECT key,min(created_at) AS first_init FROM events WHERE event_type='connection_initialized' GROUP BY key
), useful AS (
 SELECT e.key,e.created_at,e.tool_name FROM events e JOIN init i USING(key)
 WHERE e.event_type='tool_call' AND ${meaningful} AND e.created_at >= i.first_init
), categories AS (
 SELECT key, min(created_at) AS first_at, CASE
   WHEN tool_name IN ('list_models','get_model_details','recommend_models') THEN 'Modèles'
   WHEN tool_name IN ('calculate_project_budget','compare_generation_prices','create_topup_link') THEN 'Budget'
   WHEN tool_name ~ 'reference|list_media' THEN 'Références'
   WHEN tool_name ~ 'character|recast' THEN 'Personnages'
   WHEN tool_name ~ 'audio|voice' THEN 'Audio'
   WHEN tool_name ~ 'subtitle|caption|transcri' THEN 'Sous-titres'
   WHEN tool_name ~ 'studio|montage|export' THEN 'Montage'
   WHEN tool_name IN ('prepare_generation','confirm_generation') THEN 'Génération'
   WHEN tool_name ~ 'download|present_generation|recent_generations' THEN 'Résultats'
   ELSE 'Autres outils' END AS category
 FROM useful GROUP BY key,category
), paths AS (
 SELECT key,string_agg(category,' → ' ORDER BY first_at,category) AS path FROM categories GROUP BY key
), journeys AS (
 SELECT coalesce(p.path,CASE WHEN i.key IS NULL THEN 'Autorisation seule' ELSE 'Connexion seule' END) AS path,
        count(*) AS accounts FROM members m LEFT JOIN paths p USING(key) LEFT JOIN init i USING(key) GROUP BY 1
), accounts AS (
 SELECT m.key, m.since, m.session_seen, i.first_init,
        min(e.created_at) AS first_use,
        bool_or(e.created_at >= m.since + interval '7 days' AND e.created_at < m.since + interval '14 days') AS used_week
 FROM members m LEFT JOIN init i USING(key)
 LEFT JOIN useful e ON e.key=m.key
 GROUP BY m.key,m.since,m.session_seen,i.first_init
), quotes AS (
 SELECT a.key, count(*) AS quotes, count(DISTINCT j.job_id) AS jobs,
        count(DISTINCT j.job_id) FILTER (WHERE j.status='completed') AS ready
 FROM mcp_generation_quotes q JOIN accounts a ON a.key=encode(sha256(convert_to(q.user_id,'UTF8')),'hex')
 LEFT JOIN app_jobs j ON j.job_id=q.job_id AND j.user_id=q.user_id AND j.created_at < $3
 WHERE q.oauth_client_id=$1 AND q.auth_origin='oauth' AND q.created_at >= $2 AND q.created_at < $3
   AND q.created_at >= a.first_init AND a.first_use IS NOT NULL
 GROUP BY a.key
), steps AS (
 SELECT a.*, q.quotes, q.jobs, q.ready FROM accounts a LEFT JOIN quotes q USING(key)
), buckets AS (
 SELECT tick AS start, count(s.key) AS granted, count(s.first_use) AS active
 FROM generate_series($2::timestamptz,$3::timestamptz - interval '1 microsecond',$5::interval) tick
 LEFT JOIN steps s ON s.since >= tick AND s.since < tick + $5::interval GROUP BY tick
)
SELECT jsonb_build_object(
 'sessionWithoutInit',count(*) FILTER(WHERE session_seen AND first_init IS NULL),
 'initialized',count(first_init),'active',count(first_use),'quoted',count(*) FILTER(WHERE quotes>0),
 'submitted',count(*) FILTER(WHERE jobs>0),'ready',count(*) FILTER(WHERE ready>0),
 'medianSeconds',round((percentile_cont(0.5) WITHIN GROUP(ORDER BY extract(epoch FROM first_use-since)))::numeric),
 'eligibleWeek',count(*) FILTER(WHERE since + interval '14 days' <= $3::timestamptz AND first_use < since + interval '7 days'),
 'returnedWeek',count(*) FILTER(WHERE since + interval '14 days' <= $3::timestamptz AND first_use < since + interval '7 days' AND used_week),
 'journeys',(SELECT coalesce(jsonb_agg(to_jsonb(journeys) ORDER BY accounts DESC,path),'[]') FROM journeys),
 'timeline',(SELECT jsonb_agg(to_jsonb(buckets) ORDER BY start) FROM buckets)
) AS result FROM steps`;

export const PRODUCTION_SQL = `
WITH linked AS (
 SELECT q.quote_id,q.user_id,q.state,q.expires_at,j.job_id,j.surface,j.status
 FROM mcp_generation_quotes q
 LEFT JOIN app_jobs j ON q.job_id=j.job_id AND q.user_id=j.user_id AND j.created_at < $3
 WHERE q.oauth_client_id=$1 AND q.auth_origin='oauth' AND q.created_at >= $2 AND q.created_at < $3
), surfaces AS (
 SELECT coalesce(surface,'other') AS surface, count(DISTINCT job_id) AS submitted,
 count(DISTINCT job_id) FILTER (WHERE status='completed') AS ready,
 count(DISTINCT job_id) FILTER (WHERE status IN ('failed','error','cancelled','canceled')) AS failed,
 count(DISTINCT job_id) FILTER (WHERE coalesce(status,'') NOT IN ('completed','failed','error','cancelled','canceled')) AS pending
 FROM linked WHERE job_id IS NOT NULL GROUP BY 1
)
SELECT jsonb_build_object('quotes',count(*),'quotingAccounts',count(DISTINCT user_id),
 'expired',count(*) FILTER(WHERE job_id IS NULL AND (state='expired' OR (state='prepared' AND expires_at <= $3))),
 'pending',count(*) FILTER(WHERE job_id IS NULL AND state='prepared' AND expires_at > $3),
 'surfaces',(SELECT coalesce(jsonb_agg(to_jsonb(surfaces) ORDER BY submitted DESC,surface),'[]') FROM surfaces)
) AS result FROM linked`;
