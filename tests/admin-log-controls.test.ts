import assert from 'node:assert/strict';
import test from 'node:test';
import { adminNavigation } from '../frontend/lib/admin/navigation';
import { adminCommands } from '../frontend/lib/admin/commands';
import { normalizeFilters, buildAuditHref, validDates } from '../frontend/app/(core)/admin/audit/_lib/admin-audit-helpers';
import { safeAuditDetails } from '../frontend/app/(core)/admin/audit/_lib/safe-audit-details';
import { adminPageEmails } from '../frontend/server/admin-page-emails';

test('admin log links keep filters while dropping any stale position', () => {
  const filters = normalizeFilters({ action: 'IMPERSONATE_STOP', targetUserId: '045', cursor: 'old', from: '2025-01-03' });
  assert.ok(validDates(filters));
  const result = new URL(buildAuditHref(filters, { action: 'INFRA_COST_ALERT' }), 'https://example.test');
  assert.equal(result.searchParams.get('cursor'), null);
  assert.equal(result.searchParams.get('action'), 'INFRA_COST_ALERT');
  assert.equal(result.searchParams.get('targetUserId'), '045');
  assert.ok(!validDates({ ...filters, to:'2025-02-29' }));
  assert.ok(!validDates({ ...filters, to:'2025-01-02' }));
});

test('sensitive parameters are omitted from display data', () => {
  const filtered = safeAuditDetails({
    id: '18', createdAt: '', action:'video_thumbnail_update', adminId:'x', targetUserId:null,
    adminEmail:null, targetEmail:null, route:'/jobs?code=private',
    metadata:{ nested:[{apiKey:'private',token:'private'}], thumbUrl:'https://example.test/1?sig=private' },
  });
  assert.ok(!JSON.stringify(filtered).includes('private'));
  assert.equal(filtered.metadata?.thumbUrl,'https://example.test/1');
});

test('commands only include the diagnostic when its page is available', () => {
  const results = (enabled:boolean) => adminCommands('turnstile', adminNavigation(enabled).flatMap(group => group.items))
    .some(command => command.href === '/admin/turnstile-diagnostic');
  assert.equal(results(false), false);
  assert.equal(results(true), true);
});

test('identity lookup bounds concurrency and still returns data from fast accounts', async () => {
  const original = process.env.SUPABASE_SERVICE_ROLE_KEY;
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'test-fixture';
  try {
    let count = 0;
    let active = 0;
    let peak = 0;
    const ids = Array.from({length: 34}, (_, i) => String(i));
    const emails = await adminPageEmails([...ids, '0', null], async id => {
      count++;
      peak = Math.max(peak, ++active);
      await new Promise(resolve => setImmediate(resolve));
      active--;
      if (id === '2') throw new Error('unavailable');
      return {id,email:id+'@example.invalid',fullName:null};
    });
    assert.equal(emails.size,33);
    assert.equal(count,34);
    assert.equal(peak,10);
    const slow = await adminPageEmails(ids, async id => {
      if (id === '0') return {id,email:'a@example.invalid',fullName:null};
      return new Promise<null>(() => {});
    }, 40);
    assert.deepEqual([...slow.keys()],['0']);
  } finally {
    if (original === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = original;
  }
});
