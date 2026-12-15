import { isPublicStarterMediaUrl } from '@/lib/starter-media';
import type { ModerationBucket } from '@/lib/admin/moderation-filters';
import { marketingVideoReader } from '@/server/marketing-media/public-read';
import { query } from '@/lib/db';
import { moderationLibraryOutputs, projectReviewMedia } from './admin-moderation-outputs';
import { moderationSeoMembership } from '@/server/admin-moderation-seo';
import { isCreatorModerationSurface, type ModerationSurface } from '@/lib/admin/moderation-filters';
import { buildModerationSurfaceFilterClause as buildSurfaceFilterClause } from '@/server/admin-moderation-filters';
import { readModerationCreatorResults } from '@/server/admin-moderation-creator-results';

type PendingVideoRow = {
  job_id: string;
  user_id: string | null;
  status: string | null;
  message: string | null;
  updated_at: string;
  engine_id: string;
  engine_label: string;
  duration_sec: number;
  prompt: string;
  thumb_url: string;
  video_url: string | null;
  audio_url: string | null;
  render_ids: unknown;
  cursor_date?: string;
  aspect_ratio: string | null;
  created_at: string;
  visibility: string | null;
  indexable: boolean | null;
  featured: boolean | null;
  surface: string | null;
  editorial_copy?: boolean;
};

type PlaylistAssignmentRow = {
  video_id: string;
  playlist_id: string;
  playlist_name: string;
};

type PublicationState = 'published' | 'private' | 'legacy-mismatch';

const FAILURE_STATES = ['failed', 'error', 'errored', 'cancelled', 'canceled', 'aborted'];
function buildWhereClause(bucket: ModerationBucket, surface: ModerationSurface): { sql: string; params: unknown[] } {
  const params: unknown[] = [];
  const clauses = [`COALESCE(hidden, FALSE) = FALSE`, buildSurfaceFilterClause(surface, params as Array<string | string[]>)];
  let failedSql: string | null = null;
  const requireFailureStates = () => {
    if (failedSql) {
      return failedSql;
    }
    params.push(FAILURE_STATES);
    failedSql = `LOWER(COALESCE(status, '')) = ANY($${params.length}::text[])`;
    return failedSql;
  };
  clauses.push(`NOT (${requireFailureStates()})`);

  if (bucket === 'published') {
    clauses.push(`COALESCE(visibility, 'public') = 'public'`);
    clauses.push(`COALESCE(indexable, TRUE) = TRUE`);
  } else if (bucket === 'not-published') {
    clauses.push(`(COALESCE(visibility, 'public') <> 'public' OR COALESCE(indexable, TRUE) = FALSE)`);
  }

  return { sql: clauses.join(' AND '), params };
}

function resolvePublicationState(row: PendingVideoRow): PublicationState {
  const visibility: 'private' | 'public' = row.visibility === 'private' ? 'private' : 'public';
  const indexable = row.indexable ?? true;
  if (visibility === 'public' && indexable) {
    return 'published';
  }
  if (visibility === 'private' && !indexable) {
    return 'private';
  }
  return 'legacy-mismatch';
}


export type ReviewOptions = {
  bucket: ModerationBucket; surface: ModerationSurface; limit?: number; cursor?: string | null;
  queryText?: string | null; engineId?: string | null; jobId?: string | null; days?: number;
};

/** Read-only, after requireAdmin. Keep list paging and direct refresh subject to the same visibility rules. */
export async function readModerationQueue(options: ReviewOptions) {
  const { bucket, surface } = options;
  const limit = Math.max(1, Math.min(100, Math.trunc(options.limit || 30)));
  const [stamp, ...id] = options.cursor?.split('|') ?? [];
  const cursor = stamp && Number.isFinite(Date.parse(stamp)) && id.join('|')
    ? { createdAt: stamp, jobId: id.join('|') } : null;
  const where = buildWhereClause(bucket, surface);
  const params: unknown[] = [...where.params];
  const clauses = [where.sql];
  if (options.engineId) clauses.push(`engine_id = $${params.push(options.engineId)}`);
  if (options.jobId) clauses.push(`job_id = $${params.push(options.jobId)}`);
  if (options.days && [1, 7, 30].includes(options.days)) {
    clauses.push(`created_at >= now() - $${params.push(options.days)}::int * interval '24 hours'`);
  }
  const queryText = options.queryText?.trim().slice(0, 160);
  if (queryText) {
    clauses.push(`strpos(LOWER(concat_ws(' ', job_id, engine_label, engine_id, prompt)), LOWER($${params.push(queryText)}::text)) > 0`);
  }
  if (cursor) {
    const createdIndex = params.length + 1;
    params.push(cursor.createdAt);
    const jobIndex = params.length + 1;
    params.push(cursor.jobId);
    clauses.push(`(created_at < $${createdIndex} OR (created_at = $${createdIndex} AND job_id < $${jobIndex}))`);
  }
  const limitIndex = params.length + 1;
  params.push(limit + 1);

  // Resolve the copy marker in the same snapshot as the publication projection.
  const editorial = process.env.MARKETING_MEDIA_ENABLED==='1' ?
    "EXISTS (SELECT 1 FROM marketing_media m WHERE m.video_id=app_jobs.job_id AND m.state='ready')" : 'FALSE';
  const rows = await marketingVideoReader({ query }).query<PendingVideoRow>(
    `
      SELECT job_id, user_id, status, message, updated_at, engine_id, engine_label, duration_sec, prompt, thumb_url, video_url,
             audio_url, render_ids, aspect_ratio, created_at, created_at::text AS cursor_date,
             visibility, indexable, featured, surface, ${editorial} AS editorial_copy
      FROM app_jobs
      WHERE ${clauses.join(' AND ')}
      ORDER BY created_at DESC, job_id DESC
      LIMIT $${limitIndex}
    `,
    params
  );

  const hasMore = rows.length > limit;
  const slice = hasMore ? rows.slice(0, limit) : rows;
  const videoIds = slice.map((row) => row.job_id);
  const isCreatorFilter = isCreatorModerationSurface(surface);
  const [creatorResults, library, seoWatchStates, assignmentRows] = await Promise.all([
    isCreatorFilter ? readModerationCreatorResults(videoIds, surface) : null,
    isCreatorFilter ? null : moderationLibraryOutputs(slice),
    moderationSeoMembership(surface === 'video' ? videoIds : []),
    ['video', 'image', 'audio'].includes(surface) && videoIds.length ? query<PlaylistAssignmentRow>(
        `
          SELECT pi.video_id, p.id AS playlist_id, p.name AS playlist_name
          FROM playlist_items pi
          JOIN playlists p ON p.id = pi.playlist_id
          WHERE pi.video_id = ANY($1::text[])
          ORDER BY p.updated_at DESC, p.name ASC
        `,
        [videoIds]
      )
    : [],
  ]);
  const assignmentsByVideo = assignmentRows.reduce<Record<string, Array<{ id: string; name: string }>>>((acc, row) => {
    if (!acc[row.video_id]) {
      acc[row.video_id] = [];
    }
    acc[row.video_id].push({ id: row.playlist_id, name: row.playlist_name });
    return acc;
  }, {});

  const videos = await Promise.all(slice.map(async (row) => {
    const creator = creatorResults?.get(row.job_id);
    const { videoUrl, audioUrl, thumbUrl, media } = isCreatorFilter
      ? { videoUrl: creator?.videoUrl, audioUrl: creator?.audioUrl, thumbUrl: creator?.thumbUrl, media: creator?.media }
      : await projectReviewMedia(row, surface, library?.get(row.job_id));
    const visibility: 'private' | 'public' = row.visibility === 'private' ? 'private' : 'public';
    const indexable = row.indexable ?? true;
    const publicationState = resolvePublicationState(row);
    const seo = seoWatchStates.get(row.job_id);
    const seoAction = seo === 'archived' ? 'restore' as const : seo === 'unknown' ? 'check' as const : undefined;
    return {
      id: row.job_id,
      userId: row.user_id ?? null,
      status: creator?.status ?? row.status ?? null,
      message: row.message ?? undefined,
      updatedAt: row.updated_at,
      engineId: row.engine_id,
      engineLabel: row.engine_label || row.engine_id,
      durationSec: creator?.durationSec ?? row.duration_sec,
      prompt: row.prompt ?? '',
      media,
      audioUrl: audioUrl ?? undefined,
      thumbUrl: thumbUrl ?? undefined,
      videoUrl: videoUrl ?? undefined,
      originalUrl: creator?.originalUrl ?? undefined,
      canPublish: !isCreatorFilter,
      starterCompatible: surface === 'audio' || surface === 'image'
        ? row.surface === surface && !row.editorial_copy && ['completed', 'success', 'succeeded'].includes(row.status ?? '')
          && (surface === 'audio' ? audioUrl === row.audio_url : thumbUrl === row.thumb_url)
          && isPublicStarterMediaUrl(surface === 'audio' ? row.audio_url : row.thumb_url, surface)
        : undefined,
      aspectRatio: row.aspect_ratio ?? undefined,
      createdAt: row.created_at,
      visibility,
      indexable,
      featured: row.featured ?? false,
      assignedPlaylists: assignmentsByVideo[row.job_id] ?? [],
      seoWatch: seo === 'listed',
      seoAction,
      publicationState,
      isPublishedOnSite: publicationState === 'published',
      hasLegacyMismatch: publicationState === 'legacy-mismatch',
    };
  }));
  const nextCursor = hasMore
    ? (() => {
        const last = slice[slice.length - 1];
        if (!last) return null;
        try {
          const iso = last.cursor_date || new Date(last.created_at).toISOString();
          return `${iso}|${last.job_id}`;
        } catch {
          return null;
        }
      })()
    : null;

  return { videos, nextCursor, bucket, surface };
}
