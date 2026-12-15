import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { ADMIN_EXCLUDED_USER_IDS, resolveExcludeAdminParam } from '../frontend/lib/admin/exclusions.ts';
import { manualAdminCreditExclusionClause } from '../frontend/server/admin-metrics/admin-topup-filter.ts';
import { selectAdminRegistrations } from '../frontend/server/admin-registrations.ts';

const main = readFileSync('frontend/server/admin-metrics/admin-metrics-main.ts', 'utf8');
const comparison = readFileSync('frontend/server/admin-metrics/admin-metrics-comparison.ts', 'utf8');
const overview = readFileSync('frontend/server/admin-overview.ts', 'utf8');
const dashboardPage = readFileSync('frontend/app/(core)/admin/page.tsx', 'utf8');
const insightsPage = readFileSync('frontend/app/(core)/admin/insights/page.tsx', 'utf8');

test('the default customer view excludes Camgraph and retains a full-view option', () => {
  assert.equal(resolveExcludeAdminParam(undefined), true);
  assert.equal(resolveExcludeAdminParam('0'), false);
  assert.ok(ADMIN_EXCLUDED_USER_IDS.includes('301cc489-d689-477f-94c4-0b051deda0bc'));
  assert.match(dashboardPage, /resolveExcludeAdminParam\(params\?\.excludeAdmin\)/);
  assert.match(insightsPage, /excludeUserIds: excludeAdmin \? ADMIN_EXCLUDED_USER_IDS : \[\]/);
  assert.match(insightsPage, /excludeManualAdminTopups: excludeAdmin/);
});

test('manual admin credits are excluded from every Insights top-up aggregate', () => {
  assert.equal(
    manualAdminCreditExclusionClause(true),
    "AND (type <> 'topup' OR COALESCE(metadata ->> 'reason', '') <> 'manual_admin_topup')"
  );
  assert.equal(manualAdminCreditExclusionClause(false), '');
  const topupPredicates = main.match(/WHERE type = 'topup'/g) ?? [];
  const filteredPredicates = main.match(/WHERE type = 'topup' \$\{excludeManualTopupsClause\}/g) ?? [];
  assert.ok(topupPredicates.length > 0);
  assert.equal(filteredPredicates.length, topupPredicates.length);
  assert.match(comparison, /WHERE type IN \('topup', 'charge', 'refund'\) \$\{excludeManualTopupsClause\}/);
});

test('overview filters totals, recent activity and job failures with the same scope', () => {
  assert.match(overview, /const excludedUserIds = excludeInternal \? ADMIN_EXCLUDED_USER_IDS : \[\]/);
  const activity=readFileSync('frontend/server/admin-overview-activity.ts','utf8');
  assert.match(overview, /excludeManualAdminTopups: excludeInternal/);
  assert.match(overview, /readOverviewActivity\(range, excludeInternal\)/);
  assert.match(activity, /manualAdminCreditExclusionClause\(excludeInternal\)/);
  assert.match(activity, /loadEngineUsageRows\(excluded, range\)/);
  assert.match(activity, /\$\{manual\}/);
  assert.equal((activity.match(/<> ALL\(\$3::text\[\]\)/g) ?? []).length, 2);
});

test('registration scan excludes the internal account without changing pagination', async () => {
  const users = [
    { id: ADMIN_EXCLUDED_USER_IDS[0], email: 'internal@example.test', created_at: '2026-09-25T10:00:00.000Z' },
    { id: 'customer-1', email: 'customer@example.test', created_at: '2026-09-25T11:00:00.000Z' },
  ];
  const from = '2026-09-25T00:00:00.000Z';
  const to = '2026-09-26T00:00:00.000Z';
  const filtered = selectAdminRegistrations(users, { from, to }, ADMIN_EXCLUDED_USER_IDS);
  const full = selectAdminRegistrations(users, { from, to }, []);
  assert.deepEqual(filtered.map((user) => user.id), ['customer-1']);
  assert.equal(full.length, 2);
});
