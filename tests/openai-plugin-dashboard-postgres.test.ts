import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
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
    CREATE TABLE mcp_audit_events(event_type text,user_id text,oauth_client_id text,created_at timestamptz,outcome text,tool_name text,error_code text,id bigserial,engine_id text);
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
      ('tool_call','review_reference_rights','2025-01-01T00:07:10Z'),
      ('tool_call','record_reference_choice','2025-01-01T00:07:20Z'),
      ('tool_call','get_studio_export','2025-01-01T00:07:30Z'),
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
  const activity=(await pool.query(ACTIVITY_SQL,[...unfilteredParams,[]])).rows[0].result;
  assert.equal(activity.calls,12); assert.equal(activity.technical,8);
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
  const friction=(await pool.query(ACTIVITY_SQL,[...unfilteredParams,[]])).rows[0].result.friction;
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
  const customerActivity=(await pool.query(ACTIVITY_SQL,[...filterParams,[internal]])).rows[0].result;
  assert.ok(customerActivity.tools.some((tool: {name: string}) => tool.name === 'prepare_audio_generation'));
  assert.deepEqual(
    customerActivity.tools.find((tool: {name: string}) => tool.name === 'recommend_models'),
    {name:'recommend_models',calls:1,accounts:1,failures:1},
  );
  const customerProduction=(await pool.query(PRODUCTION_SQL,filterParams)).rows[0].result;
  assert.equal(customerProduction.readyAccounts,1);
  assert.deepEqual(customerProduction.surfaces,[{surface:'audio',ready:1,failed:0,pending:0,submitted:1}]);
});


test('a post-consent authenticated call proves connection without initialize and preserves its quote', async t => {
  const db = await startDisposablePostgres('mcp-observed');
  t.after(() => db.cleanup());
  const { pool } = db;
  const client = directory.oauthClient.clientId;
  const since = '2026-12-08T10:00Z';
  const members = ['creator', 'failed', 'discovery', 'session-only'].map(id => ({
    key: createHash('sha256').update(id).digest('hex'),
    since,
    session_seen: id === 'creator' || id === 'session-only',
  }));
  await pool.query(`
    CREATE TABLE mcp_audit_events(event_type text,user_id text,oauth_client_id text,created_at timestamptz,outcome text,tool_name text);
    CREATE TABLE mcp_generation_quotes(quote_id text,user_id text,oauth_client_id text,created_at timestamptz,auth_origin text,job_id text);
    CREATE TABLE app_jobs(job_id text,user_id text,created_at timestamptz,status text);
  `);
  await pool.query(`
    INSERT INTO mcp_audit_events VALUES
      ('tool_call','creator',$1,'2026-12-08T10:15:00Z','success','prepare_generation'),
      ('tool_call','failed',$1,'2026-12-08T10:08:00Z','failure','import_reference_files'),
      ('tool_discovery','discovery',$1,'2026-12-08T10:02:00Z','success',NULL),
      ('tool_call','discovery',$1,'2026-12-08T10:04:00Z','success','get_account_status'),
      ('tool_call','session-only',$1,'2026-12-08T09:59:59Z','success','get_model_details'),
      ('tool_call','session-only','another-client','2026-12-08T10:06:00Z','success','get_model_details')
  `, [client]);
  await pool.query(`INSERT INTO mcp_generation_quotes VALUES
    ('prepared','creator',$1,'2026-12-08T10:14:59Z','oauth',NULL)`, [client]);
  const { rows: [{ result }] } = await pool.query(COHORT_SQL, [
    client, '2026-12-08T09:00Z', '2026-12-09T09:00Z', JSON.stringify(members), '2 hours',
  ]);
  assert.equal(result.active, 1, 'a successful useful call must count even without an initialize event');
  assert.equal(result.connected, 3);
  assert.equal(result.initialized, 0);
  assert.equal(result.sessionWithoutConnection, 1);
  assert.equal(result.quoted, 1, 'a quote can be written just before its own tool success is logged');
  assert.equal(result.timeline[0].active, 1);
  assert.deepEqual(result.journeys, [
    { path: 'Connexion seule', accounts: 2 },
    { path: 'Autorisation seule', accounts: 1 },
    { path: 'Génération', accounts: 1 },
  ]);
});


test('zero-credit continuation follows the first signal per account and excludes status reads and internal traffic', async t => {
  const db = await startDisposablePostgres('mcp-zero');
  t.after(() => db.cleanup());
  const { pool } = db;
  await pool.query(`
    CREATE TABLE mcp_audit_events(id bigserial, event_type text, user_id text, oauth_client_id text,
      created_at timestamptz, outcome text, tool_name text, error_code text, engine_id text);
    INSERT INTO mcp_audit_events(event_type,user_id,oauth_client_id,created_at,outcome,tool_name,error_code)
    SELECT 'tool_call', customer, client, at::timestamptz, outcome, tool, error
    FROM (VALUES
      ('continued','directory','2026-12-09T08:01Z','failure','prepare_generation','ZERO_CREDIT_BALANCE'),
      ('continued','directory','2026-12-09T08:20Z','success','recommend_models',NULL),
      ('continued','directory','2026-12-09T09:30Z','failure','prepare_generation','ZERO_CREDIT_BALANCE'),
      ('inactive','directory','2026-12-09T08:01Z','failure','prepare_audio_generation','ZERO_CREDIT_BALANCE'),
      ('inactive','directory','2026-12-09T08:20Z','success','get_account_status',NULL),
      ('inactive','directory','2026-12-09T08:20Z','success','get_generation_status',NULL),
      ('inactive','directory','2026-12-09T08:21Z','success','review_reference_rights',NULL),
      ('inactive','directory','2026-12-09T08:22Z','success','record_reference_choice',NULL),
      ('inactive','directory','2026-12-09T08:23Z','success','get_studio_export',NULL),
      ('inactive','elsewhere','2026-12-09T08:20Z','success','recommend_models',NULL),
      ('inactive','directory','2026-12-09T08:32Z','success','recommend_models',NULL),
      ('observing','directory','2026-12-09T09:59Z','failure','prepare_generation','ZERO_CREDIT_BALANCE'),
      ('existing-failure','directory','2026-12-09T08:10Z','failure','confirm_generation','INSUFFICIENT_FUNDS'),
      ('internal','directory','2026-12-09T08:01Z','failure','prepare_generation','ZERO_CREDIT_BALANCE'),
      ('other','elsewhere','2026-12-09T08:01Z','failure','prepare_generation','ZERO_CREDIT_BALANCE')
    ) v(customer,client,at,outcome,tool,error)
  `);
  const {rows:[{result}]} = await pool.query(ACTIVITY_SQL, ['directory','2026-12-09T08:00Z','2026-12-09T10:00Z',['internal'],['internal']]);
  assert.deepEqual(result.zeroBalance, { affected:3, resumed:1, unobserved:1, observing:1 });
  assert.equal(result.friction.affected, 1);
  assert.equal(result.technical, 5);
  assert.equal(result.tools.find((t: {name:string}) => t.name === 'review_reference_rights').calls, 1);
});

test('the first transfer and preparation use the preceding successful check, scoped to user, client, report window and 30 minutes', async t => {
  const db = await startDisposablePostgres('mcp-prerequisites');
  t.after(() => db.cleanup());
  await db.pool.query(`
    CREATE TABLE mcp_audit_events(id bigserial, event_type text, user_id text, oauth_client_id text,
      created_at timestamptz, outcome text, tool_name text, error_code text, engine_id text);
    INSERT INTO mcp_audit_events(event_type,user_id,oauth_client_id,created_at,outcome,tool_name,error_code)
    SELECT 'tool_call', customer, client, at::timestamptz, outcome, tool, error FROM (VALUES
      ('first','dir','2026-12-10T09:00Z','success','review_reference_rights',NULL),
      ('first','dir','2026-12-10T09:30Z','success','import_reference_files',NULL),
      ('first','dir','2026-12-10T09:30Z','success','get_account_status',NULL),
      ('first','dir','2026-12-10T09:30Z','success','prepare_audio_generation',NULL),
      ('first','dir','2026-12-10T09:31Z','failure','prepare_generation','ZERO_CREDIT_BALANCE'),
      ('second','dir','2026-12-10T09:05Z','failure','review_reference_rights','INTERNAL_ERROR'),
      ('second','dir','2026-12-10T09:06Z','failure','create_reference_upload_link','REFERENCE_RIGHTS_REQUIRED'),
      ('second','dir','2026-12-10T09:06Z','success','review_reference_rights',NULL),
      ('second','dir','2026-12-10T09:07Z','success','import_reference_files',NULL),
      ('second','other','2026-12-10T09:07Z','success','get_account_status',NULL),
      ('second','dir','2026-12-10T09:08Z','failure','prepare_generation','ZERO_CREDIT_BALANCE'),
      ('third','dir','2026-12-10T08:59Z','success','review_reference_rights',NULL),
      ('third','dir','2026-12-10T09:01Z','failure','import_reference_files','PARAMETER_INVALID'),
      ('third','dir','2026-12-10T09:02Z','success','get_account_status',NULL),
      ('third','dir','2026-12-10T09:32:01Z','failure','prepare_audio_generation','PARAMETER_INVALID'),
      ('internal','dir','2026-12-10T09:01Z','success','import_reference_files',NULL),
      ('other','other','2026-12-10T09:02Z','success','prepare_generation',NULL)
    ) v(customer,client,at,outcome,tool,error)`);
  const read = async (client: string) => (await db.pool.query(ACTIVITY_SQL,
    [client, '2026-12-10T09:00Z', '2026-12-10T10:00Z', ['internal'], ['internal']])).rows[0].result.firstSteps;
  assert.deepEqual(await read('dir'), [
    { step: 'references', accounts: 3, checked: 1, succeeded: 1, blocked: 1, other: 1 },
    { step: 'preparation', accounts: 3, checked: 1, succeeded: 1, blocked: 1, other: 1 },
  ]);
  assert.deepEqual(await read('absent'), []);
  await db.pool.query("DELETE FROM mcp_audit_events WHERE tool_name = 'review_reference_rights'");
  assert.equal((await read('dir'))[0].checked, null, 'Historical gaps in permission logs are different from observed zero checks');
});

test('closed UTC day reconciles both scopes, ignores other clients and reads the old schema before migration', async t => {
  const db = await startDisposablePostgres('plugin-error-detail');
  t.after(() => db.cleanup());
  const {pool} = db;
  await pool.query(`
    CREATE TABLE mcp_audit_events(event_type text,user_id text,oauth_client_id text,created_at timestamptz,outcome text,tool_name text,error_code text,id bigserial,engine_id text);
    INSERT INTO mcp_audit_events VALUES
      ('tool_call','staff','published','2026-12-26T00:00Z','failure','compare_generation_prices','PARAMETER_INVALID'),
      ('tool_call','person','published','2026-12-26T23:59Z','failure','prepare_audio_generation','PARAMETER_INVALID'),
      ('tool_call','person','published','2026-12-27T00:00Z','failure','prepare_audio_generation','PARAMETER_INVALID'),
      ('tool_call','person','published','2026-12-26T23:59:30Z','success','prepare_audio_generation',NULL),
      ('tool_call','other','unrelated','2026-12-26T23:00Z','failure','prepare_audio_generation','PARAMETER_INVALID');
  `);
  const read = async (except:string[]) => (await pool.query(ACTIVITY_SQL,
    ['published','2026-12-26T00:00Z','2026-12-27T00:00Z',except,['staff']])).rows[0].result;
  await pool.query("UPDATE mcp_audit_events SET engine_id='happywan' WHERE id=1");
  const before = await read([]);
  assert.equal(before.failureDetails[0].model,'happywan');
  assert.deepEqual([before.calls,before.failures,before.internalCalls,before.internalFailures],[3,2,1,1]);
  assert.deepEqual(before.failureDetails.map((r:{diagnostic:string|null})=>r.diagnostic),[null,null]);
  const migration = readFileSync('neon/migrations/117_mcp_failure_diagnostic.sql','utf8');
  await pool.query(migration);
  await pool.query(migration);
  await assert.rejects(pool.query("UPDATE mcp_audit_events SET diagnostic_code='arbitrary value' WHERE id=2"), {code:'23514'});
  await assert.rejects(pool.query("UPDATE mcp_audit_events SET diagnostic_code='duration' WHERE id=4"), {code:'23514'});
  await pool.query("UPDATE mcp_audit_events SET diagnostic_code='audio_mood' WHERE id=2");
  const after = await read(['staff']);
  assert.deepEqual([after.calls,after.failures,after.internalCalls,after.internalFailures],[2,1,0,0]);
  assert.equal(after.friction.recovered,1);
  assert.equal(new Date(after.failureDetails[0].lastAt).toISOString(),'2026-12-26T23:59:00.000Z');
  assert.deepEqual(after.failureDetails,[{tool:'prepare_audio_generation',code:'PARAMETER_INVALID',diagnostic:'audio_mood',internal:false,calls:1,accounts:1,model:null,lastAt:after.failureDetails[0].lastAt}]);
  assert.equal((await read([])).failureDetails[0].internal,true);
  assert.doesNotMatch(JSON.stringify(after),/staff|person/);
});

test('a failed audio call writes once on the legacy schema and records the reviewed reason after migration', async t => {
  const {recordMcpEvent} = await import('../frontend/src/server/agent-api/audit-events');
  const db = await startDisposablePostgres('plugin-audit-migration');
  t.after(() => db.cleanup());
  const {pool} = db;
  for (const migration of ['29_mcp_audit_events','41_mcp_client_family']) {
    await pool.query(readFileSync('neon/migrations/'+migration+'.sql','utf8'));
  }
  const deps = {
    ensureSchema:async()=>undefined,
    executor:{ async query<T>(sql:string,params?:readonly unknown[]) {
      return (await pool.query(sql,[...(params??[])])).rows as T[];
    } },
  };
  const ids:string[]=[];
  const save = () => recordMcpEvent({
    eventType:'tool_call',oauthClientId:'published',userId:'owner',tool:'prepare_audio_generation',
    engineId:null,surface:null,outcome:'failure',errorCode:'PARAMETER_INVALID',diagnosticCode:'duration',
  },deps,id=>ids.push(id));
  assert.equal(await save(),true);
  await pool.query(readFileSync('neon/migrations/117_mcp_failure_diagnostic.sql','utf8'));
  assert.equal(await save(),true);
  const rows=(await pool.query('SELECT id::text,diagnostic_code FROM mcp_audit_events ORDER BY id')).rows;
  assert.deepEqual(rows,[{id:'1',diagnostic_code:null},{id:'2',diagnostic_code:'duration'}]);
  assert.deepEqual(ids,['1','2']);
});
