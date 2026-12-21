import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';

const script = 'scripts/model-setup.mjs';
const root = process.cwd();
const scaffoldScript = resolve(root, 'frontend/scripts/scaffold-model-page.ts');
const scaffoldSource = readFileSync(scaffoldScript, 'utf8');
const setupSource = readFileSync(script, 'utf8');
const tsxBin = resolve(root, 'node_modules/.bin/tsx');

function run(args: string[]) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: process.cwd(),
    encoding: 'utf8',
  });
}

function runPnpm(args: string[]) {
  return spawnSync(process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm', ['model:setup', '--', ...args], {
    cwd: process.cwd(),
    encoding: 'utf8',
  });
}

const requiredArgs = [
  '--from',
  'seedance-2-0',
  '--slug',
  'task-ten-test-model',
  '--name',
  'Task Ten Model',
  '--family',
  'seedance',
];

test('model scaffold retargets decision, prompting, and Examples identities', () => {
  assert.match(scaffoldSource, /\['decision',\s*'prompting',\s*'examples'\]\s+as const/);
  assert.match(scaffoldSource, /transformed\[field\]/);
  assert.match(scaffoldSource, /modelSlug:\s*options\.targetSlug/);
});

test('model scaffold retargets EN FR ES identities and preserves Examples filter structure', () => {
  const sourceSlug = 'dreamina-seedance-2-0-mini';
  const targetSlug = 'review-target-model';
  const sandboxRoot = mkdtempSync(join(tmpdir(), 'maxvideo-model-scaffold-'));
  const sandboxFrontend = join(sandboxRoot, 'frontend');

  try {
    mkdirSync(sandboxFrontend, { recursive: true });
    for (const locale of ['en', 'fr', 'es'] as const) {
      const localeRoot = join(sandboxRoot, 'content/models', locale);
      mkdirSync(localeRoot, { recursive: true });
      copyFileSync(
        join(root, 'content/models', locale, `${sourceSlug}.json`),
        join(localeRoot, `${sourceSlug}.json`),
      );
    }

    const result = spawnSync(
      tsxBin,
      [
        '--tsconfig',
        resolve(root, 'frontend/tsconfig.scripts.json'),
        scaffoldScript,
        '--from',
        sourceSlug,
        '--slug',
        targetSlug,
        '--name',
        'Review Target Model',
      ],
      { cwd: sandboxFrontend, encoding: 'utf8' },
    );
    assert.equal(result.status, 0, result.stderr);

    const expectedGuideHrefs = {
      en: `/models/${targetSlug}`,
      fr: `/fr/modeles/${targetSlug}`,
      es: `/es/modelos/${targetSlug}`,
    } as const;
    for (const locale of ['en', 'fr', 'es'] as const) {
      const source = JSON.parse(
        readFileSync(join(root, 'content/models', locale, `${sourceSlug}.json`), 'utf8'),
      ) as { examples?: { showWhenEmpty: boolean; filters: Array<{ id: string }> } };
      const generated = JSON.parse(
        readFileSync(
          join(sandboxRoot, 'content/models', locale, `${targetSlug}.json`),
          'utf8',
        ),
      ) as {
        decision?: { modelSlug?: string };
        prompting?: { modelSlug?: string; section?: { guide?: { href?: string } } };
        examples?: { modelSlug?: string; showWhenEmpty?: boolean; filters: Array<{ id: string }> };
      };
      assert.equal(generated.decision?.modelSlug, targetSlug, `${locale} decision identity`);
      assert.equal(generated.prompting?.modelSlug, targetSlug, `${locale} prompting identity`);
      assert.equal(generated.examples?.modelSlug, targetSlug, `${locale} Examples identity`);
      assert.equal(
        generated.examples?.showWhenEmpty,
        source.examples?.showWhenEmpty,
        `${locale} Examples empty-state visibility`,
      );
      assert.deepEqual(
        generated.examples?.filters.map(({ id }) => id),
        source.examples?.filters.map(({ id }) => id),
        `${locale} Examples filter ids`,
      );
      assert.equal(
        generated.prompting?.section?.guide?.href,
        expectedGuideHrefs[locale],
        `${locale} prompting guide`,
      );
    }
  } finally {
    rmSync(sandboxRoot, { recursive: true, force: true });
  }
});

test('model setup requires exact-locale decision, prompting, and Examples review', () => {
  assert.match(setupSource, /every localized `decision`, `prompting`, and `examples` block/i);
  assert.match(setupSource, /exact `modelSlug`/i);
  assert.match(setupSource, /locale-correct hrefs/i);
  assert.match(setupSource, /structural parity/i);
  assert.match(setupSource, /model-context filter labels/i);
  assert.match(setupSource, /empty-state visibility/i);
  assert.match(setupSource, /showWhenEmpty/);
  assert.match(setupSource, /no English fallback/i);
});

test('model setup documents and validates canonical model categories', () => {
  const help = run(['--help']);
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /--category <video\|image\|audio\|multimodal>/);

  const invalid = run([...requiredArgs, '--category', 'document', '--dry-run']);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /--category must be video, image, audio, or multimodal\./);
});

test('model setup dry run prints a complete canonical registry entry and commands', () => {
  const result = run([
    ...requiredArgs,
    '--engine',
    'task-ten-engine',
    '--category',
    'image',
    '--dry-run',
  ]);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /"id": "task-ten-engine"/);
  assert.match(result.stdout, /"slug": "task-ten-test-model"/);
  assert.match(result.stdout, /"family": "seedance"/);
  assert.match(result.stdout, /"category": "image"/);
  assert.match(result.stdout, /"lifecycle": "current"/);
  assert.match(result.stdout, /"successorId": null/);
  assert.match(result.stdout, /"internal": \[\]/);
  assert.match(result.stdout, /"publicSlugs": \[\]/);
  assert.match(result.stdout, /"replacement": null/);
  assert.match(result.stdout, /pnpm model:registry:generate/);
  assert.match(result.stdout, /pnpm engine:catalog/);
  assert.match(result.stdout, /pnpm model:generate:write/);
  assert.match(result.stdout, /pnpm model:registry:check/);
  assert.doesNotMatch(result.stdout, /model:comparisons/);
  assert.match(result.stdout, /frontend\/config\/model-registry\.json/);
  assert.doesNotMatch(result.stdout, /new in the engine catalog, add its catalog\/config entries separately/);
});

test('documented pnpm model setup entrypoint accepts its argument separator', () => {
  const help = runPnpm(['--help']);
  assert.equal(help.status, 0, help.stderr);
  assert.match(help.stdout, /--category <video\|image\|audio\|multimodal>/);

  const sample = runPnpm([...requiredArgs, '--category', 'multimodal', '--dry-run']);
  assert.equal(sample.status, 0, sample.stderr);
  assert.match(sample.stdout, /"category": "multimodal"/);
  assert.match(sample.stdout, /\[dry-run\] write content\/models\/en\/task-ten-test-model\.json/);
  for (const path of [
    'content/models/en/task-ten-test-model.json',
    'content/models/fr/task-ten-test-model.json',
    'content/models/es/task-ten-test-model.json',
    'docs/model-launch/task-ten-test-model.engine.stub.ts',
    'docs/model-launch/task-ten-test-model.family.stub.ts',
    'docs/model-launch/task-ten-test-model.md',
  ]) {
    assert.equal(existsSync(path), false, `${path} was written during --dry-run`);
  }

  const invalid = runPnpm([...requiredArgs, '--category', 'document', '--dry-run']);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /--category must be video, image, audio, or multimodal\./);
});

test('video launch packets include the comparison plan and the read-only evidence review', () => {
  const video = run([...requiredArgs, '--dry-run']);
  assert.equal(video.status, 0, video.stderr);
  assert.match(video.stdout, /pnpm model:comparisons --model task-ten-test-model/);
  assert.match(setupSource, /one version upgrade or variant.*one current competitor/);
  assert.match(setupSource, /compare-same-prompt.json/);
});
