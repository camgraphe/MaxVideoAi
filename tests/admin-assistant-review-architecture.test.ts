import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const route = 'frontend/app/(core)/admin/assistants';

test('Assistant Review authorizes and validates before loading list and global Milo aggregates', () => {
  const page = readFileSync(route + '/page.tsx', 'utf8');
  const auth = page.indexOf('await requireAdmin()');
  const validation = page.indexOf('if (!parsed.success) return');
  assert.ok(auth >= 0 && validation > auth);
  assert.ok(page.indexOf('loadAssistantReviews(') > validation);
  assert.ok(page.indexOf('loadMiloMetrics(filter.miloRange)') > validation);
  assert.match(page, /filter\.source !== 'mcp' && !filter\.scopeId/);
  assert.doesNotMatch(page, /AdminMetricGrid|AdminStatTable|@\/lib\/db|revealAssistantReview/);
});

test('Milo overview stays server-rendered and separate from content reveal and billing writes', () => {
  const view = readFileSync(route + '/_components/MiloOverview.tsx', 'utf8');
  assert.doesNotMatch(view, /['"]use client['"]|@\/lib\/db|revealAssistantReview|reply_json|draft_json/);
  for (const owner of ['milo-metrics', 'milo-costs']) {
    const source = readFileSync('frontend/server/admin-assistant-review/' + owner + '.ts', 'utf8');
    assert.match(source, /ADMIN_EXCLUDED_USER_IDS/);
    assert.doesNotMatch(source, /\b(?:INSERT INTO|UPDATE|DELETE FROM|ALTER TABLE|CREATE TABLE)\b|revealAssistantReview/);
  }
});
