export type CreatorPlatform = 'youtube' | 'instagram' | 'tiktok' | 'x';

export type CreatorPost = {
  platform: CreatorPlatform;
  postKey: string;
  canonicalUrl: string;
};

function post(platform: CreatorPlatform, id: string, canonicalUrl: string): CreatorPost {
  return { platform, postKey: platform + ':' + id, canonicalUrl };
}

/** Resolve supported post shapes locally. No untrusted host is ever requested. */
export function parseCreatorPostUrl(input: string): CreatorPost | null {
  if (typeof input !== 'string' || input.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  const host = url.hostname.replace(/^www\./, '');
  const path = url.pathname.replace(/\/$/, '');
  if (host === 'youtube.com' || host === 'm.youtube.com' || host === 'youtu.be') {
    const id =
      host === 'youtu.be'
        ? path.slice(1)
        : path === '/watch'
          ? url.searchParams.get('v')
          : /^\/(?:shorts|live)\/([\w-]+)$/.exec(path)?.[1];
    if (id && /^[\w-]{11}$/.test(id)) return post('youtube', id, 'https://www.youtube.com/watch?v=' + id);
  }
  if (host === 'instagram.com') {
    const match = /^\/(p|reels?)\/([\w-]{4,64})$/.exec(path);
    if (match)
      return post(
        'instagram',
        match[2],
        'https://www.instagram.com/' + (match[1] === 'p' ? 'p' : 'reel') + '/' + match[2] + '/',
      );
  }
  if (host === 'tiktok.com' || host === 'm.tiktok.com') {
    const match = /^\/@([A-Za-z0-9._]{1,24})\/(video|photo)\/(\d{10,22})$/.exec(path);
    if (match)
      return post(
        'tiktok',
        match[3],
        'https://www.tiktok.com/@' + match[1] + '/' + match[2] + '/' + match[3],
      );
  }
  if (host === 'x.com' || host === 'twitter.com' || host === 'mobile.twitter.com') {
    const match = /^\/(?:[A-Za-z0-9_]{1,15}\/status|i\/(?:web\/)?status)\/(\d{5,21})$/.exec(path);
    if (match) return post('x', match[1], 'https://x.com/i/status/' + match[1]);
  }
  return null;
}

function tikTokShareUrl(input: string): URL | null {
  if (input.length > 2048) return null;
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.port || url.username || url.password) return null;
  const mobile =
    ['vm.tiktok.com', 'vt.tiktok.com'].includes(url.hostname) &&
    /^\/[A-Za-z0-9]{5,32}\/?$/.test(url.pathname);
  const desktop =
    ['www.tiktok.com', 'tiktok.com'].includes(url.hostname) &&
    /^\/t\/[A-Za-z0-9]{5,32}\/?$/.test(url.pathname);
  return mobile || desktop ? new URL(url.pathname, url.origin) : null;
}

/** Expand only TikTok's own share endpoints. Validate every hop before issuing a request. */
export async function resolveCreatorPostUrl(input: string): Promise<CreatorPost | null> {
  const direct = parseCreatorPostUrl(input);
  if (direct) return direct;
  let share = tikTokShareUrl(input);
  const seen = new Set<string>();
  const signal = AbortSignal.timeout(3500);
  try {
    while (share && seen.size < 3 && !seen.has(share.href)) {
      seen.add(share.href);
      const response = await fetch(share, { method: 'GET', redirect: 'manual', cache: 'no-store', signal });
      await response.body?.cancel();
      const next = response.headers.get('location');
      if (![301, 302, 303, 307, 308].includes(response.status) || !next) return null;
      const destination = new URL(next, share).href;
      const resolved = parseCreatorPostUrl(destination);
      if (resolved?.platform === 'tiktok') return resolved;
      share = tikTokShareUrl(destination);
    }
  } catch {
    /* Geo, consent, and network failures require the full public post URL. */
  }
  return null;
}

type Fields = {
  title: string | null;
  author: string | null;
  text: string | null;
  views: number | null;
  publishedAt: string | null;
};
export type CreatorPostEvidence = Fields & {
  status: 'available' | 'manual';
  source: 'youtube-data' | 'oembed' | 'manual';
  checkedAt: string;
  brandMention: boolean;
  brandLink: boolean;
  creatorLink: boolean;
};

const brandPattern = new RegExp(
  String.raw`(?:^|[^\p{L}\p{N}])max[\s_-]*video[\s_-]*ai(?:$|[^\p{L}\p{N}])`,
  'iu',
);

export function detectCreatorMention(text: string, trackingCode?: string) {
  const clean = text.normalize('NFKC').replace(/[\u200B-\u200D\uFEFF]/g, '');
  const brandMention = brandPattern.test(clean);
  let brandLink = false;
  let creatorLink = false;
  for (const match of clean.matchAll(
    /(?:https?:\/\/|www\.)[^\s<>"']+|\bmaxvideoai\.com\b(?:\/[^\s<>"']*)?/gi,
  )) {
    const token = match[0];
    const offset = match.index ?? 0;
    if (!/^(?:https?:\/\/|www\.)/i.test(token) && /[.@/\w-]/.test(clean.charAt(offset - 1))) continue;
    try {
      const url = new URL((/^https?:\/\//i.test(token) ? '' : 'https://') + token.replace(/[.,!?)\]]+$/, ''));
      if (
        !['maxvideoai.com', 'www.maxvideoai.com'].includes(url.hostname) ||
        url.username ||
        url.password ||
        url.port
      )
        continue;
      brandLink = true;
      if (trackingCode && url.pathname.replace(/\/$/, '') === '/r/' + trackingCode) creatorLink = true;
    } catch {
      /* Surrounding prose can resemble a URL. */
    }
  }
  return { brandMention, brandLink, creatorLink };
}

const empty: Fields = { title: null, author: null, text: null, views: null, publishedAt: null };
type ObjectValue = Record<string, unknown>;
function obj(value: unknown): ObjectValue {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? (value as ObjectValue) : {};
}
function str(value: unknown, limit: number) {
  return typeof value === 'string' && value.trim() ? value.trim().slice(0, limit) : null;
}

async function readJson(endpoint: URL, apiKey?: string) {
  const response = await fetch(endpoint, {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(3500),
    headers: apiKey ? { 'X-Goog-Api-Key': apiKey } : undefined,
  });
  if (!response.ok || !response.body) {
    await response.body?.cancel();
    return {};
  }
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const result = await reader.read();
      if (result.done) break;
      size += result.value.byteLength;
      if (size > 65536) {
        await reader.cancel();
        return {};
      }
      chunks.push(result.value);
    }
    return obj(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  } finally {
    reader.releaseLock();
  }
}

/** Partial metadata helps the reviewer locate the post. It cannot certify organic views or authorship. */
export async function inspectCreatorPost(input: string, trackingCode?: string): Promise<CreatorPostEvidence> {
  const parsed = parseCreatorPostUrl(input);
  let fields: Fields = { ...empty };
  let source: CreatorPostEvidence['source'] = 'manual';
  const key = process.env.CREATOR_YOUTUBE_DATA_API_KEY;
  if (parsed?.platform === 'youtube' && key) {
    try {
      const id = parsed.postKey.slice('youtube:'.length);
      const endpoint = new URL('https://www.googleapis.com/youtube/v3/videos');
      endpoint.search = new URLSearchParams({
        id,
        part: 'snippet,statistics',
        fields: 'items(id,snippet(title,description,publishedAt,channelTitle),statistics/viewCount)',
      }).toString();
      const data = await readJson(endpoint, key);
      const video = obj(Array.isArray(data.items) ? data.items[0] : null);
      const snippet = obj(video.snippet);
      if (video.id === id && str(snippet.title, 300)) {
        const rawViews = obj(video.statistics).viewCount;
        const views = typeof rawViews === 'string' && /^\d+$/.test(rawViews) ? Number(rawViews) : NaN;
        fields = {
          title: str(snippet.title, 300),
          text: str(snippet.description, 5000),
          author: str(snippet.channelTitle, 180),
          views: Number.isSafeInteger(views) ? views : null,
          publishedAt: str(snippet.publishedAt, 40),
        };
        source = 'youtube-data';
      }
    } catch {
      /* Continue with the public oEmbed endpoint. */
    }
  }
  if (source === 'manual' && (parsed?.platform === 'tiktok' || parsed?.platform === 'youtube')) {
    try {
      const endpoint = new URL(
        parsed.platform === 'tiktok' ? 'https://www.tiktok.com/oembed' : 'https://www.youtube.com/oembed',
      );
      endpoint.searchParams.set('url', parsed.canonicalUrl);
      endpoint.searchParams.set('format', 'json');
      const data = await readJson(endpoint);
      const title = str(data.title, 500);
      const author = str(data.author_name, 180);
      if (title || author) {
        fields = { ...empty, title, author };
        source = 'oembed';
      }
    } catch {
      /* The original URL stays available for manual review. */
    }
  }
  return {
    ...fields,
    source,
    status: source === 'manual' ? 'manual' : 'available',
    checkedAt: new Date().toISOString(),
    ...detectCreatorMention([fields.title, fields.text].filter(Boolean).join('\n'), trackingCode),
  };
}
