import assert from 'node:assert/strict';
import { constants as fsConstants } from 'node:fs';
import { access, copyFile, mkdtemp, open, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { ensureExecutableFfmpegPath } from '../frontend/server/ffmpeg-runtime.ts';
import type { EnsureFastStartVideoDependencies } from '../frontend/server/video-faststart.ts';

const DURABLE_URL = 'https://durable.example.test/video.mp4';
const SOURCE_URL = 'https://provider.example.test/video.mp4';
const BODY_BYTES = Uint8Array.from([
  0, 0, 0, 24,
  102, 116, 121, 112,
  105, 115, 111, 109,
  0, 0, 2, 0,
  105, 115, 111, 109,
  105, 115, 111, 50,
]);

type TimerCallback = (...args: unknown[]) => void;

class ManualTimerScheduler {
  private nowMs = 0;
  private nextId = 1;
  private readonly timers = new Map<number, { atMs: number; callback: TimerCallback; args: unknown[] }>();

  readonly setTimeout = ((callback: TimerCallback, delayMs = 0, ...args: unknown[]) => {
    const id = this.nextId++;
    this.timers.set(id, {
      atMs: this.nowMs + Math.max(0, Number(delayMs) || 0),
      callback,
      args,
    });
    return id;
  }) as unknown as typeof setTimeout;

  readonly clearTimeout = ((handle?: ReturnType<typeof setTimeout>) => {
    this.timers.delete(Number(handle));
  }) as typeof clearTimeout;

  advanceBy(durationMs: number) {
    const targetMs = this.nowMs + durationMs;
    while (true) {
      const next = [...this.timers.entries()]
        .filter(([, timer]) => timer.atMs <= targetMs)
        .sort((left, right) => left[1].atMs - right[1].atMs || left[0] - right[0])[0];
      if (!next) break;
      const [id, timer] = next;
      this.timers.delete(id);
      this.nowMs = timer.atMs;
      timer.callback(...timer.args);
    }
    this.nowMs = targetMs;
  }
}

type DelayedBodyFetch = {
  fetchFn: typeof fetch;
  bodyStarted: Promise<void>;
  completeBody: () => void;
  getSignal: () => AbortSignal | null;
};

function createDelayedBodyFetch(): DelayedBodyFetch {
  let resolveBodyStarted!: () => void;
  let resolveBody!: (value: ArrayBuffer) => void;
  let rejectBody!: (reason: unknown) => void;
  let settled = false;
  let signal: AbortSignal | null = null;
  const bodyStarted = new Promise<void>((resolve) => {
    resolveBodyStarted = resolve;
  });
  const body = new Promise<ArrayBuffer>((resolve, reject) => {
    resolveBody = resolve;
    rejectBody = reject;
  });

  const fetchFn = (async (_input: string | URL | Request, init?: RequestInit) => {
    signal = init?.signal ?? null;
    signal?.addEventListener(
      'abort',
      () => {
        if (settled) return;
        settled = true;
        const error = new Error('This operation was aborted');
        error.name = 'AbortError';
        rejectBody(error);
      },
      { once: true }
    );
    return {
      ok: true,
      status: 200,
      headers: new Headers({
        'content-length': String(BODY_BYTES.byteLength),
        'content-type': 'video/mp4',
      }),
      arrayBuffer: () => {
        resolveBodyStarted();
        return body;
      },
    } as Response;
  }) as typeof fetch;

  return {
    fetchFn,
    bodyStarted,
    completeBody: () => {
      if (settled) return;
      settled = true;
      resolveBody(BODY_BYTES.slice().buffer);
    },
    getSignal: () => signal,
  };
}

async function loadEnsureFastStartVideo() {
  const module = await import('../frontend/server/video-faststart');
  return module.ensureFastStartVideo;
}

function installControlledBoundaries(scheduler: ManualTimerScheduler, delayedFetch: DelayedBodyFetch) {
  const original = {
    fetch: globalThis.fetch,
    setTimeout: globalThis.setTimeout,
    clearTimeout: globalThis.clearTimeout,
    warn: console.warn,
  };
  globalThis.fetch = delayedFetch.fetchFn;
  globalThis.setTimeout = scheduler.setTimeout;
  globalThis.clearTimeout = scheduler.clearTimeout;
  console.warn = () => undefined;
  return () => {
    globalThis.fetch = original.fetch;
    globalThis.setTimeout = original.setTimeout;
    globalThis.clearTimeout = original.clearTimeout;
    console.warn = original.warn;
  };
}

function createDependencies(delayedFetch: DelayedBodyFetch, uploaded: Buffer[]): EnsureFastStartVideoDependencies {
  return {
    fetchFn: delayedFetch.fetchFn,
    isStorageConfiguredFn: () => true,
    isStorageUrlFn: () => false,
    getFfmpegPathFn: () => '/test/ffmpeg',
    ensureExecutableFfmpegPathFn: async (path) => path,
    runFastStartFn: async (_ffmpegPath, inputPath, outputPath) => {
      await copyFile(inputPath, outputPath);
    },
    uploadFileBufferFn: async ({ data }) => {
      uploaded.push(data);
      return { key: 'durable/test-video.mp4', url: DURABLE_URL };
    },
  };
}

test('copies a non-executable ffmpeg binary to an executable temp path', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'mv-ffmpeg-test-'));
  try {
    const source = path.join(dir, 'ffmpeg');
    await writeFile(source, '#!/bin/sh\nexit 0\n', { mode: 0o644 });

    const executable = await ensureExecutableFfmpegPath(source);

    assert.notEqual(executable, source);
    await access(executable, fsConstants.X_OK);
    assert.equal((await stat(executable)).isFile(), true);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('server ffmpeg callers normalize the packaged binary before execFile', async () => {
  const ffmpegCallers = [
    'frontend/server/thumbnails.ts',
    'frontend/server/video-keyframes.ts',
    'frontend/server/video-preview.ts',
    'frontend/server/upload-thumbnails.ts',
    'frontend/src/server/audio/media.ts',
    'frontend/server/video-faststart.ts',
  ];

  for (const relativePath of ffmpegCallers) {
    const source = await readFile(path.join(process.cwd(), relativePath), 'utf8');
    assert.match(source, /ensureExecutableFfmpegPath/, `${relativePath} should normalize ffmpeg permissions`);
  }
});

test('a valid body completing after 45 seconds still reaches durable upload', { concurrency: false }, async () => {
  const ensureFastStartVideo = await loadEnsureFastStartVideo();
  const scheduler = new ManualTimerScheduler();
  const delayedFetch = createDelayedBodyFetch();
  const uploaded: Buffer[] = [];
  const restore = installControlledBoundaries(scheduler, delayedFetch);
  let resultPromise: Promise<string | null> | null = null;

  try {
    resultPromise = ensureFastStartVideo(
      { jobId: 'test-slow-valid-body', userId: 'test-user', videoUrl: SOURCE_URL },
      createDependencies(delayedFetch, uploaded)
    );
    await delayedFetch.bodyStarted;

    scheduler.advanceBy(50_000);
    delayedFetch.completeBody();

    assert.equal(await resultPromise, DURABLE_URL);
    assert.equal(uploaded.length, 1);
    assert.deepEqual(uploaded[0], Buffer.from(BODY_BYTES));
  } finally {
    await resultPromise?.catch(() => null);
    restore();
  }
});

test('a body exceeding the 120 second budget is aborted before upload', { concurrency: false }, async () => {
  const ensureFastStartVideo = await loadEnsureFastStartVideo();
  const scheduler = new ManualTimerScheduler();
  const delayedFetch = createDelayedBodyFetch();
  const uploaded: Buffer[] = [];
  const restore = installControlledBoundaries(scheduler, delayedFetch);
  let resultPromise: Promise<string | null> | null = null;

  try {
    resultPromise = ensureFastStartVideo(
      { jobId: 'test-over-budget-body', userId: 'test-user', videoUrl: SOURCE_URL },
      createDependencies(delayedFetch, uploaded)
    );
    await delayedFetch.bodyStarted;

    scheduler.advanceBy(119_999);
    assert.equal(delayedFetch.getSignal()?.aborted, false);

    scheduler.advanceBy(1);
    assert.equal(await resultPromise, null);
    assert.equal(uploaded.length, 0);
  } finally {
    await resultPromise?.catch(() => null);
    restore();
  }
});

test('measures the remuxed uploaded original and probe failure keeps the durable URL', async () => {
  const ensureFastStartVideo = await loadEnsureFastStartVideo();
  for (const fails of [false, true]) {
    let captured: { durationSec: number } | null = null;
    const remuxed = Buffer.from('remuxed output');
    const result = await ensureFastStartVideo({ jobId: 'measured-job', userId: 'owner', videoUrl: SOURCE_URL,
      onVideoMediaFacts: (facts) => { captured = facts; } }, {
      fetchFn: async () => new Response(BODY_BYTES, { headers: { 'content-length': String(BODY_BYTES.length), 'content-type': 'video/mp4' } }),
      isStorageConfiguredFn: () => true, isStorageUrlFn: () => false, getFfmpegPathFn: () => '/fixture/ffmpeg',
      ensureExecutableFfmpegPathFn: async (file) => file,
      runFastStartFn: async (_binary, _input, output) => { await writeFile(output, remuxed); },
      uploadFileBufferFn: async ({ data }) => { assert.deepEqual(data, remuxed); return { url: DURABLE_URL, key: 'key' }; },
      probeVideoFileFn: async (file) => {
        assert.deepEqual(await readFile(file), remuxed);
        if (fails) throw new Error('Unavailable');
        return { streams: [{ codec_type: 'video', duration: '15.001' }] };
      },
    });
    assert.equal(result, DURABLE_URL);
    assert.equal(captured?.durationSec ?? null, fails ? null : 15.001);
  }
});

test('private HappyWan keeps the verified source bytes when the optional remux fails', async (t) => {
  const ensure = await loadEnsureFastStartVideo();
  const { probeGeneratedVideoFile } = await import('../frontend/server/media/generated-video-facts');
  const validSource = Uint8Array.from(await readFile('tests/fixtures/studio-media/pattern-a.mp4'));
  const logs: unknown[][] = [];
  t.mock.method(console, 'info', (...args: unknown[]) => logs.push(args));
  t.mock.method(console, 'warn', (...args: unknown[]) => logs.push(args));
  for (const validVideo of [true, false]) {
    const original = validVideo ? validSource : BODY_BYTES;
    const uploads: Buffer[] = [];
    let measuredBytes: number | null = null;
    let reads = 0;
    let probes = 0;
    let remuxBudget: number | undefined;
    const result = await ensure({ jobId: 'private-test', userId: 'owner', videoUrl: SOURCE_URL + '?signature=secret',
      ownedPrivateOutput: true, onVideoMediaFacts: (facts) => { measuredBytes = facts.original.sizeBytes; } }, {
      fetchFn: async () => { reads++; return new Response(original, { headers: { 'content-length': String(original.length) } }); },
      isStorageConfiguredFn: () => true, isStorageUrlFn: () => false, getFfmpegPathFn: () => '/test/ffmpeg',
      ensureExecutableFfmpegPathFn: async (file) => file,
      runFastStartFn: async (_tool, _input, _output, privateMp4) => {
        remuxBudget = privateMp4?.timeoutMs;
        throw new Error('remux error /private/path signature=secret');
      },
      probeVideoFileFn: async (file, format) => {
        probes++;
        assert.equal(format, 'mp4');
        assert.deepEqual(await readFile(file), Buffer.from(original));
        return probeGeneratedVideoFile(file, format);
      },
      uploadFileBufferFn: async (params) => {
        assert.equal(params.prefix, 'editorial/drafts/owned-media/by-content');
        assert.notEqual(params.userId, 'owner');
        assert.equal(params.acl, null);
        assert.equal(params.cacheControl, 'private, no-store');
        assert.equal(params.fileName, 'private-test-original.mp4');
        assert.ok(params.signal);
        uploads.push(params.data);
        return { url: DURABLE_URL, key: 'key' };
      },
    });
    assert.equal(result, validVideo ? DURABLE_URL : null);
    assert.deepEqual(uploads, validVideo ? [Buffer.from(original)] : []);
    assert.equal(probes, 1);
    assert.equal(measuredBytes, validVideo ? original.length : null);
    assert.equal(reads, 1);
    assert.equal(remuxBudget, 15_000);
  }
  const output = JSON.stringify(logs);
  assert.doesNotMatch(output, /provider\.example|signature=secret|\/private\/path/);
  for (const [phase, timeoutMs] of [['headers', 45_000], ['body', 120_000], ['remux', 15_000], ['validation', 12_000], ['upload', 60_000]]) {
    assert.ok(logs.some(([, entry]) => {
      const record = entry as {phase?: string; timeoutMs?: number} | null;
      return record?.phase === phase && record?.timeoutMs === timeoutMs;
    }), String(phase));
  }
});

test('private large declared body streams to disk and aborts no provider read during durable upload', async (t) => {
  const ensure = await loadEnsureFastStartVideo();
  const { copyProviderVideoOriginal } = await import('../frontend/server/provider-video-original-copy');
  const previous = process.env.VIDEO_FASTSTART_MAX_BYTES;
  delete process.env.VIDEO_FASTSTART_MAX_BYTES;
  t.after(() => { if (previous === undefined) delete process.env.VIDEO_FASTSTART_MAX_BYTES; else process.env.VIDEO_FASTSTART_MAX_BYTES = previous; });
  const scheduler = new ManualTimerScheduler();
  t.mock.method(globalThis, 'setTimeout', scheduler.setTimeout);
  t.mock.method(globalThis, 'clearTimeout', scheduler.clearTimeout);
  let uploaded = false;
  let probes = 0;
  let providerSignal: AbortSignal | undefined;
  // One byte beyond the real default remux threshold. Keep the synthetic source and verification bounded in memory.
  const length = 80 * 1024 * 1024 + 1;
  const chunk = new Uint8Array(1024 * 1024).fill(0xab);
  const firstChunk = chunk.slice();
  firstChunk.set(BODY_BYTES);
  let emitted = 0;
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (emitted === length) return controller.close();
      const packet = emitted === 0 ? firstChunk : chunk;
      const next = packet.subarray(0, Math.min(packet.length, length - emitted));
      controller.enqueue(next);
      emitted += next.length;
    },
  });
  const source = new Response(stream, { headers: { 'content-length': String(length), 'content-type': 'video/mp4' } });
  t.mock.method(source, 'arrayBuffer', () => assert.fail('large provider originals may never be buffered'));
  const result = await ensure({ jobId: 'large-job', userId: 'owner', videoUrl: SOURCE_URL, ownedPrivateOutput: true }, {
    fetchFn: async (_url, init) => { providerSignal = init?.signal ?? undefined; return source; },
    isStorageConfiguredFn: () => true, isStorageUrlFn: () => false, getFfmpegPathFn: () => '/test/ffmpeg',
    runFastStartFn: async () => assert.fail('large originals must bypass remux'),
    copyProviderVideoOriginalFn: (res, options) => copyProviderVideoOriginal(res, options, { maxBytes: length,
      probe: async (file) => {
        probes++;
        assert.equal((await stat(file)).size, length);
        scheduler.advanceBy(120_000);
        assert.equal(providerSignal?.aborted, false, 'body deadline ended before local verification');
        return { streams: [{ codec_type: 'video', duration: '42', nb_read_packets: '1008' }] };
      }, upload: async (params) => {
      assert.equal(probes, 1, 'the disk original must be qualified before PUT');
      assert.equal(params.sizeBytes, length);
      const file = await open(params.path, 'r');
      try {
        assert.equal((await file.stat()).size, length);
        const last = Buffer.alloc(1);
        assert.equal((await file.read(last, 0, 1, length - 1)).bytesRead, 1);
        assert.equal(last[0], 0xab);
      } finally { await file.close(); }
      assert.equal(params.signal?.aborted, false);
      scheduler.advanceBy(60_000);
      assert.equal(params.signal?.aborted, true, 'the disk PUT has its own deadline');
      scheduler.advanceBy(60_000);
      assert.equal(providerSignal?.aborted, false, 'body clock ended with the completed download');
      uploaded = true;
      throw new Error('Storage aborted');
    } }),
  });
  assert.equal(result, null);
  assert.equal(uploaded, true);
  assert.equal(probes, 1);
});

test('private HappyWan logs the 45 second header timeout without disclosure or reading the body', async (t) => {
  const ensure = await loadEnsureFastStartVideo();
  const scheduler = new ManualTimerScheduler();
  t.mock.method(globalThis, 'setTimeout', scheduler.setTimeout);
  t.mock.method(globalThis, 'clearTimeout', scheduler.clearTimeout);
  const logs: unknown[][] = [];
  t.mock.method(console, 'info', (...args: unknown[]) => logs.push(args));
  t.mock.method(console, 'warn', (...args: unknown[]) => logs.push(args));
  let signal: AbortSignal | undefined;
  const result = ensure({ jobId: 'stalled-job', userId: 'owner', videoUrl: SOURCE_URL + '?signed=private', ownedPrivateOutput: true }, {
    fetchFn: (_url, init) => new Promise((_res, reject) => {
      signal = init?.signal ?? undefined;
      signal?.addEventListener('abort', () => reject(new Error('signed=private')));
    }),
    isStorageConfiguredFn: () => true, isStorageUrlFn: () => false, getFfmpegPathFn: () => '/test/ffmpeg',
  });
  scheduler.advanceBy(44_999);
  assert.equal(signal?.aborted, false);
  scheduler.advanceBy(1);
  assert.equal(await result, null);
  const failure = logs.at(-1)?.[1] as { phase: string; timeoutMs: number; timedOut: boolean };
  assert.deepEqual([failure.phase, failure.timeoutMs, failure.timedOut], ['headers', 45_000, true]);
  assert.doesNotMatch(JSON.stringify(logs), /signed=private|provider\.example|"body"|"upload"/);
});

test('a short or overlong private body cannot enter remux or upload', async (t) => {
  const ensure = await loadEnsureFastStartVideo();
  t.mock.method(console, 'info', () => {});
  t.mock.method(console, 'warn', () => {});
  let remuxes = 0;
  let uploads = 0;
  for (const declared of [BODY_BYTES.length - 1, BODY_BYTES.length + 1]) {
    const result = await ensure({ jobId: 'private-test', userId: 'owner', videoUrl: SOURCE_URL, ownedPrivateOutput: true }, {
      fetchFn: async () => new Response(BODY_BYTES, { headers: { 'content-length': String(declared) } }),
      isStorageConfiguredFn: () => true, isStorageUrlFn: () => false, getFfmpegPathFn: () => '/test/ffmpeg',
      ensureExecutableFfmpegPathFn: async file => file,
      runFastStartFn: async () => { remuxes++; },
      uploadFileBufferFn: async () => { uploads++; return { url: DURABLE_URL, key: 'key' }; },
    });
    assert.equal(result, null);
  }
  assert.equal(remuxes, 0);
  assert.equal(uploads, 0);
});

test('private delivery cannot publish a CDN error document or a partial HTTP response as the original', async (t) => {
  const ensure = await loadEnsureFastStartVideo();
  t.mock.method(console, 'info', () => {});
  t.mock.method(console, 'warn', () => {});
  let copies = 0;
  for (const response of [
    new Response('<html>unavailable</html>', { headers: { 'content-type': 'text/html' } }),
    new Response(BODY_BYTES, { status: 206, headers: { 'content-type': 'video/mp4', 'content-range': 'bytes 0-23/12345' } }),
  ]) {
    const result = await ensure({ jobId: 'private-test', userId: 'owner', videoUrl: SOURCE_URL, ownedPrivateOutput: true }, {
      fetchFn: async () => response, isStorageConfiguredFn: () => true, isStorageUrlFn: () => false,
      getFfmpegPathFn: () => null, copyProviderVideoOriginalFn: async () => { copies++; return DURABLE_URL; },
    });
    assert.equal(result, null);
  }
  assert.equal(copies, 0);
});

test('private delivery replaces a nonempty invalid remux with its verified source and probes each artifact once', async (t) => {
  const ensure = await loadEnsureFastStartVideo();
  const { probeGeneratedVideoFile } = await import('../frontend/server/media/generated-video-facts');
  const bytes = Uint8Array.from(await readFile('tests/fixtures/studio-media/pattern-a.mp4'));
  const phases: string[] = [];
  t.mock.method(console, 'info', (_tag, entry) => { phases.push(entry.phase); });
  t.mock.method(console, 'warn', () => {});
  const probes: string[] = [];
  let reads = 0;
  let stored: Buffer | null = null;
  let size: number | null = null;
  let dimensions: { width: number; height: number } | undefined;
  const result = await ensure({
    jobId: 'private-test', userId: 'owner', videoUrl: SOURCE_URL, ownedPrivateOutput: true,
    onVideoMediaFacts: (facts, measured) => { size = facts.original.sizeBytes; dimensions = measured; },
  }, {
    fetchFn: async () => { reads++; return new Response(bytes, { headers: { 'content-length': String(bytes.length) } }); },
    isStorageConfiguredFn: () => true, isStorageUrlFn: () => false, getFfmpegPathFn: () => '/test/ffmpeg',
    ensureExecutableFfmpegPathFn: async file => file,
    runFastStartFn: async (_tool, _input, output) => { await writeFile(output, 'incomplete nonempty remux'); },
    probeVideoFileFn: async (file, format) => { probes.push(path.basename(file)); return probeGeneratedVideoFile(file, format); },
    uploadFileBufferFn: async ({ data }) => { stored = data; return { url: DURABLE_URL, key: 'key' }; },
  });
  assert.equal(result, DURABLE_URL);
  assert.equal(reads, 1);
  assert.deepEqual(stored, Buffer.from(bytes));
  assert.equal(size, bytes.length);
  assert.deepEqual(dimensions, { width: 320, height: 180 });
  assert.deepEqual(probes, ['faststart.mp4', 'source.mp4']);
  assert.deepEqual(phases, ['headers', 'body', 'remux', 'validation', 'validation', 'upload']);
});

test('real private remux accepts MP4 and refuses still images returned as HTTP 200 from a video URL', async (t) => {
  const ensure = await loadEnsureFastStartVideo();
  t.mock.method(console, 'info', () => {});
  t.mock.method(console, 'warn', () => {});
  for (const [file, accepted] of [
    ['frontend/public/favicon-32x32.png', false],
    ['frontend/public/models/seedance-2-5-launch.jpg', false],
    ['tests/fixtures/studio-media/pattern-a.mp4', true],
  ] as const) {
    await t.test(path.basename(file), async () => {
      const bytes = Uint8Array.from(await readFile(file));
      let uploads = 0;
      const result = await ensure({ jobId: 'private-test', userId: 'owner', videoUrl: SOURCE_URL, ownedPrivateOutput: true }, {
        isStorageUrlFn: () => false, isStorageConfiguredFn: () => true,
        fetchFn: async () => new Response(bytes, { status: 200, headers: {
          'content-length': String(bytes.length), 'content-type': 'application/octet-stream',
        } }),
        uploadFileBufferFn: async () => { uploads++; return { url: DURABLE_URL, key: 'key' }; },
      });
      assert.equal(uploads, accepted ? 1 : 0);
      assert.equal(result, accepted ? DURABLE_URL : null);
    });
  }
});

test('private delivery refuses empty or partial mdat even when the HTTP body exactly matches its declared length', async (t) => {
  const ensure = await loadEnsureFastStartVideo();
  t.mock.method(console, 'info', () => {});
  t.mock.method(console, 'warn', () => {});
  const source = await readFile('tests/fixtures/studio-media/pattern-a.mp4');
  const mediaData = source.indexOf('mdat');
  assert.ok(mediaData > source.indexOf('moov') && source.indexOf('moov') > 0);
  for (const [label, end] of [['no packets', mediaData + 4], ['partial packets', Math.floor(source.length / 2)]] as const) {
    const bytes = Uint8Array.from(source.subarray(0, end));
    for (const allowRemux of [true, false]) await t.test(label + (allowRemux ? ' buffered' : ' disk'), async () => {
      const { copyProviderVideoOriginal } = await import('../frontend/server/provider-video-original-copy');
      let puts = 0;
      const upload = async () => { puts++; return { url: DURABLE_URL, key: 'key' }; };
      const result = await ensure({ jobId: 'private-test', userId: 'owner', videoUrl: SOURCE_URL, ownedPrivateOutput: true }, {
        fetchFn: async () => {
          const headers = new Headers({ 'content-type': 'video/mp4' });
          headers.set('content-length', String(bytes.length));
          return new Response(bytes, { headers });
        },
        isStorageConfiguredFn: () => true, isStorageUrlFn: () => false,
        ...(allowRemux ? {} : { getFfmpegPathFn: () => null }),
        uploadFileBufferFn: upload,
        copyProviderVideoOriginalFn: (res, options) => copyProviderVideoOriginal(res, options, { maxBytes: source.length, upload }),
      });
      assert.equal(puts, 0);
      assert.equal(result, null);
    });
  }
});
