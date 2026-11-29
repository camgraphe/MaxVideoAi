import assert from 'node:assert/strict';
import test from 'node:test';
import { noteWanReferenceDelivery, recordWanReferenceAccess } from '../frontend/src/server/video-providers/videorouter/wan-reference-delivery';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('simultaneous read probes update only their own attempt, retaining 32 recent observations and sibling diagnostics', async t => {
  const pg = await startDisposablePostgres('wan-image-reads');
  t.after(() => pg.cleanup());
  await pg.pool.query(`
    CREATE TABLE provider_attempts (id bigint PRIMARY KEY, request_snapshot jsonb);
    INSERT INTO provider_attempts VALUES (1, '{"original":true}'), (2, NULL);
  `);
  const execute = (sql: string, args: unknown[]) => pg.pool.query(sql, args).then(result => result.rows);
  const record = (reference: number) => recordWanReferenceAccess(1, {
    reference, method: 'GET', range: false, status: 307, observedAt: new Date(0).toISOString(),
  }, execute);
  const snapshot = async () => (await pg.pool.query('SELECT request_snapshot FROM provider_attempts WHERE id=1')).rows[0].request_snapshot;
  await Promise.all([noteWanReferenceDelivery(1, 3, execute), ...Array.from({ length: 16 }, (_, i) => record(i + 1))]);
  const first = await snapshot();
  assert.equal(first.original, true);
  assert.equal(first.wanMediaLinkCount, 3);
  assert.equal(first.wanMediaDelivery, 'signed_redirect');
  assert.deepEqual(first.wanMediaAccess.map((e: { reference: number }) => e.reference).sort((a: number, b: number) => a - b),
    Array.from({ length: 16 }, (_, i) => i + 1));
  for (let i = 0; i < 32; i++) await record(1);
  const final = await snapshot();
  assert.equal(final.wanMediaAccess.length, 32);
  assert.ok(final.wanMediaAccess.every((event: { reference: number }) => event.reference === 1));
  assert.equal((await pg.pool.query('SELECT request_snapshot FROM provider_attempts WHERE id=2')).rows[0].request_snapshot, null);
});
