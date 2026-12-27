import type { AnalyticsTouch } from './journey-contract';

type YouTubeLink = { campaign: string; content?: string; path: string };

// Public, authored description links only. Do not copy a URL, query, hash,
// model slug, video identifier or user-supplied label into the journey record.
const links: readonly YouTubeLink[] = [
  { campaign: 'seedance26', content: 'dialogue', path: '/video/seedance-2-6-bank-heist-dialogue' },
  { campaign: 'seedance26', content: 'bag', path: '/video/seedance-2-6-plane-to-beach-tracking-shot' },
  { campaign: 'seedance26', content: 'model', path: '/models/seedance-2-6' },
  { campaign: 'tut_002_photo_voice', content: 'description_cta', path: '/models/wan-3' },
  { campaign: 'podcast_future_of_editing', content: 'description', path: '/mcp' },
  { campaign: 'podcast_future_of_editing', content: 'model_details', path: '/models/wan-3-prime' },
  { campaign: 'c08_rework', path: '/models/minimax-h3' },
  { campaign: 'mcp_make_it_move', content: 'long_description', path: '/mcp' },
  { campaign: 'astra_20_film', content: 'description', path: '/' },
];

function touchFor(link: YouTubeLink): AnalyticsTouch {
  const video = link.path.startsWith('/video/');
  const surface = video ? 'video' : link.path.startsWith('/models/') ? '/models' : link.path;
  return {
    source: 'youtube', medium: 'organic_video', campaign: link.campaign,
    ...(link.content ? { content: link.content } : {}),
    landingRouteFamily: video ? 'workspace' : 'marketing', landingSurface: surface, locale: 'en',
  };
}

function findLink(campaign: unknown, content: unknown) {
  return links.find(link => link.campaign === campaign && link.content === content);
}

export function youtubeFilmTouch(url: URL, input: {
  siteOrigin: string; landingRouteFamily: string; landingSurface?: string; locale?: string;
}): AnalyticsTouch | undefined {
  if (url.origin !== 'https://maxvideoai.com' || url.origin !== input.siteOrigin
    || url.username || url.password || url.searchParams.get('utm_medium') !== 'organic_video') return;
  const link = findLink(url.searchParams.get('utm_campaign'), url.searchParams.get('utm_content') ?? undefined);
  if (!link || link.path !== url.pathname) return;
  const touch = touchFor(link);
  if ((input.landingRouteFamily !== touch.landingRouteFamily
      && !(input.landingRouteFamily === 'marketing' && input.landingSurface === undefined))
    || (input.landingSurface !== undefined && input.landingSurface !== touch.landingSurface)
    || (input.locale !== undefined && input.locale !== touch.locale)) return;
  const expected = new Map([
    ['utm_source', touch.source], ['utm_medium', touch.medium], ['utm_campaign', link.campaign],
  ]);
  if (link.content) expected.set('utm_content', link.content);
  for (const [key, value] of url.searchParams) {
    if (!key.toLowerCase().startsWith('utm_')) continue;
    if (expected.get(key) !== value) return;
    expected.delete(key);
  }
  return expected.size ? undefined : touch;
}

// Read only fields already projected from own properties in projectAnalyticsTouch.
export function storedYoutubeFilmTouch(input: {
  source: unknown; medium: unknown; campaign: unknown; content: unknown;
  landingRouteFamily: unknown; landingSurface: unknown; locale: unknown;
}): AnalyticsTouch | undefined {
  if (input.source !== 'youtube' || input.medium !== 'organic_video') return;
  const link = findLink(input.campaign, input.content);
  if (!link) return;
  const touch = touchFor(link);
  if (input.landingRouteFamily !== touch.landingRouteFamily || input.landingSurface !== touch.landingSurface
    || input.locale !== touch.locale) return;
  return touch;
}

// During delayed transport only, public videos have already become /video/:video.
// Recover the authored path exclusively for validation. Never change page_location.
export function queuedYoutubeValidationUrl(url: URL, payload: Record<string, unknown>): URL {
  if (url.pathname !== '/video/:video' || payload.page_location !== url.origin + url.pathname
    || payload.page_path !== url.pathname || payload.campaign_source !== 'youtube'
    || payload.campaign_medium !== 'organic_video' || payload.last_touch_source !== 'youtube'
    || payload.last_touch_medium !== 'organic_video' || payload.campaign_name !== payload.last_touch_campaign
    || payload.campaign_content !== payload.last_touch_content) return url;
  const link = findLink(payload.campaign_name, payload.campaign_content);
  if (!link?.path.startsWith('/video/')) return url;
  const restored = new URL(url);
  restored.pathname = link.path;
  return restored;
}
