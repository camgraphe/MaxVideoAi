import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { getDb } from '../frontend/src/lib/db';
import { fetchRecentJobAudits } from '../frontend/server/admin-job-audit/runner';
import { fetchTransactionReceipt } from '../frontend/server/admin-transactions/history';
import { getGenerationStatus, mapGenerationStatusRecordToWeb, readOwnedGenerationRecord } from '../frontend/src/server/generations/generation-status';
import { listRecentGenerations } from '../frontend/src/server/generations/recent-generations';
import { getVideoFailureCodeFromSettingsSnapshot } from '../frontend/lib/video-failure-codes';
import { withLegacyGenerationFailures } from '../frontend/server/legacy-generation-failures';
import { createPaidGenerationTestSchema, startDisposablePostgres } from './helpers/disposable-postgres';

const generic = 'MAGI-2 could not complete this generation.';
const safety = 'This request was blocked by safety checks. Review the prompt and any reference images, video, or audio before trying again.';
const policy = 'content_policy_violation';
const secret = 'SECRET https://private.test/?token=hidden';
const refused = /blocked by safety checks.*did not specify/i;

test('Madrid 14 December: two Sand refusals and a Fal safety message without an attempt, recovered without writes', async t => {
  assert.equal(process.env.DATABASE_URL, undefined);
  const db = await startDisposablePostgres('refusal-evidence');
  const previous = process.env;
  process.env = { ...previous, DATABASE_URL: db.databaseUrl, SAND_API_KEY: 'offline-only', SUPABASE_SERVICE_ROLE_KEY: '' };
  t.after(async () => {
    try { await getDb().end(); } finally { process.env = previous; await db.cleanup(); }
  });
  const sql = (text: string, values?: unknown[]) => db.pool.query(text, values).then(result => result.rows);
  await createPaidGenerationTestSchema(db.pool);
  await sql('ALTER TABLE app_jobs ADD COLUMN keyframe_urls jsonb');
  await sql('CREATE TABLE fal_queue_log(job_id text, status text, created_at timestamptz DEFAULT now(), payload jsonb)');
  for (const migration of ['21_provider_attempts.sql', '47_generation_poll_state.sql']) {
    await sql(readFileSync('neon/migrations/' + migration, 'utf8'));
  }
  const offline = t.mock.method(globalThis, 'fetch', async (_url: Parameters<typeof fetch>[0], _init?: RequestInit): Promise<Response> => { throw Error('Unexpected request'); });
  for (const minute of [30, 34, 44]) {
    const magi = minute !== 44;
    const job = 'incident-' + minute;
    const message = magi ? generic : safety;
    const engine = magi ? 'MAGI-2' : 'HappyWan';
    const [row] = await sql(`INSERT INTO app_jobs(job_id,user_id,engine_id,engine_label,provider,provider_job_id,
      surface,status,payment_status,message,prompt,settings_snapshot,created_at,duration_sec,currency,final_price_cents)
      VALUES ($1,'owner',$2,$3,$4,$5,'video','failed','refunded_wallet',$6,$7,'{"keep":true}',$8,5,'USD',123) RETURNING id`,
    [job, engine.toLowerCase(), engine, magi ? 'sand_ai_direct' : 'fal', String(minute), message, secret,
      '2026-12-14T13:' + minute + ':00+01:00']);
    if (magi) await sql(`INSERT INTO provider_attempts(job_id,attempt_index,provider,provider_job_id,status,error_code,error_class,request_snapshot)
      VALUES ($1,1,'sand_ai_direct',$2,'failed',$3,'provider_terminal_failure',$4)`, [row.id, String(minute), policy, { prompt: secret }]);
    else await sql("INSERT INTO fal_queue_log(job_id,status,payload) VALUES ($1,'failed',$2)", [job, { message: 'Unavailable', reason: secret }]);
    await sql(`INSERT INTO app_receipts(user_id,job_id,type,amount_cents,currency,surface,description,metadata)
      VALUES ('owner',$1,'charge',123,'USD','video','Generation',null),
      ('owner',$1,'refund',123,'USD','video',$2,$3)`, [job, 'Refund ' + engine + ' - 5s - ' + message,
      { reason: 'auto_render_failure_refund', note: message }]);
  }
  const snapshots = () => sql(`SELECT (SELECT jsonb_agg(j ORDER BY j.id) FROM app_jobs j) jobs,
    (SELECT jsonb_agg(a ORDER BY a.id) FROM provider_attempts a) attempts,
    (SELECT jsonb_agg(r ORDER BY r.id) FROM app_receipts r) receipts`);
  const before = await snapshots();
  const recent = await listRecentGenerations({ userId: 'owner', status: 'failed' });
  assert.equal(recent.items.length, 3);
  assert.equal(recent.items.filter(item => item.failureCode === policy).length, 2);
  assert.equal(await getGenerationStatus({ userId: 'other', jobId: 'incident-30' }), null);
  const audit = await fetchRecentJobAudits();
  assert.equal(audit.jobs.length, 3);
  for (const job of audit.jobs) {
    assert.equal(job.outcome, 'refunded_failure_resolved');
    assert.match(job.failureReason!, refused);
    assert.equal(job.failureCode, job.jobId === 'incident-44' ? null : policy);
    assert.doesNotMatch(JSON.stringify(job), /SECRET|private\.test|Unavailable/);
    const refund = job.receipts.find(receipt => receipt.type === 'refund')!;
    const receipt = await fetchTransactionReceipt(String(refund.id));
    assert.match(receipt!.jobMessage!, refused);
    assert.match(receipt!.description!, refused);
    assert.equal(receipt!.videoPurchase!.estimate, null);
    const params = { userId: 'owner', jobId: job.jobId };
    const status = (await getGenerationStatus(params))!;
    const expectedCode = job.jobId === 'incident-44' ? undefined : policy;
    assert.equal(status.failureCode, expectedCode);
    assert.match(status.message!, refused);
    assert.match(status.message!, /returned to your wallet/);
    assert.equal(status.retryAfterSeconds, null);
    assert.doesNotMatch(JSON.stringify(status), /SECRET|private\.test|sand_ai|provider_terminal/);
    const web = mapGenerationStatusRecordToWeb((await readOwnedGenerationRecord(params))!);
    assert.match(web.message!, refused);
    assert.equal(getVideoFailureCodeFromSettingsSnapshot(web.settingsSnapshot), expectedCode ?? null);
  }
  assert.deepEqual(await snapshots(), before);
  assert.equal(offline.mock.callCount(), 0);

  await sql("UPDATE provider_attempts SET provider_job_id='wrong' WHERE provider_job_id='30'");
  await sql(`INSERT INTO provider_attempts(job_id,attempt_index,provider,provider_job_id,status,error_code)
    SELECT id,2,provider,provider_job_id,'failed','internal_error' FROM app_jobs WHERE job_id='incident-34'`);
  for (const jobId of ['incident-30', 'incident-34']) {
    const result = await getGenerationStatus({ userId: 'owner', jobId });
    assert.equal(result!.failureCode, undefined);
    assert.match(result!.message!, /no specific reason/i);
  }

  // New terminal jobs keep their own safe code, even without consulting attempt history.
  const { runSandAiPoll } = await import('../frontend/server/sand-ai-poll');
  offline.mock.mockImplementation(async (url, init) => {
    assert.equal(init?.method, 'GET');
    const id = String(url).split('/').pop();
    return Response.json({ id, status: 'failed', error: { code: id === '88' ? policy : 'internal_error', message: secret } });
  });
  for (const id of ['88','89']) {
    const jobId = 'new-' + id;
    await sql(`INSERT INTO app_jobs(job_id,user_id,engine_id,engine_label,provider,provider_job_id,
      surface,status,payment_status,settings_snapshot,duration_sec,currency,final_price_cents)
      VALUES ($1,'owner','magi-2','MAGI-2','sand_ai_direct',$2,'video','running','paid_wallet','{"keep":true}',5,'USD',123)`, [jobId,id]);
    await sql(`INSERT INTO provider_attempts(job_id,attempt_index,provider,provider_job_id,status)
      SELECT id,1,provider,provider_job_id,'accepted' FROM app_jobs WHERE job_id=$1`, [jobId]);
    await sql("INSERT INTO app_receipts(user_id,job_id,type,amount_cents,currency,surface) VALUES ('owner',$1,'charge',123,'USD','video')", [jobId]);
    assert.equal((await runSandAiPoll({ jobId })).updates, 1);
    assert.equal((await runSandAiPoll({ jobId })).updates, 0);
    const [persisted] = await sql(`SELECT j.message, j.settings_snapshot, a.error_code, j.payment_status FROM app_jobs j
      JOIN provider_attempts a ON a.job_id=j.id WHERE j.job_id=$1`, [jobId]);
    assert.deepEqual(persisted.settings_snapshot, { keep: true, providerFailure: { failureCode: id === '88' ? policy : 'generation_service_error' } });
    assert.equal(persisted.error_code, id === '88' ? policy : 'internal_error');
    assert.equal(persisted.payment_status, 'refunded_wallet');
    assert.match(persisted.message, id === '88' ? refused : /service error/);
    const refunds = await sql("SELECT description,amount_cents,metadata FROM app_receipts WHERE type='refund' AND job_id=$1", [jobId]);
    assert.equal(refunds.length, 1);
    assert.equal(refunds[0].amount_cents, 123);
    assert.doesNotMatch(JSON.stringify({persisted,refunds}), /SECRET|private\.test/);
  }
  assert.equal(offline.mock.callCount(), 2);
});

test('missing history never blocks reads or supplies a code from a different owner', async () => {
  const rows = [{ job_id: 'incident', user_id: 'owner', status: 'failed', message: generic }];
  assert.deepEqual(await withLegacyGenerationFailures(rows, async () => { throw new Error('schema missing'); }), rows);
  assert.deepEqual(await withLegacyGenerationFailures(rows, async () => [
    { job_id: 'incident', user_id: 'other', provider_job_id: '1', error_code: policy },
  ]), rows);
});
