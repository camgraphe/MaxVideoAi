import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile, access } from 'node:fs/promises';
import { copyProviderVideoOriginal } from '../frontend/server/provider-video-original-copy';

test('direct provider copy retains every byte and removes only its temporary file', async () => {
  const bytes = new Uint8Array(100_000).map((_, i) => i % 251);
  let uploaded = '';
  const url = await copyProviderVideoOriginal(new Response(bytes, { headers: { 'content-length': String(bytes.length) } }), { jobId: 'job', userId: 'owner' }, {
    maxBytes: 200_000,
    upload: async params => {
      assert.equal(params.sizeBytes, bytes.length);
      assert.equal(params.userId, 'owner');
      uploaded = params.path;
      assert.deepEqual(new Uint8Array(await readFile(params.path)), bytes);
      return { url: 'https://example.test/original.mp4', key: 'renders/owner/original' };
    },
  });
  assert.equal(url, 'https://example.test/original.mp4');
  await assert.rejects(access(uploaded));
});

test('over-budget and truncated downloads cannot publish an incomplete original', async () => {
  let uploads = 0;
  const deps = { maxBytes: 100, upload: async () => { uploads++; return { url: '', key: '' }; } };
  await assert.rejects(copyProviderVideoOriginal(new Response(new Uint8Array(101)), { jobId: 'job' }, deps), /budget/);
  await assert.rejects(copyProviderVideoOriginal(new Response(new Uint8Array(10), { headers: { 'content-length': '20' } }), { jobId: 'job' }, deps), /incomplete/);
  assert.equal(uploads, 0);
});

test('captures exact measurements of bytes uploaded and failure does not invalidate copy', async () => {
  for (const fails of [false, true]) {
    let facts: { durationSec: number; original: { url: string; sizeBytes: number; sha256: string } } | null = null;
    const url = await copyProviderVideoOriginal(new Response(new Uint8Array([1, 2, 3])), {
      jobId: 'job', userId: 'owner', onVideoMediaFacts: (value) => { facts = value; },
    }, { maxBytes: 100, upload: async () => ({ url: 'https://owned.test/original.mp4', key: 'key' }),
      probe: async (file) => {
        assert.deepEqual([...await readFile(file)], [1, 2, 3]);
        if (fails) throw new Error('Probe unavailable');
        return { streams: [{ codec_type: 'video', duration: '15.001' }], format: { duration: '15.001' } };
      },
    });
    assert.equal(url, 'https://owned.test/original.mp4');
    if (fails) assert.equal(facts, null);
    else {
      assert.equal(facts!.durationSec, 15.001);
      assert.equal(facts!.original.url, url);
      assert.equal(facts!.original.sizeBytes, 3);
      assert.equal(facts!.original.sha256.length, 64);
    }
  }
});

test('private disk transfer qualifies a real video before any PUT and reuses its probe for facts', async () => {
  const { probeGeneratedVideoFile } = await import('../frontend/server/media/generated-video-facts');
  const video = Uint8Array.from(await readFile('tests/fixtures/studio-media/pattern-a.mp4'));
  const image = Uint8Array.from(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=', 'base64'));
  for (const [kind, bytes] of [
    ['error-document', new TextEncoder().encode('{"error":"File temporarily unavailable"}')],
    ['image', image], ['cover-art', video], ['video', video],
  ] as const) {
    const steps: string[] = [];
    let dimensions: { width: number; height: number } | undefined;
    let persistedKeys: string[] = [];
    // A provider CDN may use this content type and omit Content-Length even when it returns an error.
    const response = new Response(bytes, { headers: { 'content-type': 'application/octet-stream' } });
    const copy = copyProviderVideoOriginal(response, {
      jobId: 'private-test', userId: 'owner', ownedPrivateOutput: true,
      onVideoMediaFacts: (facts, measured) => {
        steps.push('facts');
        dimensions = measured;
        persistedKeys = Object.keys(facts);
      },
    }, {
      maxBytes: video.length,
      probe: async (file, format) => {
        assert.equal(format, 'mp4');
        steps.push('probe');
        if (kind === 'cover-art') return { streams: [{ codec_type: 'video', disposition: { attached_pic: 1 } }, { codec_type: 'audio' }] };
        return probeGeneratedVideoFile(file, format);
      },
      upload: async (params) => {
        steps.push('put');
        assert.deepEqual(await readFile(params.path), Buffer.from(bytes));
        return { url: 'https://owned.test/original.mp4', key: 'key' };
      },
    });
    if (kind === 'video') {
      assert.equal(await copy, 'https://owned.test/original.mp4');
      assert.deepEqual(steps, ['probe', 'put', 'facts']);
      assert.deepEqual(dimensions, { width: 320, height: 180 });
      assert.equal(persistedKeys.includes('width') || persistedKeys.includes('height') || persistedKeys.includes('dimensions'), false);
    } else {
      await assert.rejects(copy, /video stream/);
      assert.deepEqual(steps, ['probe']);
    }
  }
});

test('dimensions use the first real video track and never mix partial dimensions with the cover art', async () => {
  const { publishVideoFacts } = await import('../frontend/server/media/generated-video-facts');
  const cover = { codec_type: 'video', width: 256, height: 256, disposition: { attached_pic: 1 } };
  const original = { url: 'https://owned.test/original.mp4', sha256: 'a'.repeat(64), sizeBytes: 123 };
  for (const [width, height, expected] of [[320, 180, { width: 320, height: 180 }], [320, 0, undefined],
    [undefined, 180, undefined], [-1, 180, undefined], [320.5, 180, undefined]] as const) {
    const seen: unknown[] = [];
    publishVideoFacts({ streams: [cover, { codec_type: 'video', duration: '6', width, height }] }, original,
      (facts, dimensions) => { seen.push({ dimensions, duration: facts.durationSec }); });
    assert.deepEqual(seen, [{ dimensions: expected, duration: 6 }]);
  }
});

test('private disk copy accepts a valid fragmented MP4 with no declared frame count', async () => {
  const { execFileSync } = await import('node:child_process');
  const { createRequire } = await import('node:module');
  const { resolve } = await import('node:path');
  const { ensureExecutableFfmpegPath } = await import('../frontend/server/ffmpeg-runtime');
  const { path: installed } = createRequire(resolve('frontend/package.json'))('@ffmpeg-installer/ffmpeg') as { path: string };
  const mp4 = execFileSync(await ensureExecutableFfmpegPath(installed), [
    '-v', 'error', '-i', 'tests/fixtures/studio-media/pattern-a.mp4', '-map', '0:v:0', '-c', 'copy',
    '-movflags', 'frag_keyframe+empty_moov', '-f', 'mp4', 'pipe:1',
  ]);
  let uploads = 0;
  const url = await copyProviderVideoOriginal(new Response(Uint8Array.from(mp4)), {
    jobId: 'private-fragment', userId: 'owner', ownedPrivateOutput: true,
  }, {
    maxBytes: mp4.length,
    upload: async (params) => {
      assert.deepEqual(await readFile(params.path), mp4);
      uploads++;
      return { key: 'valid', url: 'https://owned.test/valid.mp4' };
    },
  });
  assert.equal(uploads, 1);
  assert.equal(url, 'https://owned.test/valid.mp4');
});
