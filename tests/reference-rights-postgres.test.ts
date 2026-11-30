import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { startDisposablePostgres } from './helpers/disposable-postgres';
import { acceptReferenceRights, hasReferenceRights } from '../frontend/server/reference-rights';
import { requireAgentReferenceRights, referenceAccountBinding } from '../frontend/src/server/agent-api/reference-rights';
import { recordReferenceReview } from '../frontend/server/reference-rights-review';
import { usesReferenceMedia } from '../frontend/src/lib/reference-rights';
import { createQueryExecutor } from '../frontend/src/lib/db';

test('only actual reference inputs require the rule', () => {
  for (const body of [{ prompt: 'portrait' }, { inputs: [], references: [], voiceIds: ['stock-voice'] }, { seedanceWorkflow: { step: 'draft' } }]) assert.equal(usesReferenceMedia(body), false);
  for (const body of [{ inputs: [{ dataUrl: 'data:image/png;base64,abc' }] }, { referenceImages: ['a'] },
    { attachments: [{ assetId: 'video' }] }, { sourceJobId: 'clip' }, { characterReferences: [{}] },
    { extraInputValues: { source_job_id: 'clip' } }, { maskUrl: 'mask' }, { voiceSampleUrl: 'audio' }]) assert.equal(usesReferenceMedia(body), true);
});

test('scoped evidence, account handoff and private reviews persist on PostgreSQL', async t => {
  const pg = await startDisposablePostgres('reference-rule');
  t.after(() => pg.cleanup());
  const db = createQueryExecutor(pg.pool);
  const a = randomUUID(), b = randomUUID(), admin = randomUUID();
  await pg.pool.query(readFileSync('neon/migrations/02_user_consents.sql','utf8'));
  await pg.pool.query(readFileSync('neon/migrations/109_reference_rights_reviews.sql','utf8'));
  await pg.pool.query('create table profiles(id uuid primary key); create table media_assets(user_id text,public_id text); create table app_jobs(user_id text,job_id text)');
  await pg.pool.query('insert into profiles values ($1),($2)', [a,b]);
  await pg.pool.query("insert into app_jobs values ($1,'clip')", [a]);
  await pg.pool.query("insert into user_consents(user_id,doc_key,doc_version,accepted) values ($1,'terms','2026-11-11',true),($2,'terms','2026-11-30',true)", [a,b]);
  assert.equal(await hasReferenceRights(b, db), true);
  await assert.rejects(requireAgentReferenceRights(a, 'https://maxvideoai.com/account/connections', db), (err: any) =>
    err.code === 'REFERENCE_RIGHTS_REQUIRED' && new URL(err.nextAction.url).searchParams.get('account') === referenceAccountBinding(a));
  await Promise.all([acceptReferenceRights(a,'fr',db), acceptReferenceRights(a,'fr',db)]);
  const receipts = () => pg.pool.query("select * from user_consents where user_id=$1 and doc_key='reference_rights'", [a]).then(result => result.rows);
  const first = await receipts();
  assert.equal(first.length,1);
  await acceptReferenceRights(a,'en',db);
  assert.deepEqual(await receipts(),first);
  await requireAgentReferenceRights(a, 'https://maxvideoai.com/account/connections', db);
  const event = { eventId: randomUUID(), userId: a, kind: 'rights_requested', caseRef: 'case-001', jobId: 'clip', assetId: null };
  assert.equal(await recordReferenceReview(admin, event, db), true);
  assert.equal(await recordReferenceReview(admin, event, db), true);
  assert.equal(await recordReferenceReview(admin, { ...event, eventId: randomUUID(), userId: b }, db), false);
  assert.equal(await recordReferenceReview(admin, { ...event, kind: 'rights_verified' }, db), false);
  assert.equal((await pg.pool.query('select * from reference_rights_reviews')).rowCount,1);
});
