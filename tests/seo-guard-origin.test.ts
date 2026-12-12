import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';

test('SEO canonicalization protects the OpenAI attribution origin and still catches links in the same file', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'seo-origin-'));
  t.after(() => rmSync(root, { force: true, recursive: true }));
  const file = join(root, 'app/api/analytics/openai-registration/route.ts');
  mkdirSync(dirname(file), { recursive: true });
  const origin = "    req.headers.get('origin') !== 'https://www.maxvideoai.com'";
  const run = () => spawnSync(process.execPath, [resolve('scripts/seo-guard.mjs')], { cwd: root, encoding: 'utf8' });
  writeFileSync(file, origin + '\n');
  const ok = run();
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.equal(readFileSync(file, 'utf8'), origin + '\n');

  writeFileSync(file, origin + "\nconst link = 'https://www.maxvideoai.com/models';\n");
  const flagged = run();
  assert.equal(flagged.status, 1, flagged.stdout + flagged.stderr);
  assert.equal(readFileSync(file, 'utf8'), origin + "\nconst link = 'https://maxvideoai.com/models';\n");
  writeFileSync(join(root, 'page.ts'), "export const link = 'http://maxvideoai.com/pricing';\n");
  assert.equal(run().status, 1);
  assert.equal(run().status, 0);
});
