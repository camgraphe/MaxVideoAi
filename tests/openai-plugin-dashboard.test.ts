import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { PUBLICATION, reportingWindow } from '../frontend/server/openai-plugin-analytics/types.ts';
import directory from '../plugins/maxvideoai/openai-directory.json';

test('plugin windows clamp acquisition to the verified public release and bound all other ranges', () => {
  const now = new Date('2026-11-28T08:00:00Z');
  assert.equal(reportingWindow('month', now).from, PUBLICATION);
  const later = new Date('2027-01-01T12:00:00Z');
  for (const [key, days] of [['day',1],['week',7],['month',30],['bad',7]] as const) {
    assert.equal(later.getTime()-Date.parse(reportingWindow(key,later).from),days*86400000);
  }
});

test('the two admin entry points authorize before reading data and Auth is scoped to the published client', () => {
  for (const path of ['page.tsx', 'export/route.ts']) {
    const text = readFileSync('frontend/app/(core)/admin/mcp/openai/'+path,'utf8');
    assert.ok(text.indexOf('await requireAdmin(') < text.indexOf('await loadPluginReport('));
    assert.match(text,/await requireAdmin\(/);
  }
  const sql = readFileSync('supabase/auth/openai_plugin_consent_window.sql','utf8');
  assert.ok(sql.includes(directory.oauthClient.clientId));
  assert.match(sql,/REVOKE ALL[^;]+PUBLIC, anon, authenticated/);
  assert.match(sql,/GRANT EXECUTE[^;]+TO service_role/);
});

test('UTC comparison ends after the selected day, rejects partial and invalid days and preserves rolling filters', () => {
  const now = new Date('2026-12-27T23:59:59Z');
  const yesterday = reportingWindow('utcDay', now);
  assert.equal(yesterday.from, '2026-12-26T00:00:00.000Z');
  assert.equal(yesterday.until, '2026-12-27T00:00:00.000Z');
  assert.equal(yesterday.date, '2026-12-26');
  for (const invalid of ['2026-12-27','2026-11-31','2026-11-02','x',['2026-12-05']]) {
    assert.deepEqual(reportingWindow('utcDay', now, invalid), yesterday);
  }
  const week = reportingWindow('utcWeek', now, '2026-12-23');
  assert.equal(week.from,'2026-12-17T00:00:00.000Z');
  assert.equal(week.until,'2026-12-24T00:00:00.000Z');
  assert.equal(reportingWindow('utcWeek',now,'2026-11-28').from, PUBLICATION);
  assert.equal(reportingWindow('day',now,'2026-12-09').until,now.toISOString());
});
