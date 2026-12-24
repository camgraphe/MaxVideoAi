import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import test from 'node:test';
import sharp from 'sharp';
import { validateGptImage26Dimensions } from '../frontend/lib/image/gptImage26Dimensions';
import { storyboardGrid, visualBoardSize } from '../frontend/lib/storyboard-grid';
import { storyboardRetouchLayout } from '../frontend/lib/storyboard-retouch';
import { storyboardSampleSheet } from '../frontend/lib/storyboard-sample-sheet';
import { storyboardDigest } from '../frontend/src/server/images/openai-image-references';
import { applyStoryboardPatch } from '../frontend/src/server/images/storyboard-panel-patch';

test('a compact retouch uses a smaller, valid single image in the original reading order', () => {
  for (const frameCount of [4, 6, 8] as const) {
    for (const edge of [1920, 3840] as const) {
      const original = edge === 1920 && frameCount === 4 ? { width: 2048, height: 1152 } : visualBoardSize(frameCount, false, edge);
      for (let quantity = 1; quantity < frameCount && quantity <= 4; quantity++) {
        const selection = { frameCount, quantity };
        const layout = storyboardRetouchLayout(original, selection);
        assert.ok(layout && validateGptImage26Dimensions(layout));
        const { width, height, rows, columns } = layout;
        assert.ok(width * height < original.width * original.height);
        assert.equal(rows * columns, quantity);
        assert.ok(Math.abs((width / columns) / (height / rows) - 16 / 9) < 0.045);
        assert.equal(columns, quantity === 4 ? 2 : 1);
        assert.deepEqual(storyboardRetouchLayout({ width: original.height, height: original.width }, selection),
          { width: height, height: width, columns: rows, rows: columns });
      }
      for (const quantity of [-1, 0, 1.25, 5, frameCount, 9]) {
        assert.equal(storyboardRetouchLayout(original, { frameCount, quantity }), undefined);
      }
    }
  }
  for (const frameCount of [6, 8] as const) {
    const old = { width: 3840, height: 1600 };
    for (const quantity of [1,2,3,4]) {
      const selection = { frameCount, quantity };
      const a = storyboardRetouchLayout(old, selection);
      assert.ok(a);
      assert.deepEqual(storyboardRetouchLayout({ width: old.height, height: old.width }, selection),
        { width: a.height, height: a.width, columns: a.rows, rows: a.columns });
    }
  }
  const selection = { frameCount: 6 as const, quantity: 2 };
  assert.deepEqual(storyboardRetouchLayout({ width: 3840, height: 1600 }, selection),
    { width: 1280, height: 1600, columns: 1, rows: 2 });
  for (const input of [null, {}, { width: 1600, height: 3841 }, { width: 1024, height: 1024 }, { width: 3840, height: 2160 }]) {
    assert.equal(storyboardRetouchLayout(input, selection), undefined);
  }
});

test('each 9:16 replacement group is a single smaller raster with portrait cells', () => {
  for (const frameCount of [4, 6, 8] as const) {
    for (const edge of [1920, 3840] as const) {
      const original = edge === 1920 && frameCount === 4 ? { width: 1152, height: 2048 } : visualBoardSize(frameCount, true, edge);
      for (let quantity = 1; quantity <= Math.min(4, frameCount - 1); quantity++) {
        const group = storyboardRetouchLayout(original, { frameCount, quantity });
        assert.ok(group && validateGptImage26Dimensions(group));
        const { width, height, rows, columns } = group;
        assert.ok(width * height < original.width * original.height);
        assert.equal(rows * columns, quantity);
        assert.equal(rows, quantity === 4 ? 2 : 1);
        assert.ok(Math.abs(width / columns / (height / rows) - 9 / 16) < 0.02);
      }
    }
  }
});

for (const portrait of [true, false]) {
  const format = portrait ? 'portrait' : 'landscape';
  test(`only shots 3 and 5 change in the published ${format} example`, async () => {
    const { width, height } = storyboardSampleSheet(6, portrait);
    const { columns, rows, cells } = storyboardGrid(6, portrait);
    const [original, revised] = await Promise.all([false, true].map(async rescue => {
      const src = storyboardSampleSheet(6, portrait, rescue).src;
      const bytes = await readFile(join('frontend/public', src));
      const { data, info } = await sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      assert.deepEqual([info.width, info.height, info.channels], [width, height, 4]);
      return data;
    }));
    for (const [i, { x, y }] of cells.entries()) {
      let changed = 0;
      for (let v = y * height / rows; v < (y + 1) * height / rows; v++) {
        const left = (v * width + x * width / columns) * 4;
        const right = left + width / columns * 4;
        if (!original.subarray(left, right).equals(revised.subarray(left, right))) changed++;
      }
      if ([2, 4].includes(i)) assert.ok(changed > height / rows * 0.9);
      else assert.equal(changed, 0);
    }
  });

  test(`one ${format} replacement image fills two nonadjacent panels while keeping the original dividers`, async () => {
    const { width, height } = visualBoardSize(6, portrait, 1920);
    const { columns, rows } = storyboardGrid(6, portrait);
    const render = storyboardRetouchLayout({ width, height }, { frameCount: 6, quantity: 2 });
    assert.ok(render);
    const tileWidth = width / columns;
    const tileHeight = height / rows;
    const pixels = Buffer.alloc(width * height * 3, 100);
    const expected = Buffer.from(pixels);
    const originalColors = [0x070707, 0x646464];
    const colors = [0xff0000, 0x0000ff];
    const panels = [3, 5];
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const offset = (y * width + x) * 3;
        const panel = Math.floor(y / tileHeight) * columns + Math.floor(x / tileWidth) + 1;
        const index = panels.indexOf(panel);
        const gutter = x % tileWidth <= 1 && x > 1 || x % tileWidth >= tileWidth - 2 && x < width - 2 ||
          y % tileHeight <= 1 && y > 1 || y % tileHeight >= tileHeight - 2 && y < height - 2;
        const base = originalColors[gutter ? 0 : 1];
        pixels.writeUIntBE(base, offset, 3);
        expected.writeUIntBE(gutter || index < 0 ? base : colors[index], offset, 3);
      }
    }
    const source = await sharp(pixels, { raw: { width, height, channels: 3 } }).png().toBuffer();
    const renderData = Buffer.alloc(render.width * render.height * 3);
    for (let i = 0; i < render.width * render.height; i++) {
      const second = portrait ? i % render.width >= render.width / 2 : i >= render.width * render.height / 2;
      renderData.writeUIntBE(colors[second ? 1 : 0], i * 3, 3);
    }
    const replacement = await sharp(renderData, { raw: { width: render.width, height: render.height, channels: 3 } }).png().toBuffer();
    const patch = { count: 6 as const, parentJobId: 'original', digest: storyboardDigest(source), width, height, panels, render };
    const merged = await applyStoryboardPatch(source, replacement, patch);
    const result = await sharp(merged).removeAlpha().raw().toBuffer();
    assert.ok(result.equals(expected), 'only the exact interiors should have changed');
    await assert.rejects(applyStoryboardPatch(source, source, patch), /layout/);
    await assert.rejects(applyStoryboardPatch(source, replacement, { ...patch, panels: [5, 3] }), /source/);
    await assert.rejects(applyStoryboardPatch(source, replacement, { ...patch, panels: [3] }), /layout/);
  });
}
