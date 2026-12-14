import { withLegacyGenerationFailures } from '@/server/legacy-generation-failures';
import { applicationJobSql, EXTERNAL_FAL_IMPORT_ORIGIN } from '@/server/app-job-origin';
import {
  buildRecentGenerationSurfaceFilterClause,
  RECENT_IMAGE_ENGINE_ALIASES,
  type RecentGenerationQueryParam,
  type RecentGenerationSurface,
} from './recent-generation-surface-filter';
import { query } from '@/lib/db';
import { COMPLETED_GENERATION_STATUSES } from './agent-generation-policy';
import {
  GENERATION_STATUS_SELECT,
  mapGenerationStatusRecordToAgent,
  type AgentGenerationStatus,
  type GenerationStatusRecord,
} from './generation-status';
export { mapRecentGenerationRecordToWeb } from './recent-generation-web-mapper';

export { buildRecentGenerationSurfaceFilterClause, RECENT_IMAGE_ENGINE_ALIASES };
export type { RecentGenerationQueryParam, RecentGenerationSurface };

export type RecentGenerationRecord = Omit<GenerationStatusRecord, 'thumb_url'> & {
  cursor_timestamp?: string;
  updated_at: string;
  thumb_url: string;
  has_audio: boolean | null;
  can_upscale: boolean | null;
  visibility: string | null;
  indexable: boolean | null;
};

export type RecentGenerationsResult = {
  items: AgentGenerationStatus[];
  nextCursor: string | null;
};

export const RECENT_GENERATIONS_SELECT = `id, job_id, user_id, updated_at, surface, billing_product_key, settings_snapshot, engine_id, engine_label, duration_sec, prompt, thumb_url, video_url, preview_video_url, audio_url, created_at, aspect_ratio, has_audio, can_upscale, preview_frame, final_price_cents, pricing_snapshot, currency, vendor_account_id, payment_status, stripe_payment_intent_id, stripe_charge_id, batch_id, group_id, iteration_index, iteration_count, render_ids, hero_render_id, local_key, message, eta_seconds, eta_label, visibility, indexable, status, progress, provider, provider_job_id`;

const MAX_AGENT_RECENT_LIMIT = 50;
const MAX_WEB_RECENT_LIMIT = 100;
const MAX_CURSOR_CHARS = 256;
export const ECMASCRIPT_TRIM_CHARACTERS_SQL = `CONCAT(
  E'\\t\\n\\f\\r ',
  CHR(11), CHR(160), CHR(5760),
  CHR(8192), CHR(8193), CHR(8194), CHR(8195), CHR(8196), CHR(8197),
  CHR(8198), CHR(8199), CHR(8200), CHR(8201), CHR(8202),
  CHR(8232), CHR(8233), CHR(8239), CHR(8287), CHR(12288), CHR(65279)
)`;
const STATUS_VALUES: Record<AgentGenerationStatus['status'], string[]> = {
  accepted: ['accepted', 'created', 'pending', 'queued', 'submitted', 'waiting'],
  running: ['in_progress', 'processing', 'running'],
  completed: ['completed', 'finished', 'success', 'succeeded'],
  failed: ['aborted', 'cancelled', 'canceled', 'error', 'errored', 'expired', 'failed', 'missing', 'not_found', 'provider_polling_stalled', 'timed_out', 'timeout'],
};

type RecentGenerationQuery = (sql: string, params?: ReadonlyArray<unknown>) => Promise<RecentGenerationRecord[]>;

export class RecentGenerationInputError extends Error {
  constructor(readonly field: 'cursor', message: string) {
    super(message);
    this.name = 'RecentGenerationInputError';
  }
}

export function parseRecentGenerationCursor(
  value: string | null | undefined,
  options: { strict?: boolean; precise?: boolean } = {}
): { createdAt: Date | null; id: number | null; exactTimestamp?: string } {
  if (!value) return { createdAt: null, id: null };
  const strict = options.strict === true;
  if (value.length > MAX_CURSOR_CHARS) {
    if (strict) throw new RecentGenerationInputError('cursor', 'cursor exceeds its size limit.');
    return { createdAt: null, id: null };
  }
  if (value.includes('|')) {
    const parts = value.split('|');
    const [timestampPart, idPart] = parts;
    const parsedDate = timestampPart ? new Date(timestampPart) : null;
    const createdAt = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : null;
    const exactTimestamp = options.precise && createdAt && /\.\d{6}Z$/.test(timestampPart)
      && timestampPart.slice(0, -4) + 'Z' === createdAt.toISOString() ? timestampPart : undefined;
    const parsedId = idPart ? Number.parseInt(idPart, 10) : NaN;
    const id = Number.isFinite(parsedId) ? parsedId : null;
    if (
      strict &&
      (
        parts.length !== 2 ||
        !createdAt ||
        id === null ||
        !Number.isSafeInteger(id) ||
        id < 0 ||
        String(id) !== idPart?.trim() ||
        (!exactTimestamp && timestampPart !== createdAt.toISOString())
      )
    ) {
      if (strict) throw new RecentGenerationInputError('cursor', 'cursor is invalid.');
    }
    return { createdAt, id, ...(exactTimestamp ? { exactTimestamp } : {}) };
  }
  const parsedId = Number.parseInt(value, 10);
  if (
    Number.isSafeInteger(parsedId) &&
    parsedId >= 0 &&
    (!strict || String(parsedId) === value.trim())
  ) {
    return { createdAt: null, id: parsedId };
  }
  if (strict) throw new RecentGenerationInputError('cursor', 'cursor is invalid.');
  return { createdAt: null, id: null };
}

function normalizeRecentLimit(value: number, fallback: number, max: number): number {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(1, Math.floor(value)));
}

export function formatRecentGenerationCursor(record: { created_at: string; id: number; cursor_timestamp?: string }): string {
  const createdAt = new Date(record.created_at);
  if (Number.isNaN(createdAt.getTime())) return String(record.id);
  return `${record.cursor_timestamp ?? createdAt.toISOString()}|${record.id}`;
}

function addFeedFilter(
  feedType: 'all' | 'video' | 'image',
  conditions: string[],
  params: RecentGenerationQueryParam[]
): void {
  if (feedType === 'all') return;
  params.push(RECENT_IMAGE_ENGINE_ALIASES);
  const aliasIndex = params.length;
  const aliasClause = `COALESCE(engine_id, '') = ANY($${aliasIndex}::text[])`;
  const heuristicClause = `((COALESCE(engine_id, '') = '' OR engine_id IS NULL) AND (render_ids IS NOT NULL OR (video_url IS NULL AND hero_render_id IS NOT NULL)))`;
  if (feedType === 'image') {
    conditions.push(`(
      surface IN ('image', 'character', 'angle', 'upscale')
      OR settings_snapshot->>'surface' IN ('image', 'character-builder', 'angle', 'upscale')
      OR job_id LIKE 'tool_angle_%'
      OR job_id LIKE 'tool_upscale_%'
      OR ${aliasClause}
      OR ${heuristicClause}
    )
    AND COALESCE(surface, '') NOT IN ('storyboard')
    AND COALESCE(settings_snapshot->>'surface', '') NOT IN ('storyboard')
    AND job_id NOT LIKE 'storyboard_%'`);
    return;
  }
  conditions.push(`NOT (
    surface IN ('image', 'storyboard', 'character', 'angle', 'audio', 'upscale', 'background-removal', 'tool')
    OR COALESCE(settings_snapshot->>'surface', surface) IN ('image', 'storyboard', 'character-builder', 'angle', 'audio', 'upscale', 'background-removal', 'tool')
    OR job_id LIKE 'tool_angle_%'
    OR job_id LIKE 'tool_upscale_%'
    OR job_id LIKE 'tool_background_removal_%'
    OR job_id LIKE 'storyboard_%'
    OR ${aliasClause}
    OR ${heuristicClause}
  )`);
}

async function readRecentGenerationRecords(params: {
  userId: string;
  feedType: 'all' | 'video' | 'image';
  requestedSurface: RecentGenerationSurface | null;
  status?: AgentGenerationStatus['status'] | null;
  cursor?: string | null;
  limit: number;
  maxLimit: number;
  strictCursor: boolean;
  applyWebFailurePolicy: boolean;
  queryFn?: RecentGenerationQuery;
}): Promise<RecentGenerationRecord[]> {
  const userId = params.userId.trim();
  if (!userId) return [];
  const defaultLimit = params.maxLimit === MAX_WEB_RECENT_LIMIT ? 24 : 20;
  const limit = normalizeRecentLimit(params.limit, defaultLimit, params.maxLimit);
  const queryParams: RecentGenerationQueryParam[] = [userId];
  const baseFailureClause =
    "NOT (LOWER(status) IN ('failed','error','errored','cancelled','canceled') AND updated_at < NOW() - INTERVAL '150 seconds')";
  const conditions = ['user_id = $1', 'hidden IS NOT TRUE'];
  if (params.applyWebFailurePolicy) {
    if (params.feedType === 'image' || params.feedType === 'all') {
      conditions.push(`(${baseFailureClause} OR render_ids IS NOT NULL)`);
    } else {
      conditions.push(baseFailureClause);
    }
  }
  if (params.requestedSurface) {
    conditions.push(buildRecentGenerationSurfaceFilterClause(params.requestedSurface, queryParams));
  } else {
    addFeedFilter(params.feedType, conditions, queryParams);
  }
  if (params.status) {
    queryParams.push(STATUS_VALUES[params.status]);
    conditions.push(`LOWER(COALESCE(status, '')) = ANY($${queryParams.length}::text[])`);
  }
  const cursor = parseRecentGenerationCursor(params.cursor, { strict: params.strictCursor });
  if (cursor.createdAt) {
    queryParams.push(cursor.createdAt, cursor.id ?? Number.MAX_SAFE_INTEGER);
    conditions.push(`(created_at, id) < ($${queryParams.length - 1}, $${queryParams.length})`);
  } else if (cursor.id !== null) {
    queryParams.push(cursor.id);
    conditions.push(`id < $${queryParams.length}`);
  }
  queryParams.push(limit + 1);
  const queryFn: RecentGenerationQuery = params.queryFn ?? query;
  const rows = await queryFn(
    `SELECT ${RECENT_GENERATIONS_SELECT}
       FROM app_jobs
      WHERE ${conditions.join(' AND ')} AND ${applicationJobSql()}
      ORDER BY created_at DESC, id DESC
      LIMIT $${queryParams.length}`,
    queryParams
  );
  return withLegacyGenerationFailures(rows.filter((record) => record.user_id === userId), queryFn);
}

function buildAgentSurfaceClauses(aliasesIndex: number): { image: string; video: string; audio: string } {
  const hasValidRenderEntry = `EXISTS (
    SELECT 1
      FROM jsonb_array_elements(CASE WHEN jsonb_typeof(j.render_ids) = 'array'
        THEN j.render_ids ELSE '[]'::jsonb END) AS render_entry(value)
     WHERE (jsonb_typeof(render_entry.value) = 'string'
       AND BTRIM(COALESCE(render_entry.value #>> '{}', ''), ${ECMASCRIPT_TRIM_CHARACTERS_SQL}) <> '')
        OR (jsonb_typeof(render_entry.value) = 'object'
       AND jsonb_typeof(render_entry.value->'url') = 'string'
       AND BTRIM(COALESCE(render_entry.value->>'url', ''), ${ECMASCRIPT_TRIM_CHARACTERS_SQL}) <> ''
     )
  )`;
  const classification = `(CASE
    WHEN LOWER(BTRIM(COALESCE(j.surface, ''))) IN ('image', 'storyboard', 'character', 'character-builder', 'angle', 'upscale')
      THEN 'image'
    WHEN LOWER(BTRIM(COALESCE(j.surface, ''))) = 'background-removal' THEN 'video'
    WHEN LOWER(BTRIM(COALESCE(j.surface, ''))) = 'audio' THEN 'audio'
    WHEN LOWER(BTRIM(COALESCE(j.settings_snapshot->>'surface', ''))) IN ('image', 'storyboard', 'character', 'character-builder', 'angle', 'upscale')
      THEN 'image'
    WHEN LOWER(BTRIM(COALESCE(j.settings_snapshot->>'surface', ''))) = 'background-removal' THEN 'video'
    WHEN LOWER(BTRIM(COALESCE(j.settings_snapshot->>'surface', ''))) = 'audio' THEN 'audio'
    WHEN j.job_id LIKE 'tool_angle_%' OR j.job_id LIKE 'angle_%' THEN 'image'
    WHEN j.job_id LIKE 'tool_upscale_%' OR j.job_id LIKE 'upscale_%' THEN 'image'
    WHEN j.job_id LIKE 'tool_background_removal_%' OR j.job_id LIKE 'background_removal_%'
      THEN 'video'
    WHEN j.job_id LIKE 'storyboard_%' THEN 'image'
    WHEN ${hasValidRenderEntry} THEN 'image'
    WHEN COALESCE(j.engine_id, '') = ANY($${aliasesIndex}::text[]) THEN 'image'
    ELSE 'video'
  END)`;
  return {
    image: `${classification} = 'image'`,
    video: `${classification} = 'video'`,
    audio: `${classification} = 'audio'`,
  };
}

/** Read newest-first with the visible account history index. Only request another batch
 * when the media projection rejected every candidate in the previous one. */
export async function* completedGenerationCandidatePages(userId: string, surface: 'video' | 'image') {
  const batchSize = 8;
  type Candidate = GenerationStatusRecord & { cursor_time: string };
  let before: Pick<Candidate, 'cursor_time' | 'id'> | undefined;
  const mediaCondition = surface === 'video'
    ? "NULLIF(BTRIM(j.video_url), '') IS NOT NULL"
    : "j.render_ids IS NOT NULL AND j.render_ids <> '[]'::jsonb";
  // Use original media presence to find candidates, including old rows without a
  // surface. The shared job mapper resolves the precise surface before signing.
  for (;;) {
    const args: unknown[] = [userId, COMPLETED_GENERATION_STATUSES, batchSize, surface];
    if (before) args.push(before.cursor_time, before.id);
    const rows: Candidate[] = await query<Candidate>(
      `SELECT ${GENERATION_STATUS_SELECT}, j.created_at::text AS cursor_time
         FROM app_jobs j
        WHERE j.user_id = $1 AND j.hidden IS NOT TRUE
          AND (${mediaCondition} OR (
            (j.surface = $4 OR (NULLIF(j.video_url, '') IS NULL AND (j.render_ids IS NULL OR j.render_ids = '[]'::jsonb)))
            AND EXISTS (
              SELECT 1 FROM job_outputs o WHERE o.job_id = j.job_id AND o.user_id = $1
                AND o.kind = $4 AND o.status = 'ready' AND o.metadata->>'role' IS DISTINCT FROM 'last_frame'
            )
          ))
          AND LOWER(BTRIM(j.status, (SELECT ${ECMASCRIPT_TRIM_CHARACTERS_SQL}))) = ANY($2::text[])
          AND j.settings_snapshot->>'origin' IS DISTINCT FROM '${EXTERNAL_FAL_IMPORT_ORIGIN}'
          ${before ? 'AND (j.created_at, j.id) < ($5::timestamptz, $6::bigint)' : ''}
        ORDER BY j.created_at DESC, j.id DESC
        LIMIT $3`,
      args,
    );
    if (rows.length) yield rows;
    if (rows.length < batchSize) return;
    before = rows[rows.length - 1];
  }
}

export async function readRecentAgentGenerationRecords(params: {
  userId: string;
  surface: 'video' | 'image' | 'audio' | null;
  status: AgentGenerationStatus['status'] | null;
  cursor?: string | null;
  limit: number;
  preciseCursor?: boolean;
  queryFn?: RecentGenerationQuery;
}): Promise<RecentGenerationRecord[]> {
  const userId = params.userId.trim();
  if (!userId) return [];
  const limit = normalizeRecentLimit(params.limit, 20, MAX_AGENT_RECENT_LIMIT);
  const queryParams: RecentGenerationQueryParam[] = [userId, RECENT_IMAGE_ENGINE_ALIASES];
  const surfaceClauses = buildAgentSurfaceClauses(2);
  const ownedConditions = [
    'j.user_id = $1',
    'j.hidden IS NOT TRUE',
    params.surface ? surfaceClauses[params.surface] : `(${surfaceClauses.image} OR ${surfaceClauses.video} OR ${surfaceClauses.audio})`,
  ];
  if (params.status) {
    queryParams.push(STATUS_VALUES[params.status]);
    ownedConditions.push(`LOWER(COALESCE(j.status, '')) = ANY($${queryParams.length}::text[])`);
  }

  const cursor = parseRecentGenerationCursor(params.cursor, { strict: true, precise: params.preciseCursor });
  let cursorClause = '';
  if (cursor.createdAt) {
    queryParams.push(cursor.exactTimestamp ?? cursor.createdAt, cursor.id ?? Number.MAX_SAFE_INTEGER);
    cursorClause = `WHERE (created_at, id) < ($${queryParams.length - 1}, $${queryParams.length})`;
  } else if (cursor.id !== null) {
    queryParams.push(cursor.id);
    cursorClause = `WHERE id < $${queryParams.length}`;
  }
  queryParams.push(limit + 1);
  const queryFn: RecentGenerationQuery = params.queryFn ?? query;
  const rows = await queryFn(
    `WITH ranked AS (
       SELECT ${RECENT_GENERATIONS_SELECT},
              ROW_NUMBER() OVER (
                PARTITION BY CASE
                  WHEN NULLIF(BTRIM(j.provider_job_id), '') IS NOT NULL
                    THEN 'provider:' || BTRIM(j.provider_job_id)
                  ELSE 'job:' || j.job_id
                END
                ORDER BY j.created_at DESC, j.id DESC
              ) AS provider_rank
         FROM app_jobs j
        WHERE ${ownedConditions.join(' AND ')} AND ${applicationJobSql('j')}
     ), deduped AS (
       SELECT ${RECENT_GENERATIONS_SELECT}
         FROM ranked
        WHERE provider_rank = 1
     )
     SELECT ${RECENT_GENERATIONS_SELECT}${params.preciseCursor ? `, to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.US"Z"') AS cursor_timestamp` : ''}
       FROM deduped
       ${cursorClause}
      ORDER BY created_at DESC, id DESC
      LIMIT $${queryParams.length}`,
    queryParams
  );
  return withLegacyGenerationFailures(rows.filter((record) => record.user_id === userId), queryFn);
}

export async function readRecentGenerationRecordsForWeb(params: {
  userId: string;
  feedType: 'all' | 'video' | 'image';
  requestedSurface: RecentGenerationSurface | null;
  cursor?: string | null;
  limit: number;
  queryFn?: RecentGenerationQuery;
}): Promise<RecentGenerationRecord[]> {
  return readRecentGenerationRecords({
    ...params,
    maxLimit: MAX_WEB_RECENT_LIMIT,
    strictCursor: false,
    applyWebFailurePolicy: true,
  });
}

export async function readOwnedGenerationRecordsByIds(params: {
  userId: string;
  jobIds: string[];
  queryFn?: RecentGenerationQuery;
}): Promise<RecentGenerationRecord[]> {
  const userId = params.userId.trim();
  const jobIds = Array.from(new Set(params.jobIds.map((jobId) => jobId.trim()).filter(Boolean)));
  if (!userId || !jobIds.length) return [];
  const queryFn: RecentGenerationQuery = params.queryFn ?? query;
  const rows = await queryFn(
    `SELECT ${RECENT_GENERATIONS_SELECT}
       FROM app_jobs
      WHERE user_id = $1
        AND job_id = ANY($2::text[])`,
    [userId, jobIds]
  );
  const allowedIds = new Set(jobIds);
  return withLegacyGenerationFailures(rows.filter((record) => record.user_id === userId && allowedIds.has(record.job_id)), queryFn);
}

export async function listRecentGenerations(params: {
  userId: string;
  surface?: 'video' | 'image' | 'audio' | null;
  status?: AgentGenerationStatus['status'] | null;
  cursor?: string | null;
  limit?: number;
  queryFn?: RecentGenerationQuery;
}): Promise<RecentGenerationsResult> {
  const limit = normalizeRecentLimit(params.limit ?? 20, 20, MAX_AGENT_RECENT_LIMIT);
  const rows = await readRecentAgentGenerationRecords({
    userId: params.userId,
    surface: params.surface ?? null,
    status: params.status ?? null,
    cursor: params.cursor,
    limit,
    queryFn: params.queryFn,
  });
  const items: Array<{ record: RecentGenerationRecord; status: AgentGenerationStatus }> = [];
  for (const record of rows) {
    if (record.user_id !== params.userId) continue;
    const status = mapGenerationStatusRecordToAgent(record);
    if (!status) continue;
    items.push({ record, status });
    if (items.length >= limit) break;
  }
  const hasMore = rows.length > limit;
  const last = items.at(-1)?.record;
  return {
    items: items.map((item) => item.status),
    nextCursor: hasMore && last ? formatRecentGenerationCursor(last) : null,
  };
}
