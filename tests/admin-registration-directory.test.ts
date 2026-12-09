import assert from 'node:assert/strict';
import test from 'node:test';
import { ADMIN_EXCLUDED_USER_IDS } from '../frontend/lib/admin/exclusions';
import { buildAdminUsersHref, resolveAdminRegistrationWindow } from '../frontend/lib/admin/registration-reporting';
import {
  filterRegistrationDirectory,
  scanAuthRegistrationPages,
  selectAdminRegistrations,
  summarizeAdminRegistrations,
} from '../frontend/server/admin-registrations';

test('a report point opens the same accounts and can isolate confirmed accounts with no profile', () => {
  const to = '2026-03-30T16:00:00.000Z';
  const from = '2026-03-29T22:00:00.000Z';
  const href = buildAdminUsersHref({ from, to }, true);
  const params = new URL(href, 'https://maxvideoai.example').searchParams;
  assert.equal(params.get('excludeAdmin'), '1');
  const window = resolveAdminRegistrationWindow(params, new Date('2026-03-30T17:00:00Z'));
  assert.deepEqual(window, { period: 'custom', from, to });
  assert.ok(window);

  const auth = Array.from({ length: 12 }, (_, index) => ({
    id: 'auth-' + index,
    created_at: from,
    confirmed_at: index < 9 ? '2026-03-30T08:00:00.000Z' : null,
  }));
  const profiles = new Map(auth.slice(0, 7).map((account) => [account.id, true]));
  const accounts = selectAdminRegistrations([
    ...auth,
    { id: ADMIN_EXCLUDED_USER_IDS[0], created_at: from },
    { id: 'exactly-at-cutoff', created_at: to },
    { id: 'previous-day', created_at: '2026-03-29T21:59:59.999Z' },
  ], window, ADMIN_EXCLUDED_USER_IDS);
  assert.deepEqual(summarizeAdminRegistrations(accounts, profiles), {
    registrations: 12, confirmed: 9, syncedProfiles: 7,
  });
  assert.deepEqual(filterRegistrationDirectory(accounts, profiles, 'confirmed-without-profile', '').map(({ id }) => id), [
    'auth-7', 'auth-8',
  ]);
  assert.equal(summarizeAdminRegistrations(accounts, null).syncedProfiles, null);
});

test('Users seven-day selection uses Madrid midnights and keeps rolling 24 hours explicit', () => {
  const now = new Date('2026-03-30T09:00:00.000Z');
  assert.equal(resolveAdminRegistrationWindow(new URLSearchParams('range=7d'), now)?.from, '2026-03-23T23:00:00.000Z');
  assert.equal(resolveAdminRegistrationWindow(new URLSearchParams('range=24h'), now)?.from, '2026-03-29T09:00:00.000Z');
  assert.equal(resolveAdminRegistrationWindow(new URLSearchParams({ from: 'invalid', to: now.toISOString() }), now), null);
});

test('an incomplete Auth page reports an error instead of returning a partial total', async () => {
  await assert.rejects(
    scanAuthRegistrationPages(new AbortController().signal, async () => ({
      users: [{ id: 'first', created_at: '2026-12-09T08:00:00.000Z' }],
      total: 2,
    })),
    /Incomplete Auth registration scan/
  );
});
