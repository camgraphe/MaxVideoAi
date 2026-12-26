import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createTurnstileMigrationFixture } from './helpers/turnstile-migration-fixture';

test('contact limit is atomic across instances and separate from checkout', async t => {
  const f = await createTurnstileMigrationFixture();
  t.after(() => f.cleanup());
  await f.pg.pool.query(readFileSync('neon/migrations/116_contact_rate_limits.sql', 'utf8'));
  const load = () => f.load('frontend/server/contact-protection.ts');
  const first = await load();
  const second = await load();
  const expiry = Date.now() + 300_000;
  const attempts = await Promise.all(Array.from({ length: 15 }, (_, i) =>
    (i % 2 ? first : second).takeContactAttempt('bucket', expiry)));
  assert.equal(attempts.filter(Boolean).length, 5);
  await f.pg.pool.query("INSERT INTO contact_rate_limits VALUES ('stale', now() - interval '1 hour', 1)");
  const now = Date.now();
  const clock = t.mock.method(Date, 'now', () => now);
  const headers = new Headers({'x-vercel-forwarded-for':'192.0.2.17'});
  for (let i = 0; i < 5; i++) assert.ok((await first.beginContactAttempt(headers)).secret);
  assert.equal((await second.beginContactAttempt(headers)).status,429);
  assert.ok((await second.beginContactAttempt(new Headers({'x-vercel-forwarded-for':'192.0.2.18'}))).secret);
  const keys = (await f.pg.pool.query('SELECT bucket_key FROM contact_rate_limits')).rows;
  assert.equal(keys.length,3);
  assert.ok(keys.every(row => row.bucket_key === 'bucket' || /^[a-f0-9]{64}$/.test(row.bucket_key)));
  clock.mock.mockImplementation(() => now + 300_000);
  assert.ok((await first.beginContactAttempt(headers)).secret);
  assert.equal((await f.pg.pool.query('SELECT count(*)::int AS n FROM checkout_attempts')).rows[0].n,0);
});
