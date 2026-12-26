import publication from '@/config/mcp-publication.json';
import { isAppLocale, localePathnames, locales, type AppLocale } from '@/i18n/locales';
import { isCreatorPublicPathAvailable } from '@/lib/toolbox/creator-availability';
import { getMcpPublicationState, isMcpPublicSourcePath } from '@/lib/mcp-publication';
import type { AnalyticsTouch } from './journey-contract';

// The campaign names only the released season. Keep the global browser transport
// independent of lesson bodies, prompts and transcripts. The catalog test checks
// each ID, slug and publication dependency against the three translations.
export const academySeasonOne: ReadonlyArray<readonly [id: string, slug: string, gate?: string]> = [
  ['01', 'text-to-video'],
  ['02', 'choose-model'],
  ['03', 'check-price'],
  ['04', 'find-download'],
  ['05', 'text-to-image'],
  ['06', 'image-edit'],
  ['07', 'camera-angle', '/tools/angle'],
  ['08', 'remove-image-background', '/tools/background-removal'],
  ['09', 'upscale-image', '/tools/upscale'],
  ['10', 'animate-photo'],
  ['11', 'first-last-frame'],
  ['12', 'reference-image'],
  ['13', 'video-reference'],
  ['14', 'video-sound'],
  ['15', 'vertical-video'],
  ['16', 'extend-video'],
  ['17', 'modify-video'],
  ['18', 'video-background'],
  ['19', 'video-cutout', '/tools/background-removal'],
  ['20', 'video-upscale', '/tools/upscale'],
  ['21', 'video-focus', '/tools/video-focus-fix'],
  ['22', 'subtitles', '/tools/subtitles'],
  ['23', 'create-character', '/tools/character-builder'],
  ['24', 'use-character'],
  ['25', 'motion-transfer', '/tools/motion-transfer'],
  ['26', 'lip-sync', '/tools/lip-sync'],
  ['27', 'voice-over'],
  ['28', 'sound-effects'],
  ['29', 'music'],
  ['30', 'song'],
  ['31', 'milo-prompt'],
  ['32', 'studio-brief'],
  ['33', 'storyboard', '/tools/storyboard'],
  ['34', 'studio-references'],
  ['35', 'timeline'],
  ['36', 'chatgpt', '/integrations/chatgpt'],
  ['37', 'chatgpt-photo', '/integrations/chatgpt'],
  ['38', 'claude', '/integrations/claude'],
  ['39', 'codex', '/integrations/codex'],
  ['40', 'mcp-quote', '/docs/mcp'],
  ['41', 'top-up'],
  ['42', 'wallet-activity'],
  ['43', 'milo-credits'],
  ['44', 'receipts-invoices'],
  ['45', 'pending-top-up'],
  ['46', 'product-page-to-video'],
  ['47', 'music-video'],
  ['48', 'long-youtube-video'],
];

type PublicEntry = { surface: string; locale: AppLocale; content?: string };

function localizedPath(locale: AppLocale, surface: string) {
  const prefix = localePathnames[locale];
  return prefix ? '/' + prefix + surface : surface;
}

export function academyPublicEntries(
  state = getMcpPublicationState(publication),
  toolAvailable = isCreatorPublicPathAvailable,
  assistantAvailable = isMcpPublicSourcePath,
) {
  const paths = new Map<string, PublicEntry>();
  for (const locale of locales) {
    paths.set(localizedPath(locale, '/academy'), { surface: '/academy', locale });
    for (const [id, slug, gate] of academySeasonOne) {
      if (gate) {
        const released = gate.startsWith('/tools/')
          ? toolAvailable(gate)
          : state.renderPublicPage && state.indexable && assistantAvailable(gate);
        if (!released) continue;
      }
      const surface = '/academy/' + slug;
      paths.set(localizedPath(locale, surface), { surface, locale, content: 'film_' + id + '_' + locale });
    }
  }
  return paths;
}

const entries = academyPublicEntries();
export const academyEntry = (path: string) => entries.get(path);

const academyVideo = { source: 'youtube', medium: 'organic_video', campaign: 'academy_s01' } as const;

export function hasAcademyFields(medium: string, campaign?: string, content?: string) {
  return medium === academyVideo.medium || campaign?.toLowerCase() === academyVideo.campaign
    || /^film_\d{2}_(?:en|fr|es)$/i.test(content ?? '');
}

export function academyCampaignFor(surface: unknown, locale: unknown): AnalyticsTouch | undefined {
  if (typeof surface !== 'string' || !isAppLocale(locale)) return;
  const entry = entries.get(localizedPath(locale, surface));
  if (!entry?.content || entry.locale !== locale || entry.surface !== surface) return;
  return { ...academyVideo, content: entry.content, landingRouteFamily: 'marketing', landingSurface: surface, locale };
}

// Check raw values before the generic UTM sanitizer can trim or fold an
// unrecognized identifier into an approved one. Ignore unrelated private fields.
export function academyVideoTouch(url: URL, input: {
  siteOrigin: string; landingRouteFamily: string; landingSurface?: string; locale?: string;
}): AnalyticsTouch | undefined {
  if (url.searchParams.get('utm_campaign') !== academyVideo.campaign) return;
  const entry = entries.get(url.pathname);
  if (!entry?.content || input.landingRouteFamily !== 'marketing' || url.origin !== input.siteOrigin
    || url.username || url.password || url.origin !== 'https://maxvideoai.com'
    || (input.locale !== undefined && input.locale !== entry.locale)
    || (input.landingSurface !== undefined && input.landingSurface !== entry.surface)) return;
  const expected = new Map([
    ['utm_source', academyVideo.source], ['utm_medium', academyVideo.medium],
    ['utm_campaign', academyVideo.campaign], ['utm_content', entry.content],
  ]);
  for (const [key, value] of url.searchParams) {
    if (!key.toLowerCase().startsWith('utm_')) continue;
    if (expected.get(key) !== value) return;
    expected.delete(key);
  }
  return expected.size ? undefined : academyCampaignFor(entry.surface, entry.locale);
}
