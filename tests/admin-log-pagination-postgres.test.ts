import assert from 'node:assert/strict';
import test from 'node:test';
import { getDb } from '../frontend/src/lib/db';
import { ensureBillingSchema } from '../frontend/src/lib/schema';
import { startDisposablePostgres } from './helpers/disposable-postgres';

test('admin log pages preserve microseconds, ties and Madrid days when searching the full history', async () => {
  const db = await startDisposablePostgres('admin-journal');
  const previous = process.env.DATABASE_URL;
  process.env.DATABASE_URL = db.databaseUrl;
  try {
    await ensureBillingSchema();
    const { fetchAdminAuditLogs, fetchAdminAuditLogsPage } = await import('../frontend/server/admin-audit');
    const adminId = 'eef0c763-6ae1-4878-b427-83ddaaa63fb3';
    await db.pool.query(`
      INSERT INTO admin_audit(admin_id, target_user_id, action, metadata, created_at)
      SELECT $1::uuid, CASE WHEN n = 2 THEN $1::uuid ELSE NULL END,
        CASE WHEN n = 1 THEN 'video_thumbnail_update' ELSE 'FORCE_RESYNC_JOB' END,
        jsonb_build_object('jobId','job-'||n),
        '2025-03-29T23:00:00Z'::timestamptz + floor(n/3)*interval '1 microsecond'
        FROM generate_series(1,207) n;
    `, [adminId]);
    const first = await fetchAdminAuditLogsPage();
    const second = await fetchAdminAuditLogsPage({ cursor: first.next! });
    const third = await fetchAdminAuditLogsPage({ cursor: second.next! });
    assert.equal(first.previous, null);
    assert.equal(third.next, null);
    assert.equal(third.logs.length, 7);
    assert.deepEqual([...first.logs, ...second.logs, ...third.logs].map(x => Number(x.id)), Array.from({length:207}, (_,i) => 207-i));
    assert.deepEqual((await fetchAdminAuditLogsPage({ cursor: third.previous! })).logs, second.logs);
    assert.deepEqual((await fetchAdminAuditLogsPage({ cursor: second.previous! })).logs, first.logs);
    assert.equal((await fetchAdminAuditLogs({ action: 'video_thumbnail_update' })).length, 1);
    assert.equal((await fetchAdminAuditLogs({ adminId, targetUserId: adminId.slice(-6) })).length, 1);
    assert.equal((await fetchAdminAuditLogs({ adminId: '%' })).length, 0);
    assert.equal((await fetchAdminAuditLogs({ q: 'job-16' })).length, 11);
    assert.equal((await fetchAdminAuditLogs({ q:'#4', cursor:'broken' }))[0].id, '4');
    assert.equal((await fetchAdminAuditLogs({ to:'2025-03-29' })).length, 0);
    await db.pool.query(`INSERT INTO admin_audit(admin_id,action,created_at)
      VALUES ($1,'next_day','2025-03-30T22:00:00Z'::timestamptz)`, [adminId]);
    assert.equal((await fetchAdminAuditLogs({ limit: 500, from:'2025-03-30', to:'2025-03-30' })).length, 207);
  } finally {
    await getDb()?.end().catch(() => undefined);
    await db.cleanup();
    if (previous === undefined) delete process.env.DATABASE_URL; else process.env.DATABASE_URL = previous;
  }
});
