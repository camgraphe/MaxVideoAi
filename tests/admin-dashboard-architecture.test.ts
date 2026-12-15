import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const page = readFileSync('frontend/app/(core)/admin/page.tsx', 'utf8');
const view = readFileSync('frontend/app/(core)/admin/_components/AdminDashboardView.tsx', 'utf8');
const boundedReads = readFileSync('frontend/server/admin-overview-read.ts', 'utf8');
const loader = readFileSync('frontend/server/admin-overview.ts', 'utf8');
test('overview route authorizes and delegates read-only reporting', () => {
  assert.match(page, /await requireAdmin\(\)/);
  assert.match(page, /fetchAdminOverview/);
  assert.match(page, /<AdminDashboardView/);
  assert.ok(page.split('\n').length < 60);
  assert.doesNotMatch(page, /<table|<header|SELECT/);
});
test('overview uses bounded reads and represents unavailable measurements honestly', () => {
  assert.match(loader, /resolveRange/);
  assert.match(loader, /fetchAdminMetricsComparison/);
  assert.match(loader, /readOnly: true/);
  const related = readFileSync('frontend/server/admin-overview-activity.ts','utf8');
  assert.match(related, /listCatalogPage\(\{ sort: 'playlist', offset: 0, limit: 4 \}\)/);
  assert.match(related, /loadEngineUsageRows\(excluded, range\)/);
  assert.doesNotMatch(related, /ensure.*Schema|INSERT INTO|UPDATE |DELETE FROM/);
  assert.match(boundedReads, /catch\(\(\) => null\)/);
  const registrations = readFileSync('frontend/server/admin-registrations.ts', 'utf8');
  assert.match(loader, /boundedRead\(readAdminRegistrations, 5000\)/);
  assert.match(registrations, /const MAX_PAGES = 100/);
  assert.match(registrations, /page <= MAX_PAGES/);
  assert.doesNotMatch(loader, /ensure.*Schema|INSERT INTO|UPDATE |DELETE FROM/);
  assert.match(view, /indisponible/);
  const panel = readFileSync('frontend/app/(core)/admin/_components/DashboardActivity.client.tsx', 'utf8');
  assert.match(panel, /Indisponible/);
  assert.match(panel, /trendIntervals\(trend.current, grain\)/);
  assert.match(view, /import \{ adminTimestamp \} from '@\/lib\/admin\/timestamp'/);
  assert.match(view, /const timestamp = adminTimestamp\('Europe\/Madrid', 'day'\)/);
  assert.match(view, /timestamp\.format\(new Date\(value\)\)/);
  assert.match(view, /\{data\.window\.timeZone\}/);
  assert.doesNotMatch(view, /buildUtilizationScore|buildSystemRows|MonthlyStatsChart|Live sync/);
});

test('admin shell does not load or poll health for removed navigation badges', () => {
  const layout = readFileSync('frontend/app/(core)/admin/layout.tsx', 'utf8');
  const shell = readFileSync('frontend/components/admin/AdminShell.tsx', 'utf8');
  assert.match(layout, /await requireAdmin/);
  assert.doesNotMatch(layout, /fetchAdminHealth|loadAdminBadges/);
  assert.doesNotMatch(shell, /api\/admin\/health|useSWR/);
});
