import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import ts from '../frontend/node_modules/typescript';
import { storyboardIllustration } from '../frontend/lib/storyboard-sample-sheet';
import { readStoryboardIllustration } from '../frontend/src/server/prompt-assistance/storyboard-illustration';

const { nodeFileTrace } = require('../frontend/node_modules/next/dist/compiled/@vercel/nft');

test('Milo reads and traces only the storyboard sheets from both supported working directories', async (t) => {
  // Exercise Next's file tracer in a small standalone tree. An unknown path
  // under cwd would otherwise sweep up unrelated site media in every reader.
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'storyboard-trace-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const entry = join(base, 'reader.js');
  const source = readFileSync('frontend/src/server/prompt-assistance/storyboard-illustration.ts', 'utf8');
  writeFileSync(entry, ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText);

  const expected = new Set<string>();
  for (const count of [4, 6, 8] as const) {
    for (const portrait of [true, false]) {
      const variants = count === 6 ? ['original', 'rescue', 'key', 'gate'] as const : ['original'] as const;
      for (const part of variants) {
        const path = 'frontend/public' + storyboardIllustration(count, portrait, part).src;
        expected.add(path);
        const data = await readStoryboardIllustration(count, portrait, part);
        assert.ok(data && data === 'data:image/webp;base64,' + readFileSync(path).toString('base64'), path);
      }
    }
  }
  assert.equal(expected.size, 12);
  for (const file of [...expected, 'frontend/public/assets/tools/atelier-v1/unrelated.webp',
    'frontend/public/assets/model-examples/film.mp4', 'frontend/public/other.txt']) {
    mkdirSync(dirname(join(base, file)), { recursive: true });
    writeFileSync(join(base, file), 'fixture');
  }
  for (const processCwd of [base, join(base, 'frontend')]) {
    const { fileList } = await nodeFileTrace([entry], { base, processCwd });
    assert.deepEqual(new Set([...fileList].filter(path => path.startsWith('frontend/public/'))), expected);
  }
});
