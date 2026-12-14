import assert from 'node:assert/strict';
import test from 'node:test';
import { ADMIN_EXCLUDED_USER_IDS } from '../frontend/lib/admin/exclusions';
import { getDb } from '../frontend/src/lib/db';
import { assistantReviewFilter } from '../frontend/server/admin-assistant-review/contracts';
import { loadMiloMetrics } from '../frontend/server/admin-assistant-review/milo-metrics';
import { MILO_ASTRA, MILO_ASTRA_STANDARD, MILO_ASTRA_MAX } from '../frontend/src/lib/studio/assistance-contract';
import { loadMiloCosts } from '../frontend/server/admin-assistant-review/milo-costs';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('Milo counts retained requests, distinct accounts, linked Studio jobs and independently settled costs', async t => {
  const pg = await startDisposablePostgres('milo-stats');
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = pg.databaseUrl;
  t.after(async () => {
    await getDb().end();
    if (previous === undefined) delete process.env.DATABASE_URL;
    else process.env.DATABASE_URL = previous;
    await pg.cleanup();
  });
  const now = new Date('2026-10-28T15:00:00Z');
  const read = () => loadMiloMetrics('7d', now);
  assert.equal(assistantReviewFilter.safeParse({ miloRange: '365d' }).success, false);
  assert.equal(assistantReviewFilter.safeParse({ miloRange: '7d' }).success, true);
  assert.equal((await read()).status, 'unavailable');
  await pg.pool.query(`
    CREATE TABLE prompt_assistance_sessions(user_id text,id text);
    CREATE TABLE prompt_assistance_requests(user_id text,session_id text,request_id text,created_at timestamptz,state text,error text,reply_json jsonb);
    CREATE TABLE studio_projects(user_id text,id text,deleted_at timestamptz);
    CREATE TABLE studio_image_turns(user_id text,project_id text,request_id text,created_at timestamptz,state text,draft_json jsonb,quote_id text);
    CREATE TABLE admin_assistant_review_annotations(id int,source text,user_id text,scope_id text,request_id text,created_at timestamptz,verdict text);
    CREATE TABLE app_jobs(user_id text,job_id text,created_at timestamptz,status text,settings_snapshot jsonb);
  `);
  const empty = await read();
  assert.equal(empty.from, '2026-10-21T22:00:00.000Z', 'Madrid midnight before daylight saving ends');
  assert.equal(empty.status, 'available');
  if (empty.status !== 'available') throw new Error('Empty data must be readable');
  assert.equal(empty.total.accounts, 0);
  assert.equal(empty.total.activeCreators, 0);
  assert.equal(empty.studioJobs, null);
  assert.equal(empty.costs, null);
  await pg.pool.query(`
    INSERT INTO prompt_assistance_sessions VALUES ('creator-one','chat'),('reader','chat');
    INSERT INTO prompt_assistance_requests VALUES
      ('creator-one','chat','r1','2026-10-21 22:00Z','complete',NULL,'{"text":"private-proposal"}'),
      ('reader','chat','r2','2026-10-23 13:30Z','failed','SPENDING_LIMIT_EXCEEDED',NULL),
      ('reader','chat','r3','2026-10-23 15:30Z','unknown',NULL,NULL),
      ('reader','chat','r4','2026-10-21 21:59Z','complete',NULL,NULL),
      ('reader','chat','r5','2026-10-28 15:00Z','complete',NULL,NULL),
      ('different-owner','chat','r1','2026-10-23 13:30Z','complete',NULL,NULL);
    INSERT INTO studio_projects VALUES ('creator-one','film',NULL), ('reader','deleted',now());
    INSERT INTO studio_image_turns VALUES
      ('creator-one','film','r1','2026-10-22 22:01Z','ready','{"continuation":{"reason":"output_limit"}}',NULL),
      ('creator-one','film','r2','2026-10-23 11:10Z','ready','{"continuation":null}','quote-1'),
      ('creator-one','film','r3','2026-10-23 12:10Z','ready','{}','quote-2'),
      ('creator-one','film','r4','2026-10-23 13:10Z','failed','{}','foreign'),
      ('creator-one','film','r5','2026-10-23 14:10Z','thinking',NULL,NULL),
      ('reader','deleted','r1','2026-10-23 12:00Z','ready',NULL,'deleted'),
      ('different-owner','film','r1','2026-10-23 11:10Z','ready',NULL,NULL);
    INSERT INTO app_jobs VALUES
      ('creator-one','first-job','2026-10-23 10:00Z','completed','{}'),
      ('creator-one','second-job','2026-10-23 10:00Z','completed',NULL),
      ('creator-two','other-job','2026-10-23 10:00Z','completed','{}'),
      ('reader','imported','2026-10-23 10:00Z','completed','{"origin":"external_fal_import"}'),
      ('reader','failed','2026-10-23 10:00Z','failed',NULL);
    INSERT INTO admin_assistant_review_annotations VALUES
      (1,'composer','creator-one','chat','r1',now(),'needs_work'),
      (2,'composer','creator-one','chat','r1',now(),'useful'),
      (3,'studio','creator-one','film','r1',now(),'needs_work'),
      (4,'studio','reader','film','r1',now(),'useful');
    CREATE TABLE mcp_generation_quotes(quote_id text,user_id text,studio_project_id text,auth_origin text,job_id text);
    INSERT INTO mcp_generation_quotes VALUES
      ('quote-1','creator-one','film','studio-session','first-job'),
      ('quote-2','creator-one','film','studio-session','first-job'),
      ('foreign','creator-one','film','oauth','second-job'),
      ('foreign','creator-one','another-film','studio-session','second-job'),
      ('foreign','creator-two','film','studio-session','other-job');
    CREATE TABLE studio_assistance_calls(user_id text,created_at timestamptz,model text,state text,provider_min_nano_usd bigint,provider_max_nano_usd bigint,mode text,tariff_version text);
    INSERT INTO studio_assistance_calls VALUES
      ('creator-one','2026-10-23 10:00Z','gpt-6.1-sol','settled',1000000000,1500000000),
      ('reader','2026-10-23 10:00Z','gpt-6-luna','unknown',1000000000,1000000000),
      ('reader','2026-10-23 10:00Z','gpt-6.1-terra','settled',NULL,NULL),
      ('reader','2026-10-23 10:00Z','gpt-6-luna','settled',50000000,50000000);
  `);
  const excluded = [ADMIN_EXCLUDED_USER_IDS[0]];
  await pg.pool.query("INSERT INTO prompt_assistance_sessions VALUES ($1,'chat')", excluded);
  await pg.pool.query("INSERT INTO prompt_assistance_requests VALUES ($1,'chat','r1','2026-10-24 13:00Z','complete',NULL,NULL)", excluded);
  await pg.pool.query("INSERT INTO app_jobs VALUES ($1,'admin-job','2026-10-24 13:00Z','completed','{}')", excluded);
  await pg.pool.query("INSERT INTO studio_assistance_calls VALUES ($1,'2026-10-24 13:00Z','gpt-6.1-sol','settled',1000000000,1000000000)", excluded);
  const metrics = await read();
  assert.equal(metrics.status, 'available');
  if (metrics.status !== 'available') throw new Error('Missing metrics');
  assert.deepEqual(metrics.total, {
    source: 'all', accounts: 2, activeCreators: 2, creatorsUsingMilo: 1, repeatAccounts: 1,
    largestAccountRequests: 6, requests: 8, complete: 3, partial: 1, failed: 2, spendingLimits: 1,
    proposals: 1, useful: 1, needsWork: 1,
  });
  assert.equal(metrics.composer.requests, 3);
  assert.equal(metrics.studio.accounts, 1);
  assert.equal(metrics.studio.repeatAccounts, 0, 'Both UTC dates are on one Madrid day');
  assert.deepEqual(metrics.studioJobs, { linked: 1, completed: 1, accounts: 1 });
  assert.deepEqual(metrics.costs?.total, { level: 'Total', priced: 2, unpriced: 2, minUsd: 1.05, maxUsd: 1.55 });
  assert.deepEqual(metrics.costs?.levels.map(level => level.level), ['Lite','Standard','Max']);
  assert.equal(metrics.costs?.workspaces,null,'Missing refund accounting is not zero consumption');
  await pg.pool.query(`
    ALTER TABLE studio_assistance_calls ADD COLUMN id serial, ADD COLUMN project_id text, ADD COLUMN usage_facts jsonb;
    UPDATE studio_assistance_calls SET project_id='composer:chat',usage_facts='{"inputTokens":500,"cachedTokens":100}'
      WHERE user_id='creator-one';
    CREATE TABLE studio_assistance_credit_lots(id text, user_id text, kind text);
    CREATE TABLE studio_assistance_credit_allocations(call_id integer, lot_id text, charged_credits integer);
    CREATE TABLE studio_assistance_output_refund_allocations(call_id integer, lot_id text, refund_credits integer);
    INSERT INTO studio_assistance_credit_lots VALUES
      ('base','creator-one','included'), ('gift','creator-one','launch'), ('pack','creator-one','purchased'), ('other','reader','purchased');
    INSERT INTO studio_assistance_credit_allocations
      SELECT id, lot, amount FROM studio_assistance_calls CROSS JOIN
        (VALUES ('base',100), ('gift',50), ('pack',700), ('other',900)) AS charges(lot,amount) WHERE user_id='creator-one';
    INSERT INTO studio_assistance_output_refund_allocations
      SELECT id,'pack',200 FROM studio_assistance_calls WHERE user_id='creator-one';
  `);
  const balances = await loadMiloCosts(metrics.from,metrics.to);
  assert.deepEqual(balances?.workspaces,[
    {workspace:'Create',minUsd:1,maxUsd:1.5,included:150,purchased:500,input:500,cached:100},
    {workspace:'Studio',minUsd:0.05,maxUsd:0.05,included:0,purchased:0,input:0,cached:0},
  ]);
  assert.doesNotMatch(JSON.stringify(metrics), /creator-one|reader|private-proposal|first-job|quote-1/);
  const longer = await loadMiloMetrics('30d', now);
  assert.ok(longer.status === 'available' && longer.total.requests === 9);
  await pg.pool.query(`INSERT INTO studio_assistance_calls VALUES
    ('reader','2026-12-01 10:00Z','gpt-6.1-terra','settled',1,1,'sponsored_luna',NULL),
    ('reader','2026-12-01 10:00Z',$1,'settled',2,2,'included_sol',$2),
    ('reader','2026-12-01 10:00Z',$1,'settled',3,3,'paid_sol',$3)`,
    [MILO_ASTRA,MILO_ASTRA_STANDARD.version,MILO_ASTRA_MAX.version]);
  const costs=await loadMiloCosts('2026-12-01 00:00Z','2026-12-02 00:00Z');
  assert.deepEqual(costs?.levels.map(row=>[row.level,row.priced,row.maxUsd]),[['Lite',1,1e-9],['Standard',1,2e-9],['Max',1,3e-9]]);
  await pg.pool.query('DROP TABLE admin_assistant_review_annotations');
  assert.equal((await read()).status, 'unavailable', 'Missing review data is not zero feedback');
});
