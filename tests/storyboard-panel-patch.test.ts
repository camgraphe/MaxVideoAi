import assert from 'node:assert/strict';
import test from 'node:test';
import sharp from 'sharp';
import { storyboardGrid } from '../frontend/lib/storyboard-grid';
import { linkedStoryboardSequence, readStoryboardSequence } from '../frontend/lib/storyboard-sequence';
import { storyboardDigest } from '../frontend/src/server/images/openai-image-references';
import { applyStoryboardPatch } from '../frontend/src/server/images/storyboard-panel-patch';

for (const count of [4, 6, 8] as const) {
  for (const kind of ['portrait', 'legacy portrait', 'landscape', 'legacy landscape']) {
    test(`only chosen cells in a ${count}-shot ${kind} sheet receive new pixels`, async () => {
      const portrait = kind.endsWith('portrait');
      const legacy = kind.startsWith('legacy');
      const dimensions = legacy ? [59, 141] : count === 8 ? [153, 136] : count === 6 ? [119, 141] : [79, 141];
      const [width, height] = portrait ? dimensions : dimensions.reverse();
      const input = Buffer.from(Array.from({ length: width * height * 4 }, (_, n) => n % 256));
      const newer = Buffer.from(input.map(value => 255 - value));
      const encode = (data: Buffer) => sharp(data, { raw: { width, height, channels: 4 } }).png().toBuffer();
      const [source, replacement] = await Promise.all([encode(input), encode(newer)]);
      const { columns, rows, cells } = storyboardGrid(count, portrait, width / height);
      assert.equal(rows, portrait === legacy ? count / 2 : 2);
      for (const panels of [[1], [2, count], [1, 3, 4]]) {
        const patch = { width, height, count, panels, parentJobId: 'original', digest: storyboardDigest(source) };
        const merged = await applyStoryboardPatch(source, replacement, patch);
        const { data: result, info } = await sharp(merged).raw().toBuffer({ resolveWithObject: true });
        assert.deepEqual([info.width, info.height, info.channels], [width, height, 4]);
        for (const [i, { x, y }] of cells.entries()) {
          const expected = panels.includes(i + 1) ? newer : input;
          for (let row = Math.round(y * height / rows); row < Math.round((y + 1) * height / rows); row++) {
            const start = (row * width + Math.round(x * width / columns)) * 4;
            const end = (row * width + Math.round((x + 1) * width / columns)) * 4;
            assert.deepEqual(result.subarray(start, end), expected.subarray(start, end));
          }
        }
        await assert.rejects(applyStoryboardPatch(replacement, replacement, patch), /source/);
        await assert.rejects(applyStoryboardPatch(source, replacement, { ...patch, panels: [0] }), /source/);
      }
    });
  }
}

test('revisions preserve the board number and range while chained boards advance the scene clock', () => {
  const second = linkedStoryboardSequence({ kind: 'continue', parentJobId: 'a' }, 10);
  const revised = linkedStoryboardSequence({ kind: 'edit', parentJobId: 'b', panels: [1, 4] }, 15, second);
  const third = linkedStoryboardSequence({ kind: 'continue', parentJobId: 'b-2' }, 15, revised);
  assert.deepEqual(second, { rootJobId: 'a', number: 2, startSec: 10, previousJobId: 'a' });
  assert.deepEqual(revised, { ...second, revisesJobId: 'b', panels: [1, 4] });
  assert.deepEqual(third, { rootJobId: 'a', number: 3, startSec: 25, previousJobId: 'b-2' });
  assert.deepEqual(readStoryboardSequence({ ...third, prompt: 'private', url: 'https://private' }), third);
  assert.equal(readStoryboardSequence({ ...third, number: 1 }), undefined);
  assert.equal(readStoryboardSequence({ ...third, previousJobId: 'https://example.test/1' }), undefined);
});
