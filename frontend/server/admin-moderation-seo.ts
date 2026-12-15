import { getVideoSeoEditorialEntry } from '@/config/video-seo-editorial';
import { VIDEO_SEO_WATCHLIST } from '@/config/video-seo-watchlist';
import { isDatabaseConfigured, query } from '@/lib/db';

const configured = new Set<string>(VIDEO_SEO_WATCHLIST.map(item => item.id));
type Membership = 'listed' | 'archived' | 'absent' | 'unknown';

/** A draft already belongs to the admin inventory, even when it cannot be
 * indexed. Read only the current moderation page, without building public
 * related videos, retrieving prompts or resolving assets for the full list. */
export async function moderationSeoMembership(videoIds: string[]) {
  const ids = [...new Set(videoIds.filter(Boolean))];
  const membership = new Map<string, Membership>();
  if (!ids.length) return membership;
  for (const id of ids) {
    membership.set(id, configured.has(id) || getVideoSeoEditorialEntry(id) ? 'listed' : 'absent');
  }
  if (!isDatabaseConfigured()) return membership;
  try {
    const rows = await query<{ video_id: string; excluded: boolean }>(
      `SELECT video_id, COALESCE((to_jsonb(p)->>'rollout_excluded')::boolean, false) AS excluded
         FROM video_seo_pages p WHERE video_id = ANY($1::text[])`, [ids],
    );
    for (const row of rows) membership.set(row.video_id, row.excluded ? 'archived' : 'listed');
  } catch {
    // An unavailable inventory must not imply that it's safe to create a draft.
    for (const id of ids) membership.set(id, 'unknown');
  }
  return membership;
}
