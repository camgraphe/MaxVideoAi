import test from 'node:test';
import assert from 'node:assert/strict';
import { captureCue, cueText, matchCue, restoreCue } from '../frontend/lib/admin/review-cue';
import { qualityBatch, serializeQuality } from '../frontend/lib/admin/quality-history';
import { qualitySummary, qualityCsv, reviewSelection, type QualitySample } from '../frontend/lib/admin/quality-review';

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

test('a cue restores a paused passage or variant without retaining a playback URL or exporting the marker', () => {
  const audio = { currentTime: 64.93, duration: 72, ended: false } as HTMLMediaElement;
  const files = [{ kind: 'video', url: '/clip.mp4' }, { kind: 'audio', url: '/private.mp3' }] as const;
  const cue = captureCue([...files], 1, audio);
  assert.ok(cue);
  assert.deepEqual(cue, { kind:'audio', index:1, count:2, seconds:64.9 });
  assert.equal(cueText(cue), 'Audio · Variante 2/2 · 1:04,9');
  assert.equal(matchCue(cue, [...files]), cue);
  assert.equal(matchCue(cue, [files[0]]), undefined);
  assert.equal(matchCue(cue, [...files].reverse()), undefined);
  assert.equal(matchCue(cue, [files[0], {...files[1], thumbnailOnly:true}]), undefined);
  audio.currentTime=0;
  restoreCue(audio, 72);
  assert.equal(audio.currentTime,0);
  restoreCue(audio, cue.seconds);
  assert.equal(audio.currentTime,64.9);
  const base:QualitySample = {model:'Music',surface:'audio',mark:'issue',reason:'noise',cue};
  const samples = new Map<string,QualitySample>([
    ['one',base],['two',{...base,reason:'cut'}],['three',{...base,mark:'good',reason:'general'}],
    ['other',{...base,surface:'video'}],['next',{...base,model:'Voice'}],
  ]);
  const row=qualitySummary(samples)[0];
  assert.deepEqual(reviewSelection(samples,row,'issue').map(entry=>entry.id),['one','two']);
  assert.deepEqual(reviewSelection(samples,row,'issue','cut').map(entry=>entry.id),['two']);
  assert.deepEqual(reviewSelection(samples,row,'good').map(entry=>entry.id),['three']);
  assert.doesNotMatch(serializeQuality(qualityBatch(samples,1)),/cue|seconds|private|64\.9|one|two|three/);
  assert.doesNotMatch(qualityCsv(samples,new Date(1)),/cue|seconds|private|64\.9|one|two|three/);
});
