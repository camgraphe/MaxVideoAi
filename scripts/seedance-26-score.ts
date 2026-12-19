import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  existsSync, lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { assess, digest, emptyReview, isScoreSlug, type Original, type Slug } from './seedance-26-scorecard';

const root = resolve(__dirname, '..');
const data = join(root, 'data/benchmarks');
const target = join(data, 'engine-scores.v1.json');
const read = (file: string) => readFileSync(file, 'utf8');
const format = (value: unknown) => JSON.stringify(value, null, 2) + '\n';

function privatePath(input: string, create: boolean) {
  const dir = resolve(input);
  let ancestor = dir;
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  for (let p = realpathSync(ancestor); ; p = dirname(p)) {
    assert(!existsSync(join(p, '.git')), 'Use a private directory outside Git');
    if (dirname(p) === p) break;
  }
  if (create) mkdirSync(dir, { recursive: true, mode: 0o700 });
  return realpathSync(dir);
}

export function inspectOriginal(file: string): Original {
  assert(lstatSync(file).isFile(), 'Original must be a regular file');
  const output = execFileSync('ffprobe', [
    '-v', 'error', '-protocol_whitelist', 'file', '-f', 'mov',
    '-show_entries', 'stream=codec_type,width,height,avg_frame_rate,duration', '-of', 'json', file,
  ], { encoding: 'utf8', timeout: 20000, maxBuffer: 64 * 1024, stdio: ['ignore', 'pipe', 'pipe'] });
  const { streams } = JSON.parse(output) as { streams: {
    codec_type: string; width: number; height: number; avg_frame_rate: string; duration: string;
  }[] };
  const video = streams.filter(s => s.codec_type === 'video');
  assert(video.length === 1, 'Expected exactly one video track');
  const [{ width, height, avg_frame_rate, duration }] = video;
  const [frames, seconds] = avg_frame_rate.split('/').map(Number);
  return {
    sha256: digest(readFileSync(file)), width, height, fps: frames / seconds,
    durationSec: Number(duration), audio: streams.some(s => s.codec_type === 'audio' && Number(s.duration) > 0),
  };
}

// A single, append-only transformation of the index consumed by all five readers.
// Keep the original formatting, including the historical rows.
export function appendScore(raw: string, { row }: ReturnType<typeof assess>) {
  const doc = JSON.parse(raw);
  assert(doc.version === 'v1' && doc.method === 'manual-v1-internet-calibrated-with-platform-pricing' &&
    Array.isArray(doc.scores) && Array.isArray(doc.historicalScores), 'Unexpected benchmark index');
  assert(!doc.scores.some((r: { modelSlug?: string; engineId?: string }) =>
    r.modelSlug === row.modelSlug || r.engineId === row.modelSlug), 'Already scored');
  const marker = '\n  ],\n  "historicalScores": [';
  assert(raw.includes(marker), 'Index layout changed');
  const date = doc.last_updated > row.last_updated ? doc.last_updated : row.last_updated;
  const addition = JSON.stringify(row, null, 2).replace(/^/gm, '    ');
  const next = raw.replace('"last_updated": "' + doc.last_updated + '"', '"last_updated": "' + date + '"')
    .replace(marker, () => ',\n' + addition + marker);
  assert.deepEqual(JSON.parse(next), { ...doc, last_updated: date, scores: [...doc.scores, row] });
  return next;
}

type Publication = { model: { published: boolean }; app: { published: boolean }; pricing: { published: boolean } };
type Catalog = { models: { id: string; slug: string; publication: Publication }[] };

export function canPublish(slug: Slug, registry: Catalog, runtime: Catalog) {
  return [registry, runtime].every(catalog => {
    const matches = catalog.models.filter(m => m.id === slug && m.slug === slug);
    const publication = matches[0]?.publication;
    return matches.length === 1 && publication.model.published === true &&
      publication.app.published === true && publication.pricing.published === true;
  });
}

function stage(slug: Slug, dir: string) {
  const file = join(dir, 'review.json');
  assert(lstatSync(file).isFile(), 'Expected a regular review file');
  const review = read(file);
  const assessment = assess(slug, JSON.parse(review), id => inspectOriginal(join(dir, id + '.mp4')));
  const { row, evidence } = assessment;
  const evidencePath = join(data, row.evidenceFile);
  assert(!existsSync(evidencePath), 'Evidence already exists');
  const other = slug === 'seedance-2-6' ? 'seedance-2-6-flash' : 'seedance-2-6';
  const peer = join(data, other + '-evidence.v1.json');
  if (existsSync(peer)) {
    const peerHashes = new Set(JSON.parse(read(peer)).editorialReview.samples.map((s: Original) => s.sha256));
    assert(evidence.editorialReview.samples.every(s => !peerHashes.has(s.sha256)), 'Original reused from another model');
  }
  const registry = read(join(root, 'frontend/config/model-registry.json'));
  const runtime = read(join(root, 'frontend/config/model-runtime.json'));
  const eligible = canPublish(slug, JSON.parse(registry), JSON.parse(runtime));
  const raw = read(target);
  const next = appendScore(raw, assessment);
  const proof = format(evidence);
  const confirmation = digest(JSON.stringify([registry, runtime, raw, next, review, proof]));
  return { raw, next, evidencePath, proof, confirmation, eligible, assessment };
}

function apply(slug: Slug, dir: string, confirmation: string) {
  assert(!process.env.CI, 'Apply locally only');
  const lock = target + '.lock';
  writeFileSync(lock, String(process.pid), { flag: 'wx' });
  let staged = false;
  let wroteEvidence = false;
  const tmp = target + '.new';
  let evidencePath = '';
  try {
    const candidate = stage(slug, dir);
    assert(candidate.eligible, 'The model must be published in registry and runtime for model, app and pricing');
    assert(confirmation === '--confirm=' + candidate.confirmation, 'Re-run preview and verify its current digest');
    evidencePath = candidate.evidencePath;
    writeFileSync(tmp, candidate.next, { flag: 'wx' });
    staged = true;
    writeFileSync(evidencePath, candidate.proof, { flag: 'wx' });
    wroteEvidence = true;
    assert(lstatSync(target).isFile() && read(target) === candidate.raw, 'Index changed during projection');
    renameSync(tmp, target);
    staged = false;
  } catch (error) {
    if (wroteEvidence) unlinkSync(evidencePath);
    throw error;
  } finally {
    if (staged) unlinkSync(tmp);
    unlinkSync(lock);
  }
}

function main([command, slug, directory, confirmation, ...extra]: string[]) {
  assert(['init', 'preview', 'apply'].includes(command) && isScoreSlug(slug) && directory &&
    (command === 'apply' ? /^--confirm=[0-9a-f]{64}$/.test(confirmation) : !confirmation) && !extra.length,
    'Usage: init|preview|apply seedance-2-6[-flash] PRIVATE_DIR [--confirm=DIGEST]');
  const dir = privatePath(directory, command === 'init');
  if (command === 'init') {
    const draft = emptyReview(slug);
    writeFileSync(join(dir, 'review.json'), format(draft), { flag: 'wx', mode: 0o600 });
    console.log(format({ model: slug, budget: draft.protocol.budget, samples: draft.samples.map(s => s.id + '.mp4') }));
  } else if (command === 'preview') {
    const candidate = stage(slug, dir);
    console.log(format({
      ...candidate.assessment, eligible: candidate.eligible,
      confirmation: candidate.eligible ? '--confirm=' + candidate.confirmation : null,
    }));
  } else {
    apply(slug, dir, confirmation);
    console.log('Local evidence and benchmark index updated for ' + slug);
  }
}

if (require.main === module) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error instanceof assert.AssertionError ? error.message :
      error instanceof SyntaxError ? 'Invalid JSON' : 'Check input files, permissions, lock and ffprobe');
    process.exitCode = 1;
  }
}
