import test from 'node:test';
import assert from 'node:assert/strict';
import { clipFrameRange, secondsToFrames } from '../frontend/src/remotion/timeline-export/frame-range';

test('adjacent trims share the same frame at all supported frame rates', () => {
  for (const [fps, durationMs] of [[24, 1014], [25, 1013], [30, 1011], [60, 1006]]) {
    let end = 0;
    for (let i = 0; i < 120; i++) {
      const cut = clipFrameRange({
        startSec: i * durationMs / 1000,
        endSec: (i + 1) * durationMs / 1000,
        sourceStartSec: 0.5,
      }, fps);
      assert.ok(cut);
      assert.equal(cut.from, end);
      assert.equal(cut.trimBefore, Math.round(0.5 * fps));
      assert.equal(cut.trimAfter - cut.trimBefore, cut.durationInFrames);
      end = cut.from + cut.durationInFrames;
      assert.equal(end, Math.round((i + 1) * durationMs * fps / 1000));
    }
    assert.equal(end, secondsToFrames(120 * durationMs / 1000, fps));
  }
});

test('rounding a second cut in either direction keeps the sound and picture together', () => {
  assert.deepEqual(clipFrameRange({startSec: 1.011, endSec: 2.022, sourceStartSec: 0.5}, 30),
    {from: 30, durationInFrames: 31, trimBefore: 15, trimAfter: 46});
  assert.deepEqual(clipFrameRange({startSec: 1.02, endSec: 2.04, sourceStartSec: 0.5}, 30),
    {from: 31, durationInFrames: 30, trimBefore: 15, trimAfter: 45});
});

test('keep gaps in the edit and omit slivers without a frame on the output grid', () => {
  assert.equal(clipFrameRange({startSec: 2, endSec: 2.001, sourceStartSec: 1}, 24), null);
  const afterGap = clipFrameRange({startSec: 3, endSec: 4, sourceStartSec: 1}, 24);
  assert.deepEqual(afterGap, {from: 72, durationInFrames: 24, trimBefore: 24, trimAfter: 48});
});
