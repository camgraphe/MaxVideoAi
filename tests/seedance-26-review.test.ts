import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { makeShotBook, readSelection } from '../frontend/server/seedance-26/review';
import { launchPreset, listCamgraphFilms } from '../scripts/seedance-26-receipts';

import { validateRequest } from '../frontend/app/api/generate/_lib/validate';
import { buildBytePlusSeedancePayload } from '../frontend/src/server/video-providers/byteplus-modelark-payload';
import { BYTEPLUS_SEEDANCE_2_6_DEFAULT_MODEL_ID } from '../frontend/src/server/video-providers/byteplus-modelark-constants';
import { getBaseEngineIncludingHidden } from '../frontend/src/lib/engines';

const book = makeShotBook();
function file(...ids: string[]) {
  return { revision: book.revision, digest: book.digest,
    entries: book.shots.map(({ id, prompt }) => ({ id, prompt, note: 'Private review', status: ids.includes(id) ? 'keep' : 'pending' })) };
}

test('the offline book joins the six films, eight demos, six stills and six unpriced trials with a separate benchmark', () => {
  assert.equal(new Set(book.shots.map(s => s.id)).size, 26);
  assert.equal(book.digest, makeShotBook().digest);
  for (const [category, size, cents, micros] of [
    ['launch', 6, 5982, 31322160], ['image', 6, 0, 0], ['page', 8, 4434, 24154200],
    ['score', 16, 2680, 14169600], ['later', 6, 0, 0],
  ] as const) {
    const group = (category === 'score' ? makeShotBook(true) : book).shots.filter(s => s.category === category);
    assert.equal(group.length, size);
    assert.equal(group.reduce((sum, s) => sum + (s.price?.customerCents ?? 0), 0), cents);
    assert.equal(group.reduce((sum, s) => sum + (s.price?.listMicros ?? 0), 0), micros);
    for (const shot of group) {
      assert.ok(shot.prompt.trim());
      assert.equal(shot.price === null, category === 'image' || category === 'later');
      for (const id of shot.requires) assert.equal(book.shots.find(t => t.id === id)?.engineId, shot.engineId);
    }
  }
  assert.equal(book.shots.filter(s => s.translations).length, 6);
  assert.equal(readSelection(file(...book.shots.map(s => s.id))).length, 20);
});

test('selection rejects drift, modified benchmarks, settings injection, missing frames and mismatched comparison shots', () => {
  const clean = file('encore');
  assert.equal(readSelection(clean).length, 1);
  assert.equal(book.compatibleDigests.length, 4);
  assert.deepEqual(Object.keys(book.previousPrompts), ['downbeat']);
  assert.equal(createHash('sha256').update(JSON.stringify(book.previousPrompts.downbeat)).digest('hex'),
    '4abe94f1412c1453449fb25705d8bb5d91863f6cb3542bf0034a52be2ccd16c5');
  assert.match(book.shots.find(shot => shot.id === 'downbeat')!.prompt, /Mom, I’m working/);
  for (const digest of book.compatibleDigests) {
    assert.throws(() => readSelection({ ...file('downbeat'), digest }), /Review changed prompt downbeat/);
    const restored = readSelection({ ...clean, digest });
    assert.deepEqual(restored, readSelection(clean));
    assert.deepEqual(restored[0], book.shots.find(shot => shot.id === 'encore'));
  }
  assert.throws(() => readSelection({ ...clean, digest: 'stale' }));
  assert.throws(() => readSelection(file('sail')));
  assert.throws(() => readSelection(file('sail-young')));
  assert.throws(() => readSelection(file('metro')));
  for (const edit of [
    { id: 'outside' }, { prompt: ' ' }, { durationSec: 30 }, { status: 'ok' },
    { id: clean.entries[1].id }, { engineId: 'other' },
  ]) {
    const data = structuredClone(clean);
    Object.assign(data.entries[0], edit);
    assert.throws(() => readSelection(data));
  }
  const scoreBook = makeShotBook(true);
  const scores = { revision: scoreBook.revision, digest: scoreBook.digest, entries: scoreBook.shots.map(
    ({ id, prompt }) => ({ id, prompt, note: '', status: 'keep' })) };
  assert.equal(readSelection(scores, scoreBook).length, 16);
  assert.equal(scoreBook.compatibleDigests.length, 2);
  for (const digest of scoreBook.compatibleDigests) {
    assert.equal(readSelection({ ...scores, digest }, scoreBook).length, 16);
    assert.throws(() => readSelection({ ...clean, digest }));
  }
  for (const digest of book.compatibleDigests) assert.throws(() => readSelection({ ...scores, digest }, scoreBook));
  assert.throws(() => readSelection(scores));
  assert.throws(() => readSelection(clean, scoreBook));
  scores.entries[0].prompt += ' sunset';
  assert.throws(() => readSelection(scores, scoreBook));
  const pair = file('smash', 'smash-flash');
  pair.entries.find(s => s.id === 'smash')!.prompt = 'Different prompt';
  assert.throws(() => readSelection(pair));
  assert.deepEqual(readSelection(file()), []);
});

test('Offline receipt checks accept only kept, quoted shots with their exact mode, without notes, private media or implicit fallback', async t => {
  const dir = mkdtempSync(join(tmpdir(), 'seed26-choices-'));
  const path = join(dir, 'selection.json');
  const before = process.env.SEEDANCE_26_REVIEW_FILE;
  t.after(() => {
    if (before === undefined) delete process.env.SEEDANCE_26_REVIEW_FILE; else process.env.SEEDANCE_26_REVIEW_FILE = before;
    rmSync(dir, { recursive: true, force: true });
  });
  const selected = file('sail-now', 'sail-young', 'sail', 'sail-insert', 'encore');
  const longPrompt = 'A quiet breath.\n'.repeat(617) + 'End on the heel, in silence. LAST FRAME.';
  assert.ok(longPrompt.length > 9900);
  selected.entries.find(s => s.id === 'encore')!.prompt = longPrompt;
  process.env.SEEDANCE_26_REVIEW_FILE = path;
  const engine = 'seedance-2-6';
  const preset = (id: string) => launchPreset(engine, 'camgraph-26-' + id, () => true);
  assert.equal(preset('encore'), null);
  writeFileSync(path, JSON.stringify(selected));
  for (const id of ['sail-now', 'sail-young', 'relais', 'no-such-film']) assert.equal(preset(id), null);
  const submission = preset('encore')!.snapshot;
  assert.equal(submission.prompt, longPrompt);
  const result = validateRequest(engine, 't2v', { prompt: submission.prompt, duration: submission.core.durationSec,
    aspect_ratio: submission.core.aspectRatio, resolution: submission.core.resolution, generate_audio: submission.core.audio },
    { inputSchema: getBaseEngineIncludingHidden(engine)?.inputSchema });
  assert.equal(result.ok, true, JSON.stringify(result));
  const payload = buildBytePlusSeedancePayload({
    modelId: BYTEPLUS_SEEDANCE_2_6_DEFAULT_MODEL_ID, mode: 't2v', prompt: submission.prompt,
    durationSec: submission.core.durationSec, resolution: submission.core.resolution,
    ratio: submission.core.aspectRatio, generateAudio: submission.core.audio,
  });
  assert.deepEqual(payload.content, [{ type: 'text', text: longPrompt }]);
  assert.equal(preset('score-hands-object'), null);
  assert.equal(preset('sail')?.mode, 'i2v');
  assert.equal(preset('sail-insert')?.mode, 'ref2v');
  assert.deepEqual(preset('sail-insert')?.snapshot.refs, {});
  assert.deepEqual(preset('sail')?.snapshot.refs, {});
  assert.doesNotMatch(JSON.stringify(preset('sail')), /Private review|sail-now|sail-young/);
  const films = await listCamgraphFilms('owner', async <T>(sql: string, values?: readonly unknown[]) => {
    assert.match(sql, /inputMode'\s*=f.mode/);
    const rows = JSON.parse(String(values?.[1]));
    assert.equal(rows.length, 4);
    const guided = rows.filter((row: {free_images:boolean}) => row.free_images);
    assert.deepEqual(guided.map((s: {id:string}) => s.id), ['encore']);
    assert.equal(guided[0].prompt, preset('encore-refs')?.snapshot.prompt);
    assert.ok(guided[0].prompt.endsWith(longPrompt));
    assert.equal(preset('relais-refs'), null);
    assert.equal(rows.find((r: { id: string }) => r.id === 'sail').inputs, 2);
    return [] as T[];
  });
  assert.equal(films.length, 3);
  assert.equal(films.find(f => f.id === 'sail')?.mode, 'i2v');
  assert.deepEqual(preset('encore')?.snapshot, submission);
  writeFileSync(path, 'not json');
  assert.equal(preset('encore'), null);
  await assert.rejects(listCamgraphFilms('owner'));
});
