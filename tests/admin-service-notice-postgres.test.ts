import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import { getDb } from '../frontend/src/lib/db';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('unpublished service copy stays private and two open editors cannot silently overwrite a banner', async () => {
  const db = await startDisposablePostgres('admin-notice');
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = db.databaseUrl;
  try {
    await db.pool.query(await readFile('neon/migrations/12_app_settings.sql', 'utf8'));
    const { getAdminServiceNotice, setServiceNoticeSetting, getServiceNoticeSetting } = await import('../frontend/src/server/app-settings');
    const draft = { enabled: false, message: 'private draft' };
    const published = { enabled: true, message: 'published copy' };
    const empty = { enabled: false, message: '' };
    assert.deepEqual(await getServiceNoticeSetting(), empty);
    assert.deepEqual(await getAdminServiceNotice(), { ...empty, revision: null });
    const first = await setServiceNoticeSetting(draft, null, null);
    assert.ok(first?.revision);
    assert.deepEqual(await getServiceNoticeSetting(), empty);
    assert.equal((await getAdminServiceNotice()).message, draft.message);
    assert.equal(await setServiceNoticeSetting(empty, null, null), null);
    const results = await Promise.all([1, 2].map(() => setServiceNoticeSetting(published, null, first.revision)));
    assert.equal(results.filter(Boolean).length, 1);
    assert.deepEqual(await getServiceNoticeSetting(), published);
    assert.equal(await setServiceNoticeSetting(draft, null, first.revision), null);
    assert.deepEqual(await getServiceNoticeSetting(), published);
    await setServiceNoticeSetting(draft, null, (await getAdminServiceNotice()).revision);
    assert.deepEqual(await getServiceNoticeSetting(), empty);
    assert.equal((await getAdminServiceNotice()).message, draft.message);
  } finally {
    await getDb()?.end().catch(() => undefined);
    await db.cleanup();
    if (previous === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previous;
  }
});
