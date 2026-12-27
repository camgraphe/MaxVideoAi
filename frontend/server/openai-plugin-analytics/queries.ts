// Parameters start with the published OAuth client, inclusive start and exclusive end.
// Activity and production then take excluded account IDs. The journey takes an already filtered cohort.
// Account, consent and polling are observable prerequisites, not creative activation or recovery.
const meaningful = "tool_name NOT IN ('get_account_status','review_reference_rights','record_reference_choice','get_studio_export') AND tool_name !~ '_status$'";

// $5 classifies configured admin accounts independently of the $4 exclusion filter.
// A legacy row or installation without the optional diagnostic column yields NULL.
export const ACTIVITY_SQL = `
WITH events AS MATERIALIZED (
 SELECT id, event_type, user_id, tool_name, outcome, error_code, engine_id, created_at,
        coalesce(user_id = ANY($5::text[]),false) AS internal,
        CASE WHEN event_type='tool_call' AND outcome='failure' THEN to_jsonb(e)->>'diagnostic_code' END AS diagnostic
 FROM mcp_audit_events e WHERE oauth_client_id = $1 AND created_at >= $2 AND created_at < $3
   AND (user_id IS NULL OR user_id <> ALL($4::text[]))
), tools AS (
 SELECT tool_name AS name, count(*) AS calls, count(DISTINCT user_id) AS accounts,
        count(*) FILTER (WHERE outcome = 'failure') AS failures
 FROM events WHERE event_type = 'tool_call' GROUP BY tool_name
), errors AS (
 SELECT tool_name AS tool, coalesce(error_code, 'UNKNOWN') AS code, count(*) AS calls, count(DISTINCT user_id) AS accounts
 FROM events WHERE event_type = 'tool_call' AND outcome = 'failure' GROUP BY 1,2
), failure_details AS (
 SELECT tool_name AS tool, coalesce(error_code, 'UNKNOWN') AS code, diagnostic, internal, engine_id AS model,
        max(created_at) AS "lastAt", count(*) AS calls, count(DISTINCT user_id) AS accounts
 FROM events WHERE event_type='tool_call' AND outcome='failure' GROUP BY 1,2,3,4,5
), checks AS (
 SELECT user_id,id,created_at,outcome,error_code,tool_name,
   max(created_at) FILTER(WHERE tool_name='review_reference_rights' AND outcome='success') OVER prior AS rights_at,
   max(created_at) FILTER(WHERE tool_name='get_account_status' AND outcome='success') OVER prior AS account_at
 FROM events WHERE event_type='tool_call' AND user_id IS NOT NULL AND tool_name IN
   ('review_reference_rights','get_account_status','import_reference_files','create_reference_upload_link',
    'prepare_generation','prepare_audio_generation')
 WINDOW prior AS (PARTITION BY user_id ORDER BY created_at,id ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING)
), first_attempts AS (
 SELECT DISTINCT ON (user_id,step) step,outcome,error_code,created_at,
   CASE WHEN step='references' THEN rights_at ELSE account_at END AS check_at,
   CASE WHEN step='references' THEN 'REFERENCE_RIGHTS_REQUIRED' ELSE 'ZERO_CREDIT_BALANCE' END AS blocker
 FROM (SELECT checks.*, CASE WHEN tool_name IN ('import_reference_files','create_reference_upload_link')
       THEN 'references' ELSE 'preparation' END AS step
       FROM checks WHERE tool_name NOT IN ('review_reference_rights','get_account_status')) attempts
 ORDER BY user_id,step,created_at,id
), first_steps AS (
 SELECT step,count(*) AS accounts,
   CASE WHEN step='references' AND NOT EXISTS (
     SELECT 1 FROM events WHERE event_type='tool_call' AND tool_name='review_reference_rights'
   ) THEN NULL ELSE count(*) FILTER(WHERE check_at >= created_at - interval '30 minutes') END AS checked,
   count(*) FILTER(WHERE outcome='success') AS succeeded,
   count(*) FILTER(WHERE outcome='failure' AND error_code=blocker) AS blocked,
   count(*) FILTER(WHERE outcome='failure' AND error_code IS DISTINCT FROM blocker) AS other
 FROM first_attempts GROUP BY step
), tool_stream AS (
 SELECT user_id, tool_name, outcome, created_at, id,
        min(created_at) FILTER (WHERE outcome='success') OVER (
          PARTITION BY user_id,tool_name ORDER BY created_at,id ROWS BETWEEN 1 FOLLOWING AND UNBOUNDED FOLLOWING
        ) AS next_success,
        lag(created_at) OVER (PARTITION BY user_id,tool_name,outcome,error_code ORDER BY created_at,id) AS previous_same
 FROM events WHERE event_type='tool_call' AND ${meaningful} AND user_id IS NOT NULL
   AND error_code IS DISTINCT FROM 'ZERO_CREDIT_BALANCE'
), last_error AS (
 SELECT DISTINCT ON (user_id) user_id,created_at,
        coalesce(next_success <= created_at + interval '30 minutes',false) AS recovered
 FROM tool_stream WHERE outcome='failure' ORDER BY user_id,created_at DESC,id DESC
), friction AS (
 SELECT count(*) AS affected, count(*) FILTER (WHERE recovered) AS recovered,
        count(*) FILTER (WHERE NOT recovered AND created_at + interval '30 minutes' <= $3::timestamptz) AS unobserved,
        count(*) FILTER (WHERE NOT recovered AND created_at + interval '30 minutes' > $3::timestamptz) AS observing,
        (SELECT count(DISTINCT user_id) FROM tool_stream WHERE outcome='failure'
           AND previous_same >= created_at - interval '30 minutes') AS repeated
 FROM last_error
), first_zero_balance AS (
 SELECT DISTINCT ON (user_id) user_id,id,created_at
 FROM events WHERE event_type='tool_call' AND outcome='failure'
   AND error_code='ZERO_CREDIT_BALANCE' AND user_id IS NOT NULL
 ORDER BY user_id,created_at,id
), zero_balance_followup AS (
 SELECT b.user_id,b.created_at,min(e.created_at) AS resumed_at
 FROM first_zero_balance b LEFT JOIN events e ON e.user_id=b.user_id
   AND (e.created_at,e.id) > (b.created_at,b.id) AND e.created_at <= b.created_at + interval '30 minutes'
   AND e.event_type='tool_call' AND e.outcome='success' AND ${meaningful}
 GROUP BY b.user_id,b.created_at
), zero_balance AS (
 SELECT count(*) AS affected, count(resumed_at) AS resumed,
   count(*) FILTER(WHERE resumed_at IS NULL AND created_at + interval '30 minutes' <= $3::timestamptz) AS unobserved,
   count(*) FILTER(WHERE resumed_at IS NULL AND created_at + interval '30 minutes' > $3::timestamptz) AS observing
 FROM zero_balance_followup
)
SELECT jsonb_build_object(
 'initialized', count(DISTINCT user_id) FILTER (WHERE event_type='connection_initialized' AND outcome='success'),
 'active', count(DISTINCT user_id) FILTER (WHERE event_type='tool_call' AND outcome='success' AND ${meaningful}),
 'calls', count(*) FILTER (WHERE event_type='tool_call'),
 'internalCalls', count(*) FILTER (WHERE event_type='tool_call' AND internal),
 'internalFailures', count(*) FILTER (WHERE event_type='tool_call' AND outcome='failure' AND internal),
 'failureDetails', (SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY calls DESC,tool,code,internal,diagnostic,model), '[]') FROM failure_details d),
 'failures', count(*) FILTER (WHERE event_type='tool_call' AND outcome='failure'),
 'recent', count(DISTINCT user_id) FILTER (WHERE event_type='tool_call' AND outcome='success' AND ${meaningful}
                                          AND created_at >= $3::timestamptz - interval '15 minutes'),
 'technical', count(*) FILTER (WHERE event_type='tool_call' AND NOT (${meaningful})),
 'firstSteps',(SELECT coalesce(jsonb_agg(to_jsonb(first_steps) ORDER BY step DESC),'[]') FROM first_steps),
 'friction',(SELECT to_jsonb(friction) FROM friction),
 'zeroBalance',(SELECT to_jsonb(zero_balance) FROM zero_balance),
 'tools', (SELECT coalesce(jsonb_agg(to_jsonb(tools) ORDER BY calls DESC,name), '[]') FROM tools),
 'errors', (SELECT coalesce(jsonb_agg(to_jsonb(errors) ORDER BY calls DESC,tool,code), '[]') FROM errors)
) AS result FROM events`;

export const COHORT_SQL = `
WITH members AS MATERIALIZED (
 SELECT key, since, session_seen FROM jsonb_to_recordset($4::jsonb) m(key text,since timestamptz,session_seen boolean)
), events AS MATERIALIZED (
 SELECT m.key, e.created_at, e.event_type, e.tool_name, e.outcome
 FROM mcp_audit_events e JOIN members m ON m.key = encode(sha256(convert_to(e.user_id,'UTF8')),'hex')
 WHERE e.oauth_client_id=$1 AND e.created_at >= $2 AND e.created_at < $3
   AND e.created_at >= m.since
   AND (e.event_type='tool_call' OR (e.outcome='success' AND e.event_type IN ('connection_initialized','tool_discovery')))
), connections AS (
 SELECT key, min(created_at) AS first_connection,
   min(created_at) FILTER(WHERE event_type='connection_initialized') AS first_init
 FROM events GROUP BY key
), useful AS (
 SELECT key,created_at,tool_name FROM events
 WHERE event_type='tool_call' AND outcome='success' AND ${meaningful}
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
 SELECT coalesce(p.path,CASE WHEN c.key IS NULL THEN 'Autorisation seule' ELSE 'Connexion seule' END) AS path,
        count(*) AS accounts FROM members m LEFT JOIN paths p USING(key) LEFT JOIN connections c USING(key) GROUP BY 1
), accounts AS (
 SELECT m.key, m.since, m.session_seen, c.first_connection, c.first_init,
        min(e.created_at) AS first_use,
        bool_or(e.created_at >= m.since + interval '7 days' AND e.created_at < m.since + interval '14 days') AS used_week
 FROM members m LEFT JOIN connections c USING(key)
 LEFT JOIN useful e ON e.key=m.key
 GROUP BY m.key,m.since,m.session_seen,c.first_connection,c.first_init
), quotes AS (
 SELECT a.key, count(*) AS quotes, count(DISTINCT j.job_id) AS jobs,
        count(DISTINCT j.job_id) FILTER (WHERE j.status='completed') AS ready
 FROM mcp_generation_quotes q JOIN accounts a ON a.key=encode(sha256(convert_to(q.user_id,'UTF8')),'hex')
 LEFT JOIN app_jobs j ON j.job_id=q.job_id AND j.user_id=q.user_id AND j.created_at < $3
 WHERE q.oauth_client_id=$1 AND q.auth_origin='oauth' AND q.created_at >= $2 AND q.created_at < $3
   AND q.created_at >= a.since AND a.first_use IS NOT NULL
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
 'sessionWithoutConnection',count(*) FILTER(WHERE session_seen AND first_connection IS NULL),
 'initialized',count(first_init),'connected',count(first_connection),'active',count(first_use),'quoted',count(*) FILTER(WHERE quotes>0),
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
   AND q.user_id <> ALL($4::text[])
), jobs AS MATERIALIZED (
 SELECT j.job_id,j.user_id,j.created_at,j.surface,j.status
 FROM app_jobs j JOIN mcp_generation_quotes q ON q.job_id=j.job_id AND q.user_id=j.user_id
 WHERE q.oauth_client_id=$1 AND q.auth_origin='oauth' AND j.created_at >= $2 AND j.created_at < $3
   AND q.user_id <> ALL($4::text[])
), creators AS (
 SELECT user_id, bool_or(status='completed') AS ready,
        count(DISTINCT (created_at AT TIME ZONE 'Europe/Madrid')::date) FILTER (WHERE status='completed') AS ready_days
 FROM jobs GROUP BY user_id
), surfaces AS (
 SELECT coalesce(surface,'other') AS surface, count(DISTINCT job_id) AS submitted,
 count(DISTINCT job_id) FILTER (WHERE status='completed') AS ready,
 count(DISTINCT job_id) FILTER (WHERE status IN ('failed','error','cancelled','canceled')) AS failed,
 count(DISTINCT job_id) FILTER (WHERE coalesce(status,'') NOT IN ('completed','failed','error','cancelled','canceled')) AS pending
 FROM jobs GROUP BY 1
)
SELECT jsonb_build_object('quotes',count(*),'quotingAccounts',count(DISTINCT user_id),
 'launchAccounts',(SELECT count(*) FROM creators),
 'readyAccounts',(SELECT count(*) FROM creators WHERE ready),
 'repeatDays',(SELECT count(*) FROM creators WHERE ready_days>=2),
 'convertedAccounts',count(DISTINCT user_id) FILTER (WHERE job_id IS NOT NULL),
 'expired',count(*) FILTER(WHERE job_id IS NULL AND (state='expired' OR (state='prepared' AND expires_at <= $3))),
 'pending',count(*) FILTER(WHERE job_id IS NULL AND state='prepared' AND expires_at > $3),
 'surfaces',(SELECT coalesce(jsonb_agg(to_jsonb(surfaces) ORDER BY submitted DESC,surface),'[]') FROM surfaces)
) AS result FROM linked`;
