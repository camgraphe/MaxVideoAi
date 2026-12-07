import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startDisposablePostgres } from './helpers/disposable-postgres';
import { ACTIVITY_SQL, COHORT_SQL, PRODUCTION_SQL } from '../frontend/server/openai-plugin-analytics/queries';
import directory from '../plugins/maxvideoai/openai-directory.json';

test('published plugin cohort joins post-consent actions and owned jobs, isolates roles and keeps empty buckets', async t => {
  const db = await startDisposablePostgres('openai-plugin-report');
  t.after(() => db.cleanup());
  const { pool } = db;
  await pool.query(`
    CREATE ROLE anon; CREATE ROLE authenticated; CREATE ROLE service_role; CREATE SCHEMA auth;
    CREATE TABLE auth.users(id uuid PRIMARY KEY, created_at timestamptz);
    CREATE TABLE auth.sessions(user_id uuid, oauth_client_id uuid, created_at timestamptz);
    CREATE TABLE auth.oauth_consents(user_id uuid, client_id uuid, granted_at timestamptz, revoked_at timestamptz);
    CREATE TABLE mcp_audit_events(event_type text,user_id text,oauth_client_id text,created_at timestamptz,outcome text,tool_name text,error_code text,id bigserial);
    CREATE TABLE mcp_generation_quotes(quote_id text,user_id text,oauth_client_id text,created_at timestamptz,auth_origin text,job_id text,state text,expires_at timestamptz);
    CREATE TABLE app_jobs(job_id text,user_id text,created_at timestamptz,status text,surface text);
    INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000001','2025-01-01T00:03Z'),('00000000-0000-0000-0000-000000000002','2024-01-01Z');
  `);
  await pool.query(readFileSync('supabase/auth/openai_plugin_consent_window.sql','utf8'));
  const client=directory.oauthClient.clientId;
  const from='2025-01-01T00:00Z', until='2025-01-20T00:00Z';
  await pool.query(`INSERT INTO auth.oauth_consents SELECT id,$1,'2025-01-01T00:05Z',NULL FROM auth.users`,[client]);
  const {rows:[{ consent, web, service }]} = await pool.query(`SELECT public.openai_plugin_consent_window($1,$2) AS consent,
    has_function_privilege('authenticated','public.openai_plugin_consent_window(timestamptz,timestamptz)','EXECUTE') AS web,
    has_function_privilege('service_role','public.openai_plugin_consent_window(timestamptz,timestamptz)','EXECUTE') AS service`,[from,until]);
  assert.equal(web,false); assert.equal(service,true);
  assert.equal(consent.linked,2); assert.equal(consent.withinTenMinutes,1);
  await pool.query(`INSERT INTO mcp_audit_events
    SELECT event,u.id::text,CASE WHEN tool='other-client' THEN 'elsewhere' ELSE $1 END,at::timestamptz,'success',tool,NULL
    FROM auth.users u CROSS JOIN (VALUES
      ('tool_call','get_model_details','2025-01-01T00:04Z'),
      ('connection_initialized',NULL,'2025-01-01T00:06Z'),
      ('tool_call','get_account_status','2025-01-01T00:07Z'),
      ('tool_call','other-client','2025-01-02T00:00Z')
    ) e(event,tool,at)`,[client]);
  await pool.query(`INSERT INTO mcp_audit_events SELECT 'tool_call',id::text,$1,at::timestamptz,'success','recommend_models',NULL
    FROM auth.users CROSS JOIN (VALUES ('2025-01-01T00:09Z'),('2025-01-09T00:00Z')) e(at) WHERE id::text LIKE '%1'`,[client]);
  await pool.query(`INSERT INTO mcp_generation_quotes SELECT j,id::text,$1,'2025-01-01T00:10Z','oauth',j,'accepted','2025-01-02Z'
    FROM auth.users CROSS JOIN (VALUES ('owned'),('foreign')) v(j) WHERE id::text LIKE '%1'`,[client]);
  await pool.query(`INSERT INTO app_jobs SELECT CASE WHEN id::text LIKE '%1' THEN 'owned' ELSE 'foreign' END,id::text,'2025-01-01T00:11Z','completed','video' FROM auth.users`);
  const params=[client,from,until];
  const unfilteredParams=[...params,[]];
  const cohort=(await pool.query(COHORT_SQL,[...params,JSON.stringify(consent.members),'1 day'])).rows[0].result;
  assert.deepEqual([cohort.initialized,cohort.active,cohort.quoted,cohort.submitted,cohort.ready],[2,1,1,1,1]);
  assert.equal(cohort.sessionWithoutInit,0);
  assert.equal(cohort.medianSeconds,240); assert.equal(cohort.returnedWeek,1); assert.equal(cohort.eligibleWeek,1);
  assert.deepEqual(cohort.journeys,[{path:'Connexion seule',accounts:1},{path:'Modèles',accounts:1}]);
  assert.equal(cohort.timeline.length,19); assert.equal(cohort.timeline[0].granted,2);
  assert.equal(cohort.timeline[1].granted,0);
  const activity=(await pool.query(ACTIVITY_SQL,unfilteredParams)).rows[0].result;
  assert.equal(activity.calls,6); assert.equal(activity.technical,2);
  const production=(await pool.query(PRODUCTION_SQL,unfilteredParams)).rows[0].result;
  assert.deepEqual(production.surfaces,[{surface:'video',ready:1,failed:0,pending:0,submitted:1}]);
  const laterUser = '00000000-0000-0000-0000-000000000003';
  await pool.query("INSERT INTO auth.users VALUES ($1,'2025-01-03Z')",[laterUser]);
  await pool.query("INSERT INTO auth.oauth_consents VALUES ($1,$2,'2025-01-03Z',NULL)",[laterUser,client]);
  await pool.query("INSERT INTO auth.sessions VALUES ($1,$2,'2025-01-03T01:00Z')",[laterUser,client]);
  const refreshed=(await pool.query('SELECT public.openai_plugin_consent_window($1,$2) AS value',[from,until])).rows[0].value;
  const observed=(await pool.query(COHORT_SQL,[...params,JSON.stringify(refreshed.members),'1 day'])).rows[0].result;
  assert.equal(refreshed.grants,3);
  assert.equal(observed.sessionWithoutInit,1);
  assert.equal(observed.initialized,2);

  await pool.query(`INSERT INTO mcp_audit_events (event_type,user_id,oauth_client_id,created_at,outcome,tool_name,error_code)
    SELECT 'tool_call',u,$1,at::timestamptz,outcome,tool,'REFERENCE_INVALID' FROM (VALUES
      ('a','2025-01-19T16:00Z','failure','prepare_generation'),
      ('a','2025-01-19T16:10Z','failure','prepare_generation'),
      ('a','2025-01-19T16:11Z','success','prepare_generation'),
      ('b','2025-01-19T19:00Z','failure','prepare_generation'),
      ('b','2025-01-19T19:01Z','success','list_models'),
      ('b','2025-01-19T20:00Z','success','prepare_generation'),
      ('c','2025-01-19T23:55Z','failure','recommend_models'),
      ('d','2025-01-19T23:56Z','failure','get_generation_status')) AS e(u,at,outcome,tool)`,[client]);
  const friction=(await pool.query(ACTIVITY_SQL,unfilteredParams)).rows[0].result.friction;
  assert.deepEqual(friction,{affected:3,recovered:1,unobserved:1,observing:1,repeated:1});
  await pool.query(`INSERT INTO mcp_generation_quotes VALUES
    ('prior','00000000-0000-0000-0000-000000000001',$1,'2024-12-31Z','oauth','prior','accepted','2025-01-10Z');
  `,[client]);
  await pool.query(`INSERT INTO app_jobs VALUES('prior','00000000-0000-0000-0000-000000000001','2025-01-02Z','completed','image')`);
  const delivered=(await pool.query(PRODUCTION_SQL,unfilteredParams)).rows[0].result;
  assert.deepEqual([delivered.quotes,delivered.convertedAccounts,delivered.launchAccounts,delivered.readyAccounts,delivered.repeatDays],[2,1,1,1,1]);

  const internal = '00000000-0000-0000-0000-000000000001';
  const customer = '00000000-0000-0000-0000-000000000002';
  await pool.query(`INSERT INTO mcp_audit_events (event_type,user_id,oauth_client_id,created_at,outcome,tool_name)
    VALUES ('tool_call',$2,$1,'2025-01-01T00:08Z','success','prepare_audio_generation')`,[client,customer]);
  await pool.query(`INSERT INTO mcp_generation_quotes VALUES
    ('customer-public',$2,$1,'2025-01-01T00:10Z','oauth','customer-public','accepted','2025-01-02Z'),
    ('customer-custom',$2,'other-chatgpt','2025-01-01T00:10Z','oauth','customer-custom','accepted','2025-01-02Z')`,[client,customer]);
  await pool.query(`INSERT INTO app_jobs VALUES
    ('customer-public',$1,'2025-01-01T00:11Z','completed','audio'),
    ('customer-custom',$1,'2025-01-01T00:11Z','completed','video')`,[customer]);

  const { rows: [{ filtered, legacy, canExecute }] } = await pool.query(`
    SELECT public.openai_plugin_consent_window($1,$2,$3::uuid[]) AS filtered,
           public.openai_plugin_consent_window($1,$2) AS legacy,
           has_function_privilege('authenticated','public.openai_plugin_consent_window(timestamptz,timestamptz,uuid[])','EXECUTE') AS "canExecute"
  `,[from,until,[internal]]);
  assert.equal(canExecute,false);
  assert.equal(legacy.linked,3);
  assert.equal(legacy.grants,3);
  assert.equal(legacy.newAccounts,2);
  const included=(await pool.query(
    'SELECT public.openai_plugin_consent_window($1,$2,$3::uuid[]) AS value',[from,until,[]],
  )).rows[0].value;
  assert.deepEqual(included,legacy);
  assert.equal(filtered.linked,2);
  assert.equal(filtered.grants,2);
  assert.equal(filtered.newAccounts,1);
  assert.equal(filtered.withinTenMinutes,1);

  const customerCohort=(await pool.query(COHORT_SQL,[...params,JSON.stringify(filtered.members),'1 day'])).rows[0].result;
  assert.deepEqual(
    [customerCohort.initialized,customerCohort.active,customerCohort.quoted,customerCohort.submitted,customerCohort.ready],
    [1,1,1,1,1],
  );
  const filterParams=[...params,[internal]];
  const customerActivity=(await pool.query(ACTIVITY_SQL,filterParams)).rows[0].result;
  assert.ok(customerActivity.tools.some((tool: {name: string}) => tool.name === 'prepare_audio_generation'));
  assert.deepEqual(
    customerActivity.tools.find((tool: {name: string}) => tool.name === 'recommend_models'),
    {name:'recommend_models',calls:1,accounts:1,failures:1},
  );
  const customerProduction=(await pool.query(PRODUCTION_SQL,filterParams)).rows[0].result;
  assert.equal(customerProduction.readyAccounts,1);
  assert.deepEqual(customerProduction.surfaces,[{surface:'audio',ready:1,failed:0,pending:0,submitted:1}]);
});
