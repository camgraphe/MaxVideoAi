import { isPlaceholderThumbnail } from '@/lib/thumbnail-placeholder';
import { imageDisplayFields } from '@/lib/image-display';
import { buildStoredImageRenderEntries, parseStoredImageRenders, type ImageRenderEntry } from '@/lib/image-renders';
import { libraryIdentityCtes } from './browse-identity-sql';
import { activeLibrarySourceSql } from './visibility-sql';
import { applicationJobSql } from '../app-job-origin';
import { query, withDbTransaction, isTransactionQueryExecutor, type TransactionQueryExecutor } from '@/lib/db';
import { ensureMediaLibrarySchema } from '@/lib/schema';
import {
  mapLegacyJobRowToOutputs,
  mapOutputRow,
  type DbJobOutputRow,
  type JobOutputRecord,
  type LegacyJobMediaRow,
} from '../media-library-records';
import { promoteCompletedMcpJobOutputs } from './mcp-output-assets';
import {
  buildMediaLibrarySearchPattern,
  decodeMediaLibraryCursor,
  resolveMediaLibraryLimit,
  sliceMediaLibraryPage,
  type MediaLibraryPage,
} from './pagination';

export async function upsertJobOutputs(outputs: JobOutputRecord[], options: { executor?: TransactionQueryExecutor } = {}): Promise<void> {
  await persistAvailableJobOutputs(outputs, options);
}

export async function persistAvailableJobOutputs(outputs: JobOutputRecord[], options: { executor?: TransactionQueryExecutor } = {}): Promise<JobOutputRecord[]> {
  if (!outputs.length) return [];
  if (options.executor && !isTransactionQueryExecutor(options.executor)) throw new Error('Active transaction required for job outputs.');
  if (!options.executor) await ensureMediaLibrarySchema();
  const persist = async (executor: TransactionQueryExecutor) => {
  const execute = executor.query.bind(executor), available: JobOutputRecord[] = [];
  // Lock existing slots in purge order before INSERT: even a no-op conflict runs
  // storage/source triggers, and mixed-kind callbacks must not invert these locks.
  const stored = await execute<{ job_id: string; kind: string; position: number; status: string; original: string; thumb_url: string | null; user_id: string | null; job_user_id: string | null }>(
    `WITH wanted AS (
       SELECT DISTINCT * FROM jsonb_to_recordset($1::jsonb) AS x("jobId" text,kind text,position integer)
     ) SELECT o.job_id,o.kind,o.position,o.status,o.user_id,COALESCE(o.storage_url,o.url) AS original,o.thumb_url,j.user_id AS job_user_id FROM job_outputs o
       JOIN wanted w ON o.job_id=w."jobId" AND o.kind=w.kind AND o.position=w.position
       JOIN app_jobs j ON j.job_id=o.job_id ORDER BY o.id FOR UPDATE OF o`,
    [JSON.stringify(outputs.map(({ jobId, kind, position }) => ({ jobId, kind, position })))]);
  const existingBySlot = new Map(stored.map(row => [JSON.stringify([row.job_id, row.kind, row.position]), row]));
  for (const output of outputs) {
    // A provider replay acknowledges a tombstone without touching its bytes or identity.
    const existing = existingBySlot.get(JSON.stringify([output.jobId, output.kind, output.position]));
    if (existing && (existing.user_id !== output.userId || existing.job_user_id !== output.userId)) throw new Error('Job output ownership does not match the owning job.');
    if (existing?.status === 'deleted') continue;
    // A provisional provider replay must not erase a later capture for these exact bytes.
    const thumb = output.kind === 'video' && isPlaceholderThumbnail(output.thumbUrl)
      && existing?.original === (output.storageUrl ?? output.url) && !isPlaceholderThumbnail(existing.thumb_url)
      ? existing.thumb_url : output.thumbUrl;
    const persisted = await execute<{ id: string }>(
      `INSERT INTO job_outputs (
         id, job_id, user_id, kind, url, storage_url, thumb_url, preview_url, mime_type, width, height,
         duration_sec, position, status, metadata
       )
       SELECT $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15::jsonb
        WHERE EXISTS (
          SELECT 1
            FROM app_jobs
           WHERE job_id = $2
             AND user_id IS NOT DISTINCT FROM $3
        )
       ON CONFLICT (job_id, kind, position)
       DO UPDATE SET
         url = EXCLUDED.url,
         storage_url = EXCLUDED.storage_url,
         thumb_url = EXCLUDED.thumb_url,
         preview_url = COALESCE(EXCLUDED.preview_url, job_outputs.preview_url),
         mime_type = EXCLUDED.mime_type,
         width = COALESCE(EXCLUDED.width, job_outputs.width),
         height = COALESCE(EXCLUDED.height, job_outputs.height),
         duration_sec = COALESCE(EXCLUDED.duration_sec, job_outputs.duration_sec),
         status = EXCLUDED.status,
         metadata = (CASE WHEN COALESCE(job_outputs.storage_url, job_outputs.url) IS NOT DISTINCT FROM COALESCE(EXCLUDED.storage_url, EXCLUDED.url)
                          THEN COALESCE(job_outputs.metadata, '{}'::jsonb)
                          ELSE COALESCE(job_outputs.metadata, '{}'::jsonb) - 'mediaFacts' - 'inheritedOutputDurationSec' END) || EXCLUDED.metadata,
         updated_at = NOW()
       WHERE job_outputs.user_id IS NOT DISTINCT FROM EXCLUDED.user_id AND job_outputs.status <> 'deleted'
       RETURNING id`,
      [
        output.id,
        output.jobId,
        output.userId,
        output.kind,
        output.url,
        output.storageUrl,
        thumb,
        output.previewUrl,
        output.mimeType,
        output.width,
        output.height,
        output.kind === 'video' && output.durationSec !== null ? Math.round(output.durationSec) : output.durationSec,
        output.position,
        output.status,
        JSON.stringify(output.metadata ?? {}),
      ]
    );
    if (persisted.length !== 1) {
      throw new Error('Job output ownership does not match the owning job.');
    }
    available.push(thumb === output.thumbUrl ? output : { ...output, thumbUrl: thumb });
  }
  return available;
  };
  return options.executor ? persist(options.executor) : withDbTransaction(persist);
}

export async function upsertLegacyJobOutputs(row: LegacyJobMediaRow, options: {
  requireMcpPromotion?: boolean; promoteMcpOutputsFn?: typeof promoteCompletedMcpJobOutputs;
} = {}): Promise<void> {
  const outputs = await persistAvailableJobOutputs(mapLegacyJobRowToOutputs(row));
  if (!outputs.length) return;
  const promote = options.promoteMcpOutputsFn ?? promoteCompletedMcpJobOutputs;
  if (options.requireMcpPromotion) {
    const result = await promote(outputs);
    if (result.failed > 0) throw new Error('Completed MCP output library promotion is pending.');
    if (result.promoted < outputs.length) {
      const ownedQuotes = await query<{ job_id: string }>(`SELECT job_id FROM mcp_generation_quotes
        WHERE job_id = $1 AND user_id IS NOT DISTINCT FROM $2 LIMIT 1`, [row.job_id, row.user_id]);
      if (ownedQuotes.length) throw new Error('Owned MCP output library promotion is pending.');
    }
    return;
  }
  await promote(outputs).catch((error) => {
    console.warn('[media-library] failed to promote completed MCP job outputs', {
      jobId: row.job_id,
      error,
    });
  });
}

export async function listJobOutputsByJobIds(
  jobIds: string[],
  options: { ensureSchema?: boolean; userId?: string } = {}
): Promise<Map<string, JobOutputRecord[]>> {
  const ids = Array.from(new Set(jobIds.filter(Boolean)));
  const map = new Map<string, JobOutputRecord[]>();
  if (!ids.length) return map;
  if (options.ensureSchema !== false) await ensureMediaLibrarySchema();
  const rows = await query<DbJobOutputRow>(
    `SELECT id, job_id, user_id, kind, url, storage_url, thumb_url, preview_url, mime_type, width, height,
            duration_sec, position, status, metadata, created_at
       FROM job_outputs
      WHERE job_id = ANY($1::text[]) ${options.userId === undefined ? '' : 'AND user_id = $2'}
      ORDER BY job_id ASC, kind ASC, position ASC`,
    options.userId === undefined ? [ids] : [ids, options.userId]
  );
  rows.forEach((row) => {
    const output = mapOutputRow(row);
    const existing = map.get(output.jobId) ?? [];
    existing.push(output);
    map.set(output.jobId, existing);
  });
  return map;
}

export function applyOutputsToJobPayload<T extends {
  jobId: string;
  thumbUrl?: string | null;
  previewFrame?: string | null;
  heroRenderId?: string | null;
  videoUrl?: string | null;
  audioUrl?: string | null;
  previewVideoUrl?: string | null;
  playbackVideoUrl?: string | null;
  lastFrameUrl?: string | null;
  renderIds?: string[] | null;
  renderThumbUrls?: string[] | null;
  imageRenders?: ImageRenderEntry[];
}>(job: T, outputs: JobOutputRecord[] | undefined): T {
  if (!outputs?.length) return job;
  // Missing historical rows retain their fallback; explicit tombstones retire it.
  const visible = outputs.filter(output => output.status !== 'deleted');
  const removed = outputs.filter(output => output.status === 'deleted');
  const removedVideo = removed.some(output => output.kind === 'video');
  const removedAudio = removed.some(output => output.kind === 'audio');
  const removedImages = removed.some(output => output.kind === 'image' && output.metadata.role !== 'last_frame');
  const removedFrame = removed.some(output => output.metadata.role === 'last_frame');
  const videos = visible.filter((output) => output.kind === 'video').sort((a, b) => a.position - b.position);
  const audios = visible.filter((output) => output.kind === 'audio').sort((a, b) => a.position - b.position);
  const images = visible.filter((output) => output.kind === 'image' && output.metadata.role !== 'last_frame').sort((a, b) => a.position - b.position);
  const lastFrame = visible.find(output => output.kind === 'image' && output.metadata.role === 'last_frame');
  const firstVideo = videos[0];
  const firstAudio = audios[0];
  const imageEntries = images.map((output) => ({
    url: output.url,
    sourceOutputId: output.id,
    ...imageDisplayFields(output.metadata.imageDisplay, output.url, output.previewUrl),
    thumbUrl: output.thumbUrl ?? output.url,
    width: output.width,
    height: output.height,
    mimeType: output.mimeType,
  }));
  const renderEntries = buildStoredImageRenderEntries(imageEntries);
  const retireCover = removedVideo || removedImages;
  const thumbUrl = firstVideo?.thumbUrl ?? images[0]?.thumbUrl ?? (retireCover ? images[0]?.url ?? null : job.thumbUrl);
  return {
    ...job,
    videoUrl: firstVideo?.url ?? (removedVideo ? null : job.videoUrl),
    previewVideoUrl: firstVideo?.previewUrl ?? (removedVideo ? null : job.previewVideoUrl),
    ...(typeof firstVideo?.metadata.playbackVideoUrl === 'string' ? { playbackVideoUrl: firstVideo.metadata.playbackVideoUrl } : removedVideo ? { playbackVideoUrl: null } : {}),
    ...(lastFrame ? { lastFrameUrl: lastFrame.url } : removedFrame || removedVideo ? { lastFrameUrl: null } : {}),
    audioUrl: firstAudio?.url ?? (removedAudio ? null : job.audioUrl),
    thumbUrl,
    ...(retireCover ? { previewFrame: thumbUrl ?? null } : {}),
    ...(removedImages ? { heroRenderId: images[0]?.id ?? null } : {}),
    renderIds: images.length || removedImages ? images.map((output) => output.url) : job.renderIds,
    imageRenders: renderEntries.length || removedImages ? parseStoredImageRenders(renderEntries).entries : job.imageRenders,
    renderThumbUrls: renderEntries.length || removedImages ? renderEntries.map((entry) => entry.thumb_url) : job.renderThumbUrls,
  };
}

export async function listRecentOutputs(params: {
  userId: string;
  kind?: import('../media-library-records').MediaKind | null;
  surface?: string | null;
  limit?: number;
}): Promise<JobOutputRecord[]> {
  const requestedLimit = Math.min(200, Math.max(1, params.limit ?? 50));
  const items: JobOutputRecord[] = [];
  let cursor: string | null = null;
  do {
    const page = await listRecentOutputPage({
      ...params,
      limit: Math.min(100, requestedLimit - items.length),
      cursor,
    });
    items.push(...page.items);
    cursor = page.nextCursor;
  } while (cursor && items.length < requestedLimit);
  return items.slice(0, requestedLimit);
}

export async function listRecentOutputPage(params: {
  userId: string;
  kind?: import('../media-library-records').MediaKind | null;
  surface?: string | null;
  limit?: number;
  cursor?: string | null;
  q?: string | null;
  jobId?: string | null;
}, options: { ensureSchema?: boolean } = {}): Promise<MediaLibraryPage<JobOutputRecord>> {
  if (options.ensureSchema !== false) await ensureMediaLibrarySchema();
  const limit = resolveMediaLibraryLimit(params.limit);
  const cursor = decodeMediaLibraryCursor(params.cursor);
  const searchPattern = buildMediaLibrarySearchPattern(params.q);
  const rows = await query<DbJobOutputRow>(
    `WITH ${libraryIdentityCtes()} SELECT o.id, o.job_id, o.user_id, o.kind, o.url, o.storage_url, o.thumb_url, o.preview_url, o.mime_type,
            o.width, o.height, o.duration_sec, o.position, o.status, o.metadata, o.created_at,
            saved.id AS saved_asset_id,
            j.prompt AS job_prompt,
            CASE WHEN $4::text = 'storyboard' THEN j.settings_snapshot->'storyboardSequence' END AS storyboard_sequence,
            CASE WHEN $4::text = 'storyboard' AND j.surface='storyboard' THEN COALESCE(j.settings_snapshot->'storyboardReview',
              jsonb_build_object('script',j.settings_snapshot->'storyboardScript','version',0)) END AS storyboard_script,
            j.duration_sec AS job_duration_sec,
            j.aspect_ratio AS job_aspect_ratio
       FROM job_outputs o
       JOIN app_jobs j ON j.job_id = o.job_id AND j.user_id = o.user_id
       LEFT JOIN media_assets saved
         ON saved.user_id = $1
        AND saved.source_output_id = o.id
        AND saved.deleted_at IS NULL
      WHERE o.user_id = $1
        AND ${activeLibrarySourceSql('job-output','o.id','o.kind')}
        AND ($5::text IS NOT NULL OR ${applicationJobSql('j')})
        AND j.hidden IS NOT TRUE
        AND o.status = 'ready'
        AND ($3::text IS NULL OR o.kind = $3::text)
        AND ($4::text IS NULL OR j.surface = $4::text OR j.settings_snapshot->>'surface' = $4::text)
        AND ($4::text IS NULL OR $4::text <> 'storyboard' OR o.job_id NOT LIKE 'storyboard_kling_first_frame_%')
        AND ($5::text IS NULL OR o.job_id = $5::text)
        AND (
          $6::text IS NULL
          OR COALESCE(j.prompt, '') ILIKE $6::text ESCAPE '\\'
          OR o.job_id ILIKE $6::text ESCAPE '\\'
          OR COALESCE(o.metadata->>'label', '') ILIKE $6::text ESCAPE '\\'
          OR COALESCE(o.metadata->>'fileName', o.metadata->>'filename', '') ILIKE $6::text ESCAPE '\\'
        )
        AND (
          $7::timestamptz IS NULL
          OR (o.created_at, o.id) < ($7::timestamptz, $8::text)
        )
      ORDER BY o.created_at DESC, o.id DESC
      LIMIT $2`,
    [
      params.userId,
      limit + 1,
      params.kind ?? null,
      params.surface ?? null,
      params.jobId ?? null,
      searchPattern,
      cursor?.createdAt ?? null,
      cursor?.id ?? null,
    ]
  );
  return sliceMediaLibraryPage(rows.map(mapOutputRow), limit);
}

export async function listStoryboardKlingFirstFrameOutputs(params: {
  userId: string;
  parentJobIds: string[];
}, options: { ensureSchema?: boolean } = {}): Promise<Map<string, JobOutputRecord>> {
  if (options.ensureSchema !== false) await ensureMediaLibrarySchema();
  const parentJobIds = Array.from(
    new Set(
      params.parentJobIds.filter(
        (jobId) => jobId.startsWith('storyboard_') && !jobId.startsWith('storyboard_kling_first_frame_')
      )
    )
  );
  const outputs = new Map<string, JobOutputRecord>();
  if (!parentJobIds.length) return outputs;

  const rows = await query<DbJobOutputRow & { parent_job_id: string }>(
    `SELECT parent.job_id AS parent_job_id,
            o.id, o.job_id, o.user_id, o.kind, o.url, o.storage_url, o.thumb_url, o.preview_url, o.mime_type,
            o.width, o.height, o.duration_sec, o.position, o.status, o.metadata, o.created_at,
            NULL::text AS saved_asset_id,
            child.prompt AS job_prompt,
            child.duration_sec AS job_duration_sec,
            child.aspect_ratio AS job_aspect_ratio
       FROM app_jobs parent
       JOIN LATERAL (
         SELECT child.*
           FROM app_jobs child
          WHERE child.user_id = parent.user_id
            AND child.job_id LIKE 'storyboard_kling_first_frame_%'
            AND child.status = 'completed'
            AND (
              child.settings_snapshot->'storyboard'->>'parentJobId' = parent.job_id
              OR (
                child.settings_snapshot->'storyboard'->>'parentJobId' IS NULL
                AND child.created_at >= parent.created_at
                AND child.created_at <= parent.created_at + INTERVAL '20 minutes'
                AND NOT EXISTS (
                  SELECT 1
                    FROM app_jobs next_parent
                   WHERE next_parent.user_id = parent.user_id
                     AND next_parent.job_id = ANY($2::text[])
                     AND next_parent.job_id <> parent.job_id
                     AND next_parent.job_id NOT LIKE 'storyboard_kling_first_frame_%'
                     AND next_parent.created_at > parent.created_at
                     AND next_parent.created_at < child.created_at
                )
              )
            )
          ORDER BY
            CASE WHEN child.settings_snapshot->'storyboard'->>'parentJobId' = parent.job_id THEN 0 ELSE 1 END,
            child.created_at ASC
          LIMIT 1
       ) child ON TRUE
       JOIN job_outputs o
         ON o.job_id = child.job_id
        AND o.kind = 'image'
        AND o.status = 'ready'
      WHERE parent.user_id = $1
        AND parent.job_id = ANY($2::text[])`,
    [params.userId, parentJobIds]
  );

  rows.forEach((row) => {
    outputs.set(row.parent_job_id, mapOutputRow(row));
  });
  return outputs;
}
