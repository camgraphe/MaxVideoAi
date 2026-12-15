import test from 'node:test';
import assert from 'node:assert/strict';
import { qualitySummary, qualityCsv, type QualitySample } from '../frontend/lib/admin/quality-review';

test('reviewing the same job twice corrects the rating instead of counting it twice', () => {
  const samples = new Map<string, QualitySample>();
  samples.set('job-private', { model: 'Studio', surface: 'audio', mark: 'good', reason: 'general' });
  samples.set('job-private', { model: 'Studio', surface: 'audio', mark: 'issue', reason: 'audio' });
  samples.set('another-job', { model: 'Studio', surface: 'audio', mark: 'good', reason: 'general' });
  samples.set('film', { model: 'Studio', surface: 'video', mark: 'good', reason: 'general' });
  const rows = qualitySummary(samples);
  assert.equal(rows.length, 2);
  assert.equal(rows[0].issue, 1);
  assert.equal(rows[0].good, 1);
  assert.deepEqual([...rows[0].reasons], [['audio',1]]);
  assert.equal(rows[1].surface, 'video');
  const csv = qualityCsv(samples, new Date(0));
  assert.doesNotMatch(csv, /job-private|another-job/);
  assert.match(csv, /"audio";"Studio";2;1;1/);
  assert.equal(csv.split('\r\n').length, 3);
});

test('export is aggregate only and quotes unsafe model labels', () => {
  const samples = new Map<string, QualitySample>([['secret', {
    model: '   =X("A");\nB', surface: 'image', mark: 'good', reason: 'general',
  }]]);
  const row = qualityCsv(samples, new Date(0)).split('\r\n')[1];
  assert.ok(row.includes('"\'=X(""A""); B"'));
  assert.doesNotMatch(row, /secret|\n/);
});
