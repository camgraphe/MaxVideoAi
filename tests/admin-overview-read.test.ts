import assert from 'node:assert/strict';
import test from 'node:test';
import { readOverviewSources } from '../frontend/server/admin-overview-read';
import { scanAuthRegistrationPages, selectAdminRegistrations, type AdminAuthAccount } from '../frontend/server/admin-registrations';

test('slow Auth does not prevent finance from loading and its scan stops after the deadline', async () => {
  let resolvePage!: (page: { users: AdminAuthAccount[] }) => void;
  let calls = 0;
  let financeStarted = false;
  const result = await readOverviewSources(
    {
      users: (signal) =>
        scanAuthRegistrationPages(signal, async () => {
          calls++;
          return new Promise((resolve) => {
            resolvePage = resolve;
          });
        }),
      finance: async () => {
        financeStarted = true;
        return { receipts: 8 };
      },
    },
    20
  );
  assert.equal(financeStarted, true);
  assert.equal(result.users, null, 'a timed-out total must not become a partial count');
  assert.deepEqual(result.finance, { receipts: 8 });
  resolvePage({ users: Array.from({ length: 1000 }, (_, i) => ({ id: String(i), created_at: '2026-09-22T01:00:00Z' })) });
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(calls, 1, 'late Auth response must not trigger another page');
});

test('source errors and synchronous throws preserve the independently available metric', async () => {
  const result = await readOverviewSources({
    users: async () => ({ count: 0 }),
    finance: () => {
      throw new Error('offline');
    },
  });
  assert.deepEqual(result, { users: { count: 0 }, finance: null });
});

test('registration scan covers later pages and sorts recent users within the half-open interval', async () => {
  const pages: number[] = [];
  const registrations = await scanAuthRegistrationPages(
    new AbortController().signal,
    async (page) => {
      pages.push(page);
      if (page === 1)
        return { users: Array.from({ length: 1000 }, (_, i) => ({ id: `old-${i}`, created_at: '2025-01-01T00:00:00Z' })) };
      return { users: [
        { id: 'start', created_at: '2026-09-22T00:00:00Z' },
        { id: 'recent', created_at: '2026-09-22T16:00:00Z', email: 'fixture@example.invalid' },
        { id: 'end', created_at: '2026-09-23T00:00:00Z' },
      ] };
    }
  );
  assert.deepEqual(pages, [1, 2]);
  const result = selectAdminRegistrations(registrations, {
    from: '2026-09-22T00:00:00.000Z',
    to: '2026-09-23T00:00:00.000Z',
  }, []);
  assert.equal(result.length, 2);
  assert.deepEqual(
    result.map((user) => user.id),
    ['recent', 'start']
  );
});
