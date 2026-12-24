import assert from 'node:assert/strict';
import test from 'node:test';
import { missingFilmParent, storyboardLineage, storyboardPlayback } from '../frontend/src/components/tools/storyboard/_lib/storyboard-lineage';
import { storyboardSnapshot } from '../frontend/src/components/tools/storyboard/_lib/storyboard-revision';
import type { StoryboardRecentOutput } from '../frontend/src/components/tools/storyboard/_hooks/useStoryboardRecentOutputs';
import type { StoryboardSequence } from '../frontend/lib/storyboard-sequence';

const output = (jobId: string, count: 4 | 6 | 8, sequence?: StoryboardSequence, portrait = false): StoryboardRecentOutput => ({
  id: jobId, jobId, url: '/' + jobId, thumbUrl: '/thumb-' + jobId, previewUrl: null,
  createdAt: null, isSaved: false, width: null, height: null, mime: 'image/png',
  storyboard: { layout: 'visual', frameCount: count, durationSec: count === 6 ? 10 : count === 4 ? 6 : 15,
    orientation: portrait ? 'portrait' : 'landscape', sequence },
});
const first = output('a', 6);
const revision = output('b', 6, { rootJobId: 'a', number: 1, startSec: 0, revisesJobId: 'a', panels: [4] });
const second = output('c', 8, { rootJobId: 'a', number: 2, startSec: 10, previousJobId: 'b' }, true);
const other = output('d', 8, { rootJobId: 'a', number: 2, startSec: 10, previousJobId: 'b', revisesJobId: 'c', panels: [3] });
const final = output('e', 4, { rootJobId: 'a', number: 3, startSec: 25, previousJobId: 'c' });
const lineage = (version: StoryboardRecentOutput, rows: StoryboardRecentOutput[]) => storyboardLineage(
  version.jobId, storyboardSnapshot(version.storyboard, false), version, rows,
  id => id === 'c' ? [0, 1.7, 4, 6, 8, 10, 12, 14, 15] : undefined,
);

test('the scene reader follows exact selected parents, with mixed layouts and cumulative cut boundaries', () => {
  const boards = lineage(final, [other, second, first, revision]);
  assert.deepEqual(boards.map(b => b.jobId), ['b', 'c', 'e']);
  assert.deepEqual(boards.map(b => b.portrait), [false, true, false]);
  const playback = storyboardPlayback(boards)!;
  assert.equal(playback.durationSec, 31);
  assert.equal(playback.frames.length, 18);
  assert.equal(playback.frames[6].board.src, '/c');
  assert.equal(playback.frames[6].index, 0);
  assert.deepEqual(playback.cuts, [0, 2, 3.5, 5, 6.5, 8, 10, 11.7, 14, 16, 18, 20, 22, 24, 25, 26.5, 28, 29.5, 31]);
});

test('missing ancestors, annotated boards and inconsistent timing never silently produce a shorter preview', () => {
  assert.equal(storyboardPlayback(lineage(final, [first, revision, other])), undefined);
  assert.equal(storyboardPlayback(lineage(final, [second, first])), undefined);
  assert.equal(storyboardPlayback(lineage(final, [second, output('b', 4)])), undefined);
  const old = { ...revision, storyboard: { ...revision.storyboard, layout: undefined } };
  assert.equal(storyboardPlayback(lineage(final, [second, old])), undefined);
  assert.equal(storyboardPlayback(lineage(first, [revision, second, other])), undefined);
});

test('reopening a third board recomputes offsets after a saved retime and a local trim on another board', () => {
  const saved = { ...revision, storyboard:{ ...revision.storyboard,
    script:{ cuts:[0,2,4,6,8,10,12] }, durationSec:12 } };
  const cuts = { c:[0,1.3,3,5,7,9,11,13,14], e:[0,3.8,7.5,11,15] };
  const boards = storyboardLineage('e', storyboardSnapshot(final.storyboard, false), final, [first, saved, other, second],
    id => cuts[id as keyof typeof cuts]);
  assert.deepEqual(boards.map(b => [b.jobId, b.start, b.end]), [['b',0,12],['c',12,26],['e',26,41]]);
  const playback = storyboardPlayback(boards)!;
  assert.equal(playback.durationSec, 41);
  assert.equal(playback.cuts[7], 13.3);
  assert.equal(playback.cuts[15], 29.8);
});

test('film restoration requests exact missing parents and stops at another branch, loop or invalid history', () => {
  const head = final.storyboard!.sequence!;
  assert.equal(missingFilmParent('e', head, [other, first]), 'c');
  assert.equal(missingFilmParent('e', head, [other, second, first]), 'b');
  assert.equal(missingFilmParent('e', head, [revision, second]), undefined);
  for (const parent of [output('c', 6), output('c', 6, { ...head, number:2, previousJobId:'e' }),
    output('c', 6, { ...head, number:2, rootJobId:'other', previousJobId:'b' })]) {
    assert.equal(missingFilmParent('e', head, [parent]), undefined);
  }
  for (const previousJobId of ['e', '/private/file', undefined]) {
    assert.equal(missingFilmParent('e', { ...head, previousJobId }, []), undefined);
  }
  assert.equal(missingFilmParent('e', { ...head, number:4 }, []), undefined);
});
