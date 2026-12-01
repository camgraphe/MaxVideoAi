/** The current renderer shares the card's markup with the frozen v7 resource. */
export function currentGenerationResultDocument(previousDocument: string): string {
  return previousDocument
    .replace('<div class="action-buttons">', '<div class="action-buttons"><button class="secondary" type="button" id="open-video" hidden>Open video</button>')
    .replace('<footer class="actions">', `<div aria-live="polite">
        <span class="saved" id="feedback"></span>
        <button type="button" class="secondary" id="reload" hidden>Reload video</button>
      </div>
      <footer class="actions">`)
    .replace(/<script>[\s\S]*?<\/script>/u, () => '<script>' + playerScript + '</script>');
}

const playerScript = String.raw`
const byId = (id) => document.getElementById(id);
const video = byId('video'),
  audio = byId('audio'),
  image = byId('image');
const downloadButton = byId('download'),
  reuseButton = byId('reuse'),
  openButton = byId('open');
const frameDownload = byId('last-frame-download'),
  frameReuse = byId('last-frame-reuse');
const feedback = byId('feedback'),
  reload = byId('reload');
const record = (value) => (value && typeof value === 'object' && !Array.isArray(value) ? value : null);
let current = null,
  hostCapabilities = {},
  initialized = false,
  disposed = false;
let nextId = 1,
  lastSize = '',
  observer = null;
const pending = new Map();

function safeUrl(value) {
  if (typeof value !== 'string' || value.length > 8192) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password && !parsed.hash
      ? parsed.href
      : null;
  } catch {
    return null;
  }
}

function buildResultLibraryUrl(libraryUrl, jobId, resultSurface) {
  if (!libraryUrl || !jobId || !['image', 'video', 'audio'].includes(resultSurface)) return null;
  const url = new URL('/app/library', libraryUrl);
  url.searchParams.set('view', 'review');
  url.searchParams.set('kind', resultSurface);
  url.searchParams.set('job', jobId);
  return url.href;
}

function reuseDestination(workspace, jobId, surface) {
  if (!workspace || !jobId || !['image', 'video', 'audio'].includes(surface)) return null;
  const url = new URL(workspace);
  if (
    ![
      'https://maxvideoai.com',
      'https://maxvideoai-mcp-staging.vercel.app',
      'https://openai-review.maxvideoai.com',
    ].includes(url.origin)
  )
    return null;
  url.pathname = surface === 'video' ? '/app' : '/app/' + surface;
  url.search = '';
  url.searchParams.set('job', jobId);
  if (surface === 'audio') url.searchParams.set('reuse', '1');
  return url.href;
}

function request(method, params) {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error('Host did not respond'));
    }, 12000);
    pending.set(id, { resolve, reject, timeout });
    window.parent.postMessage({ jsonrpc: '2.0', id, method, params }, '*');
  });
}

async function callTool(name, args) {
  const result = window.openai?.callTool
    ? await window.openai.callTool(name, args)
    : await request('tools/call', { name, arguments: args });
  if (result?.isError) throw new Error('Tool unavailable');
  if (record(result?.structuredContent)) return result.structuredContent;
  const text = result?.content?.find((item) => item.type === 'text')?.text;
  return typeof text === 'string' ? record(JSON.parse(text)) : null;
}

function notify(method, params) {
  window.parent.postMessage({ jsonrpc: '2.0', method, params }, '*');
}

function resize() {
  if (!initialized || disposed) return;
  requestAnimationFrame(() => {
    const html = document.documentElement;
    const previous = html.style.height;
    html.style.height = 'max-content';
    const width = Math.ceil(window.innerWidth),
      height = Math.ceil(html.getBoundingClientRect().height);
    html.style.height = previous;
    const size = width + '/' + height;
    if (size !== lastSize) notify('ui/notifications/size-changed', { width, height });
    lastSize = size;
  });
}

function needsNewGrant(url) {
  if (!url) return false;
  const params = new URL(url).searchParams;
  const match = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(params.get('X-Amz-Date') || '');
  if (!match || !params.has('X-Amz-Expires')) return false;
  const start = Date.UTC(+match[1], +match[2] - 1, +match[3], +match[4], +match[5], +match[6]);
  return start + Number(params.get('X-Amz-Expires')) * 1000 <= Date.now() + 5000;
}

function videoSource(media) {
  return safeUrl(media?.playbackVideoUrl) || safeUrl(media?.videoUrl);
}

function showVideo(media) {
  video.hidden = false;
  if (safeUrl(media.thumbnailUrl)) video.poster = media.thumbnailUrl;
  else video.removeAttribute('poster');
  video.src = videoSource(media);
  video.load();
}

function cannotPlay() {
  feedback.textContent = 'The video could not be loaded. Reload it or download the original.';
  reload.hidden = false;
  resize();
}

async function readVideo(jobId) {
  const result = await callTool('get_generation_status', { jobId });
  const media = result?.result;
  if (
    result?.jobId !== jobId ||
    result?.status !== 'completed' ||
    media?.surface !== 'video' ||
    !videoSource(media) ||
    needsNewGrant(videoSource(media))
  )
    throw new Error('No current video');
  return result;
}

async function renewVideo(state) {
  if (!state || current !== state || state.loading || disposed) return;
  state.loading = true;
  state.attempted = true;
  reload.hidden = true;
  feedback.textContent = 'Loading video…';
  try {
    const result = await readVideo(state.jobId);
    if (state !== current || disposed) return;
    const media = result.result;
    state.videoUrl = videoSource(media);
    feedback.textContent = '';
    showVideo(media);
  } catch {
    if (state === current && !disposed) cannotPlay();
  } finally {
    state.loading = false;
  }
}

function restoreExpiredVideo() {
  if (
    current?.videoUrl &&
    !current.attempted &&
    needsNewGrant(current.videoUrl) &&
    (initialized || window.openai?.callTool)
  )
    void renewVideo(current);
}

function render(value) {
  const result = record(value);
  if (!result || disposed) return;
  const media = record(result.result);
  const download = record(result?.download);
  const isComplete = result?.status === 'completed';
  const jobId =
    typeof result.jobId === 'string' && result.jobId.trim() && result.jobId.length <= 256
      ? result.jobId
      : null;
  const libraryUrl = safeUrl(result.library?.url),
    workspace = safeUrl(result.workspace?.url);
  const videoUrl = isComplete && media?.surface === 'video' ? videoSource(media) : null;
  // Some hosts deliver their initial globals and the same tool notification.
  if (current?.jobId === jobId && current.input === JSON.stringify(result)) return;
  current = {
    input: JSON.stringify(result),
    jobId,
    videoUrl,
    download,
    loading: false,
    attempted: false,
    open: buildResultLibraryUrl(libraryUrl, result?.jobId, result?.surface) || workspace || libraryUrl,
    reuse: isComplete && reuseDestination(workspace, jobId, result.surface),
    frame:
      isComplete && media?.surface === 'video' && safeUrl(media.lastFrameUrl)
        ? buildResultLibraryUrl(libraryUrl, jobId, 'image')
        : null,
  };
  const hasFrame = isComplete && jobId && media?.surface === 'video' && safeUrl(media.lastFrameUrl);
  frameDownload.hidden = frameDownload.disabled = !hasFrame;
  frameReuse.hidden = frameReuse.disabled = !current.frame;
  downloadButton.disabled = !isComplete || !jobId;
  downloadButton.textContent = 'Download original';
  reuseButton.hidden = reuseButton.disabled = !current.reuse;
  reuseButton.title = 'Open these settings in your MaxVideoAI workspace';
  openButton.disabled = !current.open;
  openButton.textContent = libraryUrl ? 'Open MaxVideoAI library' : 'Open in MaxVideoAI';
  byId('open-video').disabled = byId('open-video').hidden = !videoUrl || !jobId;
  feedback.textContent = '';
  reload.hidden = true;
  byId('status').textContent = isComplete ? 'Completed' : result.status || 'Ready';
  byId('surface').textContent =
    { audio: 'Audio', video: 'Video', image: 'Image' }[result.surface] || 'Generation';
  byId('price').textContent = '—';
  if (Number.isSafeInteger(result.priceCents) && result.priceCents >= 0 && result.currency) {
    try {
      byId('price').textContent = new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: result.currency,
      }).format(result.priceCents / 100);
    } catch {
      byId('price').textContent = (result.priceCents / 100).toFixed(2) + ' ' + result.currency;
    }
  }
  byId('saved').textContent = result.savedToLibrary
    ? 'Saved to your MaxVideoAI library'
    : 'Available in your connected MaxVideoAI account';
  byId('duration').textContent = Number.isFinite(media?.durationSec) ? media.durationSec + ' s' : '—';
  video.pause();
  audio.pause();
  for (const element of [video, audio, image]) {
    element.hidden = true;
    element.removeAttribute('src');
  }
  video.removeAttribute('poster');
  byId('audio-art').hidden = byId('empty').hidden = true;
  byId('media').dataset.surface = result.surface || 'unknown';
  if (videoUrl) {
    video.hidden = false;
    if (needsNewGrant(videoUrl)) restoreExpiredVideo();
    else showVideo(media);
  } else if (
    isComplete &&
    media?.surface === 'audio' &&
    (safeUrl(media.audioUrl) || safeUrl(media.videoUrl))
  ) {
    audio.src = safeUrl(media.audioUrl) || safeUrl(media.videoUrl);
    byId('audio-art').hidden = audio.hidden = false;
    audio.load();
  } else if (isComplete && media?.surface === 'image' && safeUrl(media.imageUrls?.[0])) {
    image.src = media.imageUrls[0];
    image.hidden = false;
  } else {
    byId('empty').hidden = false;
    byId('empty').textContent = isComplete
      ? 'Open the saved result in your library.'
      : result?.status === 'failed'
        ? 'This generation failed.'
        : 'This generation is not completed yet.';
  }
  resize();
}

async function openLink(url) {
  if (window.openai?.openExternal) return window.openai.openExternal({ href: url, redirectUrl: false });
  const result = await request('ui/open-link', { url });
  if (result?.isError) throw new Error('Link was not opened');
}

function openWorkspace(url) {
  if (url)
    void openLink(url).catch(() => {
      feedback.textContent = 'The workspace could not be opened.';
    });
}
byId('open-video').addEventListener('click', async (event) => {
  const state = current;
  const button = event.currentTarget;
  button.disabled = true;
  try {
    const result = await readVideo(state.jobId);
    if (state !== current || disposed) return;
    await openLink(
      safeUrl(result.result.playbackVideoUrl) || safeUrl(result.openUrl) || videoSource(result.result),
    );
  } catch {
    if (state === current && !disposed)
      feedback.textContent = 'Could not open this video. You can try again.';
  } finally {
    if (state === current && !disposed) button.disabled = false;
  }
});
openButton.addEventListener('click', () => openWorkspace(current?.open));
reuseButton.addEventListener('click', () => openWorkspace(current?.reuse));
frameReuse.addEventListener('click', () => openWorkspace(current?.frame));

async function downloadFile(frame) {
  const state = current;
  if (!state?.jobId) return;
  const button = frame ? frameDownload : downloadButton;
  button.disabled = true;
  feedback.textContent = '';
  try {
    const args = frame ? { jobId: state.jobId, outputRole: 'last_frame' } : { jobId: state.jobId };
    const response = await callTool('get_generation_download', args).catch(() => null);
    if (state !== current || disposed) return;
    const cached =
      !frame && Date.parse(state.download?.expiresAt) > Date.now() + 10000 ? state.download : null;
    const file = ((!response?.jobId || response.jobId === state.jobId) && response?.download) || cached;
    const url = safeUrl(file?.url);
    if (!url) throw new Error('No attachment');
    if (hostCapabilities.downloadFile) {
      const name = file.filename || (frame ? 'maxvideoai-last-frame.jpg' : 'maxvideoai-original');
      const result = await request('ui/download-file', {
        contents: [{ type: 'resource_link', uri: url, name }],
      });
      if (result?.isError) throw new Error('Download was not completed');
    } else {
      await openLink(url);
    }
  } catch {
    if (state === current && !disposed)
      feedback.textContent = 'Download was not completed. You can try again.';
  } finally {
    if (state === current && !disposed) button.disabled = false;
  }
}
downloadButton.addEventListener('click', () => void downloadFile(false));
frameDownload.addEventListener('click', () => void downloadFile(true));
reload.addEventListener('click', () => void renewVideo(current));
video.addEventListener('loadedmetadata', () => {
  if (!video.hidden && Number.isFinite(video.duration))
    byId('duration').textContent = Number(video.duration.toFixed(2)) + ' s';
});
video.addEventListener('error', () => {
  if (!current?.videoUrl || !video.getAttribute('src') || disposed) return;
  if (!current.attempted && (initialized || window.openai?.callTool)) void renewVideo(current);
  else cannotPlay();
});

window.addEventListener('message', (event) => {
  const message = record(event.data);
  if (event.source !== window.parent || message?.jsonrpc !== '2.0') return;
  const reply = pending.get(message.id);
  if (reply) {
    clearTimeout(reply.timeout);
    pending.delete(message.id);
    if (message.error) reply.reject(new Error('Host request failed'));
    else reply.resolve(message.result);
  } else if (message.method === 'ui/notifications/tool-result') {
    render(message.params?.structuredContent);
  } else if (message.method === 'ui/resource-teardown') {
    disposed = true;
    current = null;
    observer?.disconnect();
    video.pause();
    audio.pause();
    for (const entry of pending.values()) {
      clearTimeout(entry.timeout);
      entry.reject(new Error('Closed'));
    }
    pending.clear();
    window.parent.postMessage({ jsonrpc: '2.0', id: message.id, result: {} }, '*');
  }
});
window.addEventListener('openai:set_globals', (event) => {
  const globals = event.detail?.globals;
  if (globals?.toolOutput) render(globals.toolOutput);
});
if (window.openai?.toolOutput) render(window.openai.toolOutput);
void request('ui/initialize', {
  appInfo: { name: 'MaxVideoAI generation result', version: '1.1.0' },
  appCapabilities: { availableDisplayModes: ['inline'] },
  protocolVersion: '2026-01-26',
})
  .then((info) => {
    if (disposed) return;
    hostCapabilities = info?.hostCapabilities || {};
    initialized = true;
    notify('ui/notifications/initialized');
    resize();
    if ('ResizeObserver' in window) {
      observer = new ResizeObserver(resize);
      observer.observe(document.documentElement);
      observer.observe(document.body);
    }
    if (current?.videoUrl && video.error && !current.attempted) void renewVideo(current);
    else restoreExpiredVideo();
  })
  .catch(() => {
    if (!disposed && needsNewGrant(current?.videoUrl)) cannotPlay();
  });
`;
