import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const admin='frontend/app/(core)/admin/';
const read=(relative:string)=>readFileSync(admin+relative,'utf8');
test('history selects one report after authorisation and keeps queries out of its components',()=>{
  const page=read('insights/page.tsx');
  assert.ok(page.split('\n').length<100);
  assert.match(page,/await requireAdmin\(\)/);
  assert.match(page,/resolveHistoryView\(/);
  assert.match(page,/fetchAdminMetricsComparison\(/);
  assert.match(page,/readOnly:true/);
  assert.match(page,/hourly:range.days===1/);
  assert.doesNotMatch(page,/fetchAdminMetrics\(|ensureBillingSchema|new Intl\./);
  for(const name of ['InsightsControlsPanels','InsightsSummaryPanels','InsightsTablePanels']) {
    assert.doesNotMatch(read('insights/_components/'+name+'.tsx'),/await query|fetchAdminMetrics|ensureBillingSchema/);
  }
  for(const section of ['months','activation','soniox']) assert.ok(page.indexOf("view==='"+section+"'")<page.indexOf('fetchAdminMetricsComparison('));
});
test('revenue, activity, month and top-up receipts all have attached drilldowns',()=>{
  const table=read('insights/_components/InsightsTablePanels.tsx');
  for(const identifier of ['RevenueBoardTable','StripePaymentsPanel','DailyLedgerTable','MonthlyRollupTable','buildAdminUsersHref',
    'buildActivityReceiptsHref','buildAdminWalletReportHref','summarizeWalletFlow','stripePaymentsMissingAmount']) assert.ok(table.includes(identifier));
  const loader=readFileSync('frontend/server/admin-metrics/admin-history.ts','utf8');
  assert.doesNotMatch(loader,/ensureBillingSchema|UPDATE |INSERT |DELETE /);
  for(const helper of ['manualAdminCreditExclusionClause','ADMIN_EXCLUDED_USER_IDS','RENDER_CHARGE_SQL','adminUsdReceiptSql',
    'applicationJobSql','readSignupConversion','buildMonthlySignupSeries']) assert.ok(loader.includes(helper));
});
test('overview owns the single interactive chart and history preserves navigation choices',()=>{
  const chart=read('_components/OverviewPlot.client.tsx');
  assert.match(chart,/^'use client';/);
  for(const interaction of ['onKeyDown','onPointerMove','chartLabelIndices','OverviewTable','aria-valuetext']) assert.ok(chart.includes(interaction));
  const controls=read('insights/_components/InsightsControlsPanels.tsx');
  for (const helper of ['buildInsightsHref','ReportPeriod','range.to','grain','focus','compare','excludeAdmin']) assert.ok(controls.includes(helper));
  const series=readFileSync('frontend/lib/admin/overview-trends.ts','utf8');
  assert.match(series,/activeAccountsByWeek/);
  assert.match(series,/trendCsv/);
  assert.match(series,/trendScale/);
});
