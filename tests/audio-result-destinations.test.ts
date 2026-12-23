import test from 'node:test';
import assert from 'node:assert/strict';
import type { EngineCaps } from '../frontend/types/engines';
import { resolveMediaContinuationOriginal } from '../frontend/lib/video-continuation';
import { audioVideoTargets, stageAudioVideoHandoff } from '../frontend/lib/audio-result-continuation';
import { consumeMediaHandoff } from '../frontend/lib/media-handoff';

const audio = { id: 'list-item', jobId: 'job-42', url: 'https://media.example/original.mp3', source: 'gallery',
  kind: 'audio' as const, mime: 'audio/mpeg', durationSec: 6, size: 12_345 };
const ready = { ...audio, id: 'actual-id', status: 'ready',
  ref: { type: 'job-output' as const, jobId: audio.jobId, outputId: 'actual-id', kind: 'audio' as const } };
const outputFetcher = (...outputs: unknown[]) => async (url: string) => {
  assert.match(url, /kind=audio&jobId=job-42/);
  return { ok: true, json: async () => ({ ok: true, outputs }) };
};

test('a take must resolve to one ready, owned job output before continuing', async () => {
  for (const invalid of [
    [], [{ ...ready, url: 'https://media.example/preview.mp3' }], [{ ...ready, jobId: 'other' }],
    [{ ...ready, status: 'pending' }], [{ ...ready, ref: undefined }],
    [{ ...ready, ref: { ...ready.ref, outputId: 'sibling' } }], [{ ...ready, ref: { ...ready.ref, kind: 'video' } }],
    [ready, { ...ready, id: 'sibling', ref: { ...ready.ref, outputId: 'sibling' } }],
  ]) await assert.rejects(resolveMediaContinuationOriginal(audio, outputFetcher(...invalid)));
  const found = await resolveMediaContinuationOriginal(audio, outputFetcher({ ...ready, url: 'https://media.example/another.mp3' }, ready));
  assert.equal(found.id, 'actual-id');
  assert.equal(found.sourceOutputId, 'actual-id');
  assert.equal(found.jobId, audio.jobId);
  assert.deepEqual(found.ref, ready.ref);
});

function engine(id: string, patch: Partial<EngineCaps> = {}) {
  return { id, label: id, modes: ['ref2v'], status: 'live', availability: 'available', inputLimits: {},
    inputSchema: { required: [], optional: [{ id: 'audio_urls', type: 'audio', label: 'Reference audio', modes: ['ref2v'],
      minDurationSec: 2, maxDurationSec: 15, maxSizeMB: 10, acceptedFileExtensions: ['mp3', 'wav'] }] }, ...patch } as EngineCaps;
}
test('a video reference requires a live, account-visible model with the correct mode, role and original format', () => {
  const visual = engine('silent', { inputSchema: { required: [], optional: [{ id: 'image', type: 'image', label: 'Visual' }] } });
  const unrelated = engine('other-mode', { inputSchema: { optional: [{ id: 'audio_urls', type: 'audio', label: 'Other', modes: ['v2v'] }] } });
  const entries = [visual, unrelated, engine('paused', { availability: 'paused' }), engine('off', { status: 'maintenance' }),
    engine('disabled', { modeAvailability: { ref2v: { available: false } } }), engine('internal', { isLab: true }), engine('ready')];
  assert.deepEqual(audioVideoTargets(entries, audio, 'ref2v').map(value => value.engine.id), ['ready']);
  for (const invalid of [{ kind: 'image' as const }, { durationSec: 0.1 }, { url: 'https://media.example/clip.pcm' }]) {
    assert.deepEqual(audioVideoTargets(entries, { ...audio, ...invalid }, 'ref2v'), []);
  }
  assert.deepEqual(audioVideoTargets([], audio, 'ref2v'), []);
});

test('directed audio handoffs expose an opaque token, preserve the original and expire per account', async () => {
  const values = new Map<string,string>();
  const storage = { getItem: (key:string) => values.get(key) ?? null, setItem: (key:string,value:string) => values.set(key,value), removeItem: (key:string) => values.delete(key) };
  const exact = await resolveMediaContinuationOriginal(audio, outputFetcher(ready));
  const href = stageAudioVideoHandoff(storage, 'account-A', exact, engine('ready'), 'ref2v', 'token', 123);
  assert.equal(href, '/app?media=token&engine=ready&mode=ref2v');
  assert.equal(consumeMediaHandoff(storage, 'account-B', 'video', 'token', 124), null);
  assert.equal(consumeMediaHandoff(storage, 'account-A', 'image', 'token', 124), null);
  assert.equal(consumeMediaHandoff(storage, 'account-A', 'video', 'token', 601_000), null);
  assert.equal(consumeMediaHandoff(storage, 'account-A', 'video', 'token', 124)?.id, 'actual-id');
  assert.equal(values.size, 0);
  for (const invalid of [{ ...exact, url: exact.url + '?token=private' }, { ...exact, kind: 'video' as const }, { ...exact, jobId: 'other' }])
    assert.throws(() => stageAudioVideoHandoff(storage, 'account-A', invalid, engine('ready'), 'ref2v', 'token'));
  assert.equal(values.size, 0);
});

test('audio-to-video follows the authenticated catalog, prefers the entire take and never silently clips', async () => {
  const { getBaseEngines } = await import('../frontend/src/lib/engines');
  const catalog = getBaseEngines();
  const candidates = audioVideoTargets(catalog, audio, 'a2v');
  const fast = candidates.find(({ engine }) => engine.id === 'ltx-2-5-fast')!;
  const pro = candidates.find(({ engine }) => engine.id === 'ltx-2-5-pro')!;
  assert.ok(fast && pro);
  assert.equal(candidates[0], fast);
  assert.equal(fast.needsExcerpt, false);
  assert.equal(pro.needsExcerpt, false);
  const subset = [engine('reference'), pro.engine, fast.engine];
  assert.deepEqual(audioVideoTargets(subset, { ...audio, durationSec: 12 }, 'a2v').map(t => [t.engine.id, t.needsExcerpt]),
    [['ltx-2-5-fast', false], ['ltx-2-5-pro', true]]);
  const [long] = audioVideoTargets(subset, { ...audio, durationSec: 48 }, 'a2v');
  assert.equal(long.engine.id, 'ltx-2-5-fast');
  assert.equal(long.needsExcerpt, true);
  assert.equal(long.maxDurationSec, 20);
  assert.deepEqual(audioVideoTargets(subset, { ...audio, durationSec: 187 }, 'a2v'), []);
  assert.deepEqual(audioVideoTargets(subset, { ...audio, durationSec: 1.8 }, 'a2v'), []);
  assert.deepEqual(audioVideoTargets([{ ...fast.engine, modeAvailability: { a2v: { available: false } } }], audio, 'a2v'), []);
  const storage = new Map<string, string>();
  const session = { setItem: (key:string,value:string) => storage.set(key,value), getItem: (key:string) => storage.get(key) ?? null, removeItem: (key:string) => storage.delete(key) };
  const exact = await resolveMediaContinuationOriginal(audio, outputFetcher(ready));
  assert.throws(() => stageAudioVideoHandoff(session, 'owner', exact, fast.engine, 'ref2v', 'uid'));
  assert.throws(() => stageAudioVideoHandoff(session, 'owner', exact, engine('reference'), 'a2v', 'uid'));
  assert.equal(storage.size, 0);
  assert.equal(stageAudioVideoHandoff(session, 'owner', exact, fast.engine, 'a2v', 'uid'), '/app?media=uid&engine=ltx-2-5-fast&mode=a2v');
  assert.deepEqual(consumeMediaHandoff(session, 'owner', 'video', 'uid')?.ref, ready.ref);
});
