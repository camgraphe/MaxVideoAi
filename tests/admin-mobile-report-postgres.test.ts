import assert from 'node:assert/strict';
import test from 'node:test';
import { startDisposablePostgres } from './helpers/disposable-postgres';
import { ADMIN_EXCLUDED_USER_IDS } from '../frontend/lib/admin/exclusions';
import { loadAdminMobileReport, MOBILE_REPORT_SQL, type MobileSelection } from '../frontend/server/admin-mobile-report';

test('mobile reporting trusts only scoped claims, keeps unknown OS separate and excludes private data', async t => {
  const db = await startDisposablePostgres('mobile-admin');
  t.after(() => db.cleanup());
  const executor = {
    async query<T>(sql:string,params?:ReadonlyArray<unknown>):Promise<T[]> {
      return (await db.pool.query(sql,params ? [...params]:[])).rows as T[];
    },
  };
  const selection:MobileSelection = {
    from:new Date('2026-11-01T10:00:00Z'),to:new Date('2026-11-02T10:00:00Z'),
    excludeAdmin:true,platform:'all',
  };
  const load = (patch:Partial<MobileSelection>={}) => loadAdminMobileReport({...selection,...patch},executor,true);
  assert.equal((await load()).unavailable,'schema');
  assert.equal((await loadAdminMobileReport(selection,executor,false)).unavailable,'storage');
  assert.doesNotMatch(MOBILE_REPORT_SQL,/request_json|video_url|audio_url|email|prompt|token|payment|UPDATE |INSERT |DELETE /i);
  await db.pool.query(`
    CREATE TABLE mcp_generation_quotes(user_id text, job_id text, auth_origin text, confirmation_platform text, claimed_at timestamptz);
    CREATE TABLE app_jobs(user_id text, job_id text, engine_label text, surface text, status text);
    INSERT INTO mcp_generation_quotes VALUES
      ('privateUser','a','mobile-session','android','2026-11-01T10:00Z'),
      ('privateUser','a','mobile-session','android','2026-11-01T10:01Z'),
      ('privateUser','b','studio-session','ios','2026-11-01T11:00Z'),
      ('secondUser','c','mobile-session',NULL,'2026-11-01T11:01Z'),
      ('secondUser','d','studio-session',NULL,'2026-11-01T11:02Z'),
      ('secondUser','e','oauth',NULL,'2026-11-01T11:02Z'),
      ('secondUser','f','mobile-session','ios','2026-11-02T10:00Z'),
      ('secondUser','other-owner','mobile-session','ios','2026-11-01T10:03Z'),
      ('secondUser','unclaimed','mobile-session',NULL,NULL),
      ('thirdUser','cancel','mobile-session','ios','2026-11-02T09:00Z');
    INSERT INTO app_jobs VALUES
      ('privateUser','a','model 1','video','completed'),
      ('privateUser','b','model 2','audio','failed'),
      ('secondUser','c','model 1','image','pending'),
      ('secondUser','d','web','image','completed'),
      ('secondUser','e','plugin','image','completed'),
      ('secondUser','f','model 3','video','completed'),
      ('foreign','other-owner','private-model','audio','completed'),
      ('thirdUser','cancel','model 2','video','cancelled')`);
  await db.pool.query("INSERT INTO mcp_generation_quotes VALUES ($1,'admin','mobile-session','ios','2026-11-01T10:40Z')",[ADMIN_EXCLUDED_USER_IDS[0]]);
  const {report} = await load();
  assert.ok(report);
  assert.deepEqual(report.totals,{accounts:3,submitted:5,ready:1,failed:1,cancelled:1,pending:1,missing:1});
  assert.equal(report.recent.length,4);
  assert.equal(report.trend.length,24);
  assert.equal(report.trend[0].submitted,2);
  assert.equal(report.trend[1].submitted,2);
  assert.equal(report.trend[23].cancelled,1);
  assert.equal(report.trend.reduce((sum,row)=>sum+row.submitted,0),report.totals.submitted);
  assert.equal(report.media.find(row=>row.name==='audio')?.failed,1);
  assert.equal(report.origins.find(row=>row.name==='studio')?.submitted,1);
  assert.doesNotMatch(JSON.stringify(report),/privateUser|foreign|other-owner|private-model|secondUser/);
  assert.equal((await load({platform:'unknown'})).report?.totals.submitted,1);
  assert.equal((await load({excludeAdmin:false})).report?.totals.submitted,6);
  assert.equal((await load({platform:'android'})).report?.totals.ready,1);
  const empty = await load({from:new Date('2026-11-03T10:00:00Z'),to:new Date('2026-11-10T10:00:00Z')});
  assert.equal(empty.report?.totals.submitted,0);
  assert.equal(empty.report?.trend.length,7);
});
