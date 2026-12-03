import type { TransactionQueryExecutor } from '@/lib/db';
import { detectCreatorMention, parseCreatorPostUrl } from './evidence';
import { youtubeAccess, youtubeData } from './youtube-oauth';

export type CreatorYouTubeWindow = { startAt: string; endAt: string; trackingCode: string };
type Privacy = 'public' | 'unlisted' | 'private';
type Coverage = { startDate: string; endDate: string; lastReportedDate: string; trafficSource: string };
export type CreatorYouTubeObservation = {
  source: 'youtube-analytics';
  connectionId: string;
  channelId: string;
  videoId: string;
  author: string;
  publishedAt: string;
  checkedAt: string;
  privacyStatus: Privacy;
  publicViews: number | null;
  brandMention: boolean;
  brandLink: boolean;
  creatorLink: boolean;
  paidProductPlacement: boolean | null;
  organicViews: number | null;
  coverage: Coverage | null;
};

// Only native discovery surfaces. External, advertising, embeds and unknown referrers cannot qualify.
const discovery = new Set([
  'SHORTS',
  'YT_SEARCH',
  'RELATED_VIDEO',
  'SUBSCRIBER',
  'NOTIFICATION',
  'SOUND_PAGE',
  'HASHTAGS',
]);
const pacificDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Los_Angeles',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const isoDay = (time: number) => pacificDate.format(new Date(time));
const shiftDay = (date: string, days: number) =>
  new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000).toISOString().slice(0, 10);

export function getCreatorYouTubeReportDates<T extends Pick<CreatorYouTubeWindow, 'startAt' | 'endAt'>>(
  window: T,
  checkedAt: string,
) {
  const start = Date.parse(window.startAt),
    end = Math.min(Date.parse(window.endAt), Date.parse(checkedAt));
  if (!Number.isFinite(start) || !Number.isFinite(end) || start >= end) return null;
  const firstDay = isoDay(start);
  const startDate = firstDay === isoDay(start - 1) ? shiftDay(firstDay, 1) : firstDay;
  const endDate = shiftDay(isoDay(end), -1);
  return startDate <= endDate ? { startDate, endDate } : null;
}
async function report(
  token: string,
  channel: string,
  video: string,
  startDate: string,
  endDate: string,
  dimension: 'day' | 'insightTrafficSourceType',
) {
  const url = new URL('https://youtubeanalytics.googleapis.com/v2/reports');
  url.search = new URLSearchParams({
    ids: 'channel==' + channel,
    filters: 'video==' + video,
    metrics: 'views',
    dimensions: dimension,
    startDate,
    endDate,
    maxResults: '200',
  }).toString();
  const response = await fetch(url, {
    headers: { Authorization: 'Bearer ' + token },
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) return null;
  const body: { columnHeaders?: { name: string }[]; rows?: unknown[] } = await response.json();
  if (
    body.columnHeaders?.length !== 2 ||
    body.columnHeaders[0].name !== dimension ||
    body.columnHeaders[1].name !== 'views' ||
    !Array.isArray(body.rows) ||
    !body.rows.length ||
    body.rows.length >= 200
  )
    return null;
  const rows = new Map<string, number>();
  for (const row of body.rows) {
    if (
      !Array.isArray(row) ||
      row.length !== 2 ||
      typeof row[0] !== 'string' ||
      typeof row[1] !== 'number' ||
      !Number.isSafeInteger(row[1]) ||
      row[1] < 0 ||
      rows.has(row[0])
    )
      return null;
    rows.set(row[0], row[1]);
  }
  return rows;
}
async function nativeDiscovery(
  token: string,
  channel: string,
  video: string,
  window: CreatorYouTubeWindow,
  checkedAt: string,
  publicViews: number,
) {
  const dates = getCreatorYouTubeReportDates(window, checkedAt);
  if (!dates) return null;
  // Reports can lag. Use only a date explicitly returned by the video's native daily report.
  const daily = await report(token, channel, video, dates.startDate, dates.endDate, 'day');
  if (!daily) return null;
  const days = [...daily.keys()].sort();
  if (days.some((day) => !/^\d{4}-\d{2}-\d{2}$/.test(day) || day < dates.startDate || day > dates.endDate))
    return null;
  const lastReportedDate = days[days.length - 1];
  const sources = await report(
    token,
    channel,
    video,
    dates.startDate,
    lastReportedDate,
    'insightTrafficSourceType',
  );
  if (!sources) return null;
  // Keep the API's actual value for one row, without summing, extrapolating or subtracting ads.
  const strongest = [...sources]
    .filter(([source]) => discovery.has(source))
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  if (!strongest || strongest[1] > publicViews) return null;
  return {
    organicViews: strongest[1],
    coverage: { ...dates, lastReportedDate, trafficSource: strongest[0] },
  };
}
type Video = {
  id: string;
  snippet?: { channelId: string; title: string; description: string; publishedAt: string };
  status?: { privacyStatus: Privacy };
  statistics?: { viewCount?: string };
  paidProductPlacementDetails?: { hasPaidProductPlacement?: boolean };
};

export async function getCreatorYouTubeObservation(
  userId: string,
  postUrl: string,
  window: CreatorYouTubeWindow,
): Promise<CreatorYouTubeObservation | null> {
  const post = parseCreatorPostUrl(postUrl);
  if (post?.platform !== 'youtube') return null;
  try {
    const access = await youtubeAccess(userId);
    if (!access) return null;
    const videoId = post.postKey.slice('youtube:'.length);
    const data = await youtubeData<{ items?: Video[] }>(
      'videos',
      {
        id: videoId,
        part: 'snippet,status,statistics,paidProductPlacementDetails',
        fields:
          'items(id,snippet(channelId,title,description,publishedAt),status/privacyStatus,statistics/viewCount,paidProductPlacementDetails/hasPaidProductPlacement)',
      },
      access.token,
    );
    const video = data.items?.[0],
      snippet = video?.snippet,
      privacy = video?.status?.privacyStatus;
    if (
      data.items?.length !== 1 ||
      video?.id !== videoId ||
      snippet?.channelId !== access.channelId ||
      typeof snippet.title !== 'string' ||
      typeof snippet.description !== 'string' ||
      !Number.isFinite(Date.parse(snippet.publishedAt)) ||
      !privacy ||
      !['private', 'unlisted', 'public'].includes(privacy)
    )
      return null;
    const checkedAt = new Date().toISOString();
    const text = snippet.title + '\n' + snippet.description;
    const flags = detectCreatorMention(text, window.trackingCode);
    // A brand mention is independent of the tracking URL itself.
    const brandMention = detectCreatorMention(
      text.replace(/(?:https?:\/\/|www\.|\bmaxvideoai\.com\b)\S*/giu, ' '),
    ).brandMention;
    const raw = video.statistics?.viewCount;
    const value = typeof raw === 'string' && /^\d+$/.test(raw) ? Number(raw) : NaN;
    const publicViews = privacy === 'public' && Number.isSafeInteger(value) ? value : null;
    const paid = video.paidProductPlacementDetails?.hasPaidProductPlacement;
    const native =
      publicViews === null
        ? null
        : await nativeDiscovery(
            access.token,
            access.channelId,
            videoId,
            window,
            checkedAt,
            publicViews,
          ).catch(() => null);
    return {
      ...flags,
      brandMention,
      source: 'youtube-analytics',
      connectionId: access.connectionId,
      channelId: access.channelId,
      author: access.channelId,
      videoId,
      publishedAt: new Date(snippet.publishedAt).toISOString(),
      checkedAt,
      privacyStatus: privacy,
      publicViews,
      paidProductPlacement: typeof paid === 'boolean' ? paid : null,
      organicViews: native?.organicViews ?? null,
      coverage: native?.coverage ?? null,
    };
  } catch {
    return null;
  }
}

export async function lockCreatorYouTubeObservation(
  tx: TransactionQueryExecutor,
  userId: string,
  observation: CreatorYouTubeObservation,
) {
  const rows = await tx.query(
    `SELECT connection_id FROM creator_youtube_connections
    WHERE user_id=$1 AND channel_id=$2 AND connection_id=$3 AND revoking_at IS NULL FOR SHARE`,
    [userId, observation.channelId, observation.connectionId],
  );
  return rows.length === 1;
}
