import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { loadRecentRoutingJobs } from '../frontend/app/(core)/admin/routing/_lib/routing-data';
import { RoutingHistory } from '../frontend/app/(core)/admin/routing/_components/RoutingHistory';
import { startDisposablePostgres } from './helpers/disposable-postgres';

Object.assign(globalThis, { React });

test('recent routes retain a recovered failure, its reference link requests and an untouched fallback with no observations', async t => {
  const pg = await startDisposablePostgres('routing-link-diagnostics');
  t.after(() => pg.cleanup());
  const execute = async <T>(sql: string, args?: readonly unknown[]): Promise<T[]> => (await pg.pool.query(sql, args && [...args])).rows;
  await execute(`CREATE TABLE app_jobs (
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

  const rows = await loadRecentRoutingJobs(execute);
  const job = rows.find(row => row.job_id === 'job-1')!;
  assert.equal(job.status, 'completed');
  assert.equal(job.attempts[0].fallbackStatus, 'completed');
  assert.equal(job.attempts[0].mediaAccess.length, 2);
  assert.equal(job.attempts[1].reason, null);
  const html = renderToStaticMarkup(React.createElement(RoutingHistory, { jobs: rows }));
  assert.match(html, /The host could not download a reference image/);
  assert.match(html, /Recovered by Alibaba Model Studio/);
  assert.match(html, /1 temporary link prepared/);
  assert.match(html, /0 recorded requests/);
  assert.match(html, /Reference 1 · HEAD · HTTP 307/);
  assert.match(html, /Reference 2 · GET with Range · HTTP 307/);
  assert.match(html, /Storage redirect issued/);
  assert.match(html, /completed download requires separate storage evidence/);
  assert.match(html, /No specific failure reason was recorded/);
  assert.doesNotMatch(JSON.stringify(rows) + html, /private-|error_code|wanMedia/);
});
