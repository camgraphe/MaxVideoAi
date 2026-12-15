import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ADMIN_EXCLUDED_USER_IDS } from '../frontend/lib/admin/exclusions';
import { routingFilters } from '../frontend/app/(core)/admin/routing/_lib/routing-filters';
import { loadRoutingPage } from '../frontend/app/(core)/admin/routing/_lib/routing-data';
import { RoutingHistory } from '../frontend/app/(core)/admin/routing/_components/RoutingHistory';
import { startDisposablePostgres } from './helpers/disposable-postgres';

Object.assign(globalThis, { React });

test('recent routes retain a recovered failure, its reference link requests and an untouched fallback with no observations', async t => {
  const pg = await startDisposablePostgres('routing-link-diagnostics');
  t.after(() => pg.cleanup());
  const execute = async <T>(sql: string, args?: readonly unknown[]): Promise<T[]> => (await pg.pool.query(sql, args && [...args])).rows;
  await execute(`CREATE TABLE app_jobs (
    message text, user_id text, settings_snapshot jsonb,
    id bigserial PRIMARY KEY, job_id text, engine_id text, surface text, provider text, status text, created_at timestamptz DEFAULT now()
  )`);
  await execute(readFileSync('neon/migrations/21_provider_attempts.sql', 'utf8'));
  await execute(`INSERT INTO app_jobs (job_id, engine_id, surface, provider, status) VALUES
    ('job-1','wan-3-prime','video','alibaba_model_studio','completed'), ('job-2','wan-3','video','fal','failed')`);
  const hit = { reference: 1, method: 'HEAD', range: false, status: 307, observedAt: '2026-11-29T15:30:00Z' };
  const snapshot = { wanMediaDelivery: 'signed_redirect', wanMediaLinkCount: 2, prompt: 'private-prompt',
    wanMediaAccess: [hit, { ...hit, reference: 2, method: 'GET', range: true, url: 'private-url' },
      { ...hit, method: 'private-method' }] };
  await execute(`INSERT INTO provider_attempts(job_id,attempt_index,provider,status,error_code,error_class,request_snapshot)
    VALUES (1,1,'videorouter','failed','reference_download_failed','provider_terminal_failure',$1),
      (1,2,'alibaba_model_studio','completed',null,null,$2), (2,1,'fal','failed','private-code','private-class',null)`,
  [JSON.stringify(snapshot), JSON.stringify({ wanMediaDelivery: 'signed_redirect', wanMediaLinkCount: 1 })]);
  await execute('UPDATE provider_attempts SET fallback_to_attempt_id = 2 WHERE id = 1');

  await execute(`INSERT INTO app_jobs (job_id, engine_id, surface, provider, status, message) VALUES
    ('no-attempt', 'happywan', 'video', 'fal', 'failed', 'This request was blocked by safety checks. private-detail'),
    ('sand', 'magi-2', 'video', 'sand_ai_direct', 'failed', 'MAGI-2 could not complete this generation.');
    INSERT INTO provider_attempts(job_id,attempt_index,provider,status,error_code)
      VALUES (4,1,'sand_ai_direct','failed','content_policy_violation')`);
  const {jobs:rows} = await loadRoutingPage(execute);
  assert.match(rows.find(row => row.job_id === 'no-attempt')!.failureReason!, /sans préciser quel élément/);
  const job = rows.find(row => row.job_id === 'job-1')!;
  assert.equal(job.status, 'completed');
  assert.equal(job.attempts[0].fallbackStatus, 'completed');
  assert.equal(job.attempts[0].mediaAccess.length, 2);
  assert.equal(job.attempts[1].reason, null);
  const html = rows.map(job=>renderToStaticMarkup(React.createElement(RoutingHistory,{job}))).join('');
  assert.match(html, /sans indication de l’élément concerné/);
  assert.match(html, /sans préciser quel élément/);
  assert.match(html, /L’hôte n’a pas pu télécharger une image de référence/);
  assert.match(html, /Livraison récupérée par Alibaba Model Studio/);
  assert.match(html, /1 lien temporaire pour les redirections signées/);
  assert.match(html, /0 requêtes/);
  assert.match(html, /Référence 1 · HEAD · HTTP 307/);
  assert.match(html, /Référence 2 · GET avec Range · HTTP 307/);
  assert.match(html, /Redirection vers le stockage/);
  assert.match(html, /ne confirme pas le téléchargement complet. Vérifiez les journaux du stockage/);
  assert.match(html, /Aucun motif précis enregistré/);
  assert.doesNotMatch(JSON.stringify(rows) + html, /private-|error_code|wanMedia/);

  await execute(`UPDATE app_jobs SET user_id=$1 WHERE job_id='job-2'`,[ADMIN_EXCLUDED_USER_IDS[0]]);
  const search = (params:Record<string,string>)=>loadRoutingPage(execute, routingFilters(params));
  for (const filters of [{status:'fallback'},{status:'recovered'},{q:'VIDEORouter'},{scope:'tracked'}] as Record<string,string>[]) {
    assert.deepEqual((await search(filters)).jobs.map(row=>row.job_id),['job-1']);
  }
  assert.equal((await search({status:'failed',engine:'wan-3',internal:'1'})).jobs.length,1);
  assert.equal((await search({scope:'tracked',internal:'1'})).jobs.length,2);
  assert.equal((await search({q:'%'})).jobs.length,0);
  assert.equal((await search({q:'private'})).jobs.length,0);
  await assert.rejects(search({from:'2026-02-31'}),RangeError);

  await execute(`INSERT INTO app_jobs (job_id, engine_id, surface, provider, status, created_at)
    SELECT 'many-'||g, 'kling-v4', 'video', 'fal', 'completed',
      '2026-10-25 23:59:59.89922+00'::timestamptz + interval '1 microsecond' * (g%7)
      FROM generate_series(1,211) g;
    INSERT INTO app_jobs (job_id,engine_id,surface,created_at)
      VALUES ('too-late','kling-v4','video','2026-10-26Z'), ('not-video','kling-v4','image','2026-10-25Z')`);
  const scope={engine:'kling-v4',from:'2026-10-25',to:'2026-10-25'};
  const one=await search(scope);
  const two=await search({...scope,cursor:one.next!});
  const three=await search({...scope,cursor:two.next!});
  assert.equal(one.previous,null);
  assert.equal(three.next,null);
  assert.equal(one.jobs.length,100);
  assert.equal(three.jobs.length,11);
  assert.equal(new Set([...one.jobs,...two.jobs,...three.jobs].map(job=>job.job_id)).size,211);
  assert.deepEqual((await search({...scope,cursor:two.previous!})).jobs,one.jobs);
  assert.deepEqual((await search({...scope,cursor:'invalid'})).jobs,one.jobs);
});
