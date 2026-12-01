import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';

const bucket = 'test-video-storage';
const region = 'us-east-1';
const origin = 'https://' + bucket + '.s3.' + region + '.amazonaws.com';
const original = origin + '/renders/owner/portrait.mp4';
const expired = original + '?X-Amz-Date=20260101T000000Z&X-Amz-Expires=300';
const fresh = original + '?refreshed=true';
const initial = {
  status: 'completed',
  surface: 'video',
  jobId: 'portrait',
  result: { surface: 'video', videoUrl: expired },
  workspace: { url: 'https://maxvideoai.com/app?job=portrait' },
  library: { url: 'https://maxvideoai.com/app/library' },
  download: null,
};

test('a configured CDN and the signer regional URL refer to the same owned original', async () => {
  process.env.S3_BUCKET = bucket;
  process.env.S3_REGION = region;
  process.env.S3_PUBLIC_BASE_URL = 'https://media.example.test';
  process.env.MCP_ACQUISITION_SIGNING_SECRET = 'fixture-local-only-signing-key-with-at-least-32-bytes';
  process.env.S3_ACCESS_KEY_ID = 'fixture';
  process.env.S3_SECRET_ACCESS_KEY = 'test-only';
  const storage = await import('../frontend/server/storage-read');
  const widget = await import('../frontend/src/server/mcp/generation-result-app');
  const { resolveGenerationDownload } = await import('../frontend/src/server/mcp/tools/present-generation');
  const { getAgentGenerationStatus } = await import('../frontend/src/server/agent-api/generation-status');
  const principal = {
    userId: 'owner',
    clientId: 'reader',
    authMethod: 'oauth' as const,
    emailVerified: true,
  };
  const recovery = await getAgentGenerationStatus({ jobId: 'portrait' }, principal, {
    readStatus: async () => ({
      ...initial,
      status: 'completed',
      surface: 'video',
      progress: 100,
      currency: 'USD',
      priceCents: 33,
      message: null,
      paymentStatus: 'paid_wallet',
      retryAfterSeconds: null,
      result: {
        surface: 'video',
        videoUrl: 'https://media.example.test/renders/owner/portrait.mp4',
        previewUrl: null,
        thumbnailUrl: null,
        audioUrl: null,
      },
    }),
  });
  const signed = recovery.result?.surface === 'video' && recovery.result.videoUrl;
  assert.ok(signed);
  assert.equal(new URL(signed).origin, origin);
  assert.equal(
    storage.ownedMediaStorageKeyForUrl({ url: signed, userId: 'owner' }),
    'renders/owner/portrait.mp4',
  );
  assert.equal(storage.ownedMediaStorageKeyForUrl({ url: signed, userId: 'someone-else' }), null);
  assert.ok(recovery.openUrl);
  const { deliverMcpMediaLink } = await import('../frontend/src/server/mcp/media-link-delivery');
  const mediaResponse = await deliverMcpMediaLink(
    new Request(recovery.openUrl + '&utm_source=chatgpt.com'),
    {
      readSource: async () => 'https://media.example.test/renders/owner/portrait.mp4',
    },
  );
  assert.equal(mediaResponse.status, 307);
  assert.equal(new URL(mediaResponse.headers.get('location')!).pathname, '/renders/owner/portrait.mp4');
  const {withChatGptVideoPlayback} = await import('../frontend/src/server/mcp/generation-playback');
  const presentation = withChatGptVideoPlayback(recovery, principal);
  assert.equal(presentation.openUrl, 'https://maxvideoai.com/app/library?view=review&kind=video&job=portrait');
  assert.equal(presentation.library.url, presentation.openUrl);
  assert.ok(presentation.result?.surface === 'video' && presentation.result.playbackVideoUrl);
  assert.equal(new URL(presentation.result.videoUrl).origin, 'https://maxvideoai.com');
  const playback = presentation.result.playbackVideoUrl;
  assert.equal(new URL(playback).origin, 'https://maxvideoai.com');
  const response = await deliverMcpMediaLink(new Request(playback, {headers: {range: 'bytes=0-1'}}), {
    readSource: async () => original,
    fetchObject: async (target, options) => {
      assert.equal(new URL(String(target)).origin, origin);
      assert.equal(new Headers(options?.headers).get('range'), 'bytes=0-1');
      assert.equal(options?.redirect, 'error');
      return new Response(new Uint8Array([0,24]), {status:206, headers:{
        'content-type':'video/mp4', 'content-length':'2', 'content-range':'bytes 0-1/5000', 'accept-ranges':'bytes',
      }});
    },
  });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('location'), null);
  assert.equal(response.headers.get('content-range'), 'bytes 0-1/5000');
  assert.deepEqual([...new Uint8Array(await response.arrayBuffer())], [0,24]);
  for (const [type, status] of [['application/octet-stream', 200], ['text/html', 404]] as const) {
    const file = await deliverMcpMediaLink(new Request(playback), {
      readSource: async () => original,
      fetchObject: async () => new Response(new Uint8Array([0,24]), {headers: {'Content-Type': type}}),
    });
    assert.equal(file.status, status);
    if (status === 200) assert.equal(file.headers.get('content-type'), 'video/mp4');
  }
  const frame = presentation.result.lastFrameUrl;
  assert.ok(frame);
  let decodes = 0;
  const frameDependencies = {
    readSource: async () => original,
    extractFrame: async (key: string) => {
      assert.equal(key, 'renders/owner/portrait.mp4');
      decodes++;
      return Buffer.from([255, 216, 255, 217]);
    },
  };
  const head = await deliverMcpMediaLink(new Request(frame, {method: 'HEAD'}), frameDependencies);
  assert.equal(head.status, 200);
  assert.equal(decodes, 0);
  const jpeg = await deliverMcpMediaLink(new Request(frame), frameDependencies);
  assert.equal(jpeg.status, 200);
  assert.equal(jpeg.headers.get('content-type'), 'image/jpeg');
  assert.match(jpeg.headers.get('content-disposition')!, /portrait-last-frame.jpg/);
  assert.deepEqual([...new Uint8Array(await jpeg.arrayBuffer())], [255, 216, 255, 217]);
  for (const source of [null, origin + '/renders/someone-else/portrait.mp4', origin + '/renders/owner/replacement.mp4']) {
    assert.equal((await deliverMcpMediaLink(new Request(frame), {...frameDependencies, readSource: async () => source})).status, 404);
  }
  assert.equal(decodes, 1);
  const download = await resolveGenerationDownload(recovery, principal, {});
  assert.ok(download);
  const url = new URL(download.url);
  assert.equal(url.origin + url.pathname, original);
  assert.match(url.searchParams.get('response-content-disposition') ?? '', /attachment.*portrait\.mp4/);
  // The host can fetch every URL advertised for a multi-rendition video on its approved origin.
  const sourceFor = (file: string) => origin + '/renders/owner/' + file;
  assert.ok(recovery.result?.surface === 'video');
  const rich = {...recovery, result: {...recovery.result,
    playbackVideoUrl: sourceFor('compatible.mp4'), thumbnailUrl: sourceFor('cover.webp'),
    previewUrl: sourceFor('short.mp4'), lastFrameUrl: sourceFor('end.jpg'),
  }};
  const connected = withChatGptVideoPlayback(rich, principal);
  assert.ok(connected.result?.surface === 'video');
  const media = connected.result;
  const attachment = await resolveGenerationDownload(rich, principal, {}, 'primary', 'openai-directory');
  const finalFrame = await resolveGenerationDownload(rich, principal, {}, 'last_frame', 'openai-directory');
  assert.ok(attachment && finalFrame);
  assert.ok(Date.parse(attachment.expiresAt) > Date.now());
  const cases = [
    [media.videoUrl, original, 'video/mp4', null],
    [media.playbackVideoUrl, rich.result.playbackVideoUrl, 'video/mp4', null],
    [media.thumbnailUrl, rich.result.thumbnailUrl, 'image/webp', null],
    [media.previewUrl, rich.result.previewUrl, 'video/mp4', null],
    [media.lastFrameUrl, rich.result.lastFrameUrl, 'image/jpeg', null],
    [attachment.url, original, 'video/mp4', 'attachment; filename="maxvideoai-portrait.mp4"'],
    [finalFrame.url, rich.result.lastFrameUrl, 'image/jpeg', 'attachment; filename="maxvideoai-portrait-last-frame.jpg"'],
  ] as const;
  const contents = Uint8Array.from([0,24,1,2]);
  for (const [link, stored, mime, disposition] of cases) {
    assert.ok(link);
    const parsed = new URL(link);
    assert.equal(parsed.origin, 'https://maxvideoai.com');
    for (const method of ['GET','HEAD']) {
      const file = await deliverMcpMediaLink(new Request(link, {method}), {
        readSource: async () => stored,
        fetchObject: async (target, options) => {
          assert.equal(new URL(String(target)).pathname, new URL(stored).pathname);
          assert.equal(options?.method, method);
          assert.equal(options?.redirect, 'error');
          return new Response(method === 'HEAD' ? null : contents, {headers: {'Content-Type':'application/octet-stream'}});
        },
      });
      assert.equal(file.status, 200);
      assert.equal(file.headers.get('location'), null);
      assert.equal(file.headers.get('content-type'), mime);
      assert.equal(file.headers.get('content-disposition'), disposition);
      assert.deepEqual(new Uint8Array(await file.arrayBuffer()), method === 'HEAD' ? new Uint8Array() : contents);
    }
    for (const unavailable of [null, sourceFor('replaced.mp4'), origin + '/renders/another/portrait.mp4']) {
      assert.equal((await deliverMcpMediaLink(new Request(link), {readSource: async () => unavailable})).status, 404);
    }
    parsed.pathname += '.html';
    assert.equal((await deliverMcpMediaLink(new Request(parsed))).status, 404);
  }
  for (const [link, stored] of [[media.thumbnailUrl!, rich.result.thumbnailUrl], [attachment.url, original]]) {
    const file = await deliverMcpMediaLink(new Request(link), {
      readSource: async () => stored,
      fetchObject: async () => new Response('<html>', {headers: {'content-type':'text/html'}}),
    });
    assert.equal(file.status, 404);
  }
  assert.ok(widget.generationResultAppResourceDomains().includes(origin));
  assert.ok(widget.generationResultAppRedirectDomains().includes(origin));
});

async function player(options: { lateGlobals?: boolean; decline?: boolean; failRead?: boolean; withFrame?: boolean; legacyV8?: boolean; linkOnly?: boolean } = {}) {
  const { buildGenerationResultAppHtml, buildGenerationResultAppV8Html } = await import('../frontend/src/server/mcp/generation-result-app');
  const calls: string[] = [];
  const files: Array<{ type: string; uri: string; name: string }> = [];
  const urls: string[] = [];
  const dom = new JSDOM(options.legacyV8 ? buildGenerationResultAppV8Html() : buildGenerationResultAppHtml(), {
    runScripts: 'dangerously',
    pretendToBeVisual: true,
    beforeParse(w) {
      w.HTMLMediaElement.prototype.load = () => {};
      w.HTMLMediaElement.prototype.pause = () => {};
      Object.defineProperty(w, 'openai', {
        value: {
          toolOutput: options.lateGlobals ? null : options.withFrame
            ? {...initial, result: {...initial.result, videoUrl: fresh, lastFrameUrl: 'https://maxvideoai.com/api/mcp/media?token=fixture'}}
            : initial,
          openExternal: ({ href }: { href: string }) => urls.push(href),
        },
      });
      w.postMessage = (msg) => {
        let result;
        if (msg.method === 'ui/initialize')
          result = { hostCapabilities: { ...(options.linkOnly ? {} : {downloadFile: {}}), serverTools: {} } };
        if (msg.method === 'ui/download-file') {
          files.push(...msg.params.contents);
          result = { isError: Boolean(options.decline) };
        }
        if (msg.method === 'tools/call') {
          calls.push(msg.params.name);
          assert.equal(msg.params.arguments.jobId, 'portrait');
          result = {
            structuredContent:
              msg.params.name === 'get_generation_status'
                ? options.failRead
                  ? null
                  : { ...initial, result: { surface: 'video', videoUrl: fresh } }
                : {
                    jobId: 'portrait',
                    download: {
                      url: msg.params.arguments.outputRole === 'last_frame' ? 'https://maxvideoai.com/api/mcp/media?token=frame' : original + '?disposition=attachment',
                      filename: msg.params.arguments.outputRole === 'last_frame' ? 'portrait-last-frame.jpg' : 'portrait.mp4',
                      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
                    },
                  },
          };
        }
        if (result)
          queueMicrotask(() =>
            w.dispatchEvent(
              new w.MessageEvent('message', { source: w, data: { jsonrpc: '2.0', id: msg.id, result } }),
            ),
          );
      };
    },
  });
  await new Promise((resolve) => setImmediate(resolve));
  return { dom, calls, files, urls };
}

test('reopening an expired portrait renews playback once and saves its exact original through the host', async (t) => {
  const { dom, calls, files, urls } = await player();
  t.after(() => dom.window.close());
  const video = dom.window.document.querySelector('video')!;
  assert.equal(video.src, fresh);
  assert.deepEqual(calls, ['get_generation_status']);
  (dom.window.document.getElementById('download') as HTMLButtonElement).click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(files.length, 1);
  assert.equal(files[0].uri, original + '?disposition=attachment');
  assert.equal(files[0].name, 'portrait.mp4');
  assert.deepEqual(urls, []);
});

test('the current video card shows only playback, original download and library actions', async (t) => {
  for (const withFrame of [true, false]) {
    const { dom } = await player({ withFrame });
    t.after(() => dom.window.close());
    const buttons = dom.window.document.querySelectorAll<HTMLButtonElement>('.action-buttons button');
    assert.deepEqual(Array.from(buttons, button => [button.id, button.disabled, button.hidden]), [
      ['open-video', false, false], ['download', false, false], ['open', false, false],
    ]);
    const shell = dom.window.getComputedStyle(dom.window.document.querySelector('.card')!);
    assert.equal(shell.borderRadius, '0');
    assert.equal(shell.boxShadow, 'none');
    assert.equal(dom.window.getComputedStyle(dom.window.document.body).padding, '0px');
  }
});

test('late ChatGPT globals restore the video and a declined download does not open a second destination', async (t) => {
  const { dom, files, urls } = await player({ lateGlobals: true, decline: true });
  t.after(() => dom.window.close());
  const w = dom.window;
  w.dispatchEvent(
    new w.CustomEvent('openai:set_globals', { detail: { globals: { toolOutput: initial } } }),
  );
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(w.document.querySelector('video')?.src, fresh);
  (w.document.getElementById('download') as HTMLButtonElement).click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(files.length, 1);
  assert.deepEqual(urls, []);
  assert.match(w.document.getElementById('feedback')?.textContent ?? '', /not completed/i);
});

test('the widget stops after one failed refresh and retries only on request', async (t) => {
  const { dom, calls } = await player({ failRead: true });
  t.after(() => dom.window.close());
  const w = dom.window;
  assert.deepEqual(calls, ['get_generation_status']);
  const reload = w.document.getElementById('reload') as HTMLButtonElement;
  assert.equal(reload.hidden, false);
  reload.click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(calls, ['get_generation_status', 'get_generation_status']);
});

test('Open video obtains a fresh media link, independently of opening the signed-in library', async (t) => {
  const { dom, urls, calls } = await player();
  t.after(() => dom.window.close());
  const openVideo = dom.window.document.getElementById('open-video') as HTMLButtonElement;
  assert.ok(openVideo);
  assert.equal(openVideo.hidden, false);
  openVideo.click();
  await new Promise((resolve) => setImmediate(resolve));
  assert.deepEqual(urls, [fresh]);
  assert.deepEqual(calls, ['get_generation_status', 'get_generation_status']);
});


test('in v8, a derived frame downloads as a JPEG and reuse opens the same job after login', async (t) => {
  const {dom, urls, files} = await player({withFrame: true, legacyV8: true});
  t.after(() => dom.window.close());
  for (const id of ['last-frame-download', 'last-frame-reuse']) {
    const button = dom.window.document.getElementById(id) as HTMLButtonElement;
    assert.equal(button.hidden || button.disabled, false);
    button.click();
    await new Promise(resolve => setImmediate(resolve));
  }
  assert.equal(files[0].name, 'portrait-last-frame.jpg');
  assert.deepEqual(urls, ['https://maxvideoai.com/app/library?view=review&kind=image&job=portrait']);
});

test('a host without native downloads receives only the original attachment link', async (t) => {
  const {dom, urls, files} = await player({linkOnly: true});
  t.after(() => dom.window.close());
  (dom.window.document.getElementById('download') as HTMLButtonElement).click();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(files, []);
  assert.deepEqual(urls, [original + '?disposition=attachment']);
});
