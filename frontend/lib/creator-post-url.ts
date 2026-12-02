import type { CreatorPlatform } from './creator-rewards-contract';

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

export function tikTokShareUrl(input: string): URL | null {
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
