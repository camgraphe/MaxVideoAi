import assert from 'node:assert/strict';
import test from 'node:test';
import { adminTimestamp } from '../frontend/lib/admin/timestamp';

test('French timestamps use a stable connector, including at the Madrid day boundary', () => {
  const at = Date.parse('2026-12-01T23:04:59.000Z');
  assert.equal(adminTimestamp('UTC').format(at), '1 déc. 2026, 23:04');
  assert.equal(adminTimestamp('Europe/Madrid').format(new Date(at)), '2 déc. 2026, 00:04');
  assert.equal(adminTimestamp('Europe/Madrid', 'day').format(at), '2 déc., 00:04');
  assert.equal(adminTimestamp('Europe/Madrid', 'short-year').format(at), '02 déc. 26, 00:04');
});

test('the two occurrences of 02:15 at the autumn transition stay distinguishable', () => {
  const labels = adminTimestamp('Europe/Madrid', 'day-offset');
  assert.equal(labels.format(new Date('2026-10-25T00:15:00Z')), '25 oct., 02:15 UTC+2');
  assert.equal(labels.format(new Date('2026-10-25T01:15:00Z')), '25 oct., 02:15 UTC+1');
});
