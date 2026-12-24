import {
  VIDEO_SEO_EDITORIAL_ENTRIES,
  VIDEO_SEO_INTENTS,
  VIDEO_SEO_STATUSES,
  getVideoSeoEditorialEntry,
  type VideoSeoEditorialEntry,
  type VideoSeoIntent,
  type VideoSeoStatus,
} from '@/config/video-seo-editorial';
import { VIDEO_SEO_WATCHLIST } from '@/config/video-seo-watchlist';
import { isDatabaseConfigured, query } from '@/lib/db';
import { normalizeEngineId } from '@/lib/engine-alias';
import { resolveExampleCanonicalSlug } from '@/lib/examples-links';
import {
  buildDefaultVideoSeoCanonicalSlug,
  normalizeVideoSeoCanonicalSlug,
} from '@/lib/video-seo-canonical';
import {
  getDuplicateVideoObjectNames,
  validateVideoSeoEditorialEntry,
  type VideoSeoEditorialQaContext,
  type VideoSeoEditorialQaResult,
} from '@/lib/video-seo-editorial-qa';
import type { GalleryVideo } from '@/server/videos';

export type PersistedVideoSeoEditorialEntry = VideoSeoEditorialEntry & {
  source: 'code' | 'database';
  rolloutExcluded: boolean;
  notes: string | null;
  // Only updatedAt is used for optimistic concurrency.
  publicUpdatedAt?: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
};

type VideoSeoPageRow = {
  video_id: string;
  seo_status: string;
  seo_title: string | null;
  meta_description: string | null;
  h1: string | null;
  video_object_name: string | null;
  short_description: string | null;
  editorial_prompt_breakdown: string | null;
  target_keyword: string | null;
  intent: string | null;
  model_slug: string | null;
  examples_slug: string | null;
  canonical_slug: string | null;
  show_source_images: boolean | null;
  rollout_excluded: boolean | null;
  notes: string | null;
  public_updated_at: string | null;
  updated_at: string | null;
  updated_by: string | null;
};

type EditableInput = Partial<Omit<VideoSeoEditorialEntry, 'id'>> & {
  id?: string;
  videoId?: string;
  notes?: string | null;
  allowCanonicalSlugChange?: boolean;
};

type VideoSeoEditorialUpdateValidationOptions = {
  videoId: string;
  payload: unknown;
  fallback?: VideoSeoEditorialEntry | null;
  qaContext?: VideoSeoEditorialQaContext;
  otherEntries?: readonly VideoSeoEditorialEntry[];
};

export type VideoSeoEditorialUpdateValidationResult =
  | {
      ok: true;
      entry: VideoSeoEditorialEntry;
      qa: VideoSeoEditorialQaResult;
    }
  | {
      ok: false;
      error: string;
      qa?: VideoSeoEditorialQaResult;
    };

const FALLBACK_PROMPT = 'Review this generated video candidate and replace the draft copy before approving it for video SEO.';
const APPROVED_REQUIRED_FIELDS = [
  'seoTitle',
  'metaDescription',
  'h1',
  'videoObjectName',
  'shortDescription',
  'targetKeyword',
  'intent',
  'modelSlug',
  'examplesSlug',
] as const satisfies readonly (keyof VideoSeoEditorialEntry)[];

function cleanText(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value.trim() : fallback;
}

function truncate(value: string, maxLength: number): string {
  const clean = value.replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLength) return clean;
  return clean.slice(0, Math.max(0, maxLength - 1)).trimEnd();
}

function isUndefinedTableError(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && (error as { code?: unknown }).code === '42P01';
}

export function normalizeVideoSeoStatus(value: unknown, fallback: VideoSeoStatus = 'draft'): VideoSeoStatus {
  return VIDEO_SEO_STATUSES.includes(value as VideoSeoStatus) ? (value as VideoSeoStatus) : fallback;
}

export function normalizeVideoSeoIntent(value: unknown, fallback: VideoSeoIntent = 'prompt-example'): VideoSeoIntent {
  return VIDEO_SEO_INTENTS.includes(value as VideoSeoIntent) ? (value as VideoSeoIntent) : fallback;
}

function isEditableInput(value: unknown): value is EditableInput {
  return typeof value === 'object' && value !== null;
}

function isValidSeoStatus(value: unknown): value is VideoSeoStatus {
  return VIDEO_SEO_STATUSES.includes(value as VideoSeoStatus);
}

function isValidSeoIntent(value: unknown): value is VideoSeoIntent {
  return VIDEO_SEO_INTENTS.includes(value as VideoSeoIntent);
}

function buildFallbackCanonicalSlug(videoId: string, entry: Partial<VideoSeoEditorialEntry>): string {
  return buildDefaultVideoSeoCanonicalSlug({
    videoId,
    title: entry.seoTitle,
    h1: entry.h1,
    videoObjectName: entry.videoObjectName,
    targetKeyword: entry.targetKeyword,
  });
}

function resolveCanonicalSlug(videoId: string, entry: Partial<VideoSeoEditorialEntry>, explicit?: unknown): string {
  return normalizeVideoSeoCanonicalSlug(explicit) || normalizeVideoSeoCanonicalSlug(entry.canonicalSlug) || buildFallbackCanonicalSlug(videoId, entry);
}

function mapVideoSeoPageRow(row: VideoSeoPageRow): PersistedVideoSeoEditorialEntry {
  const entry = {
    id: row.video_id,
    seoStatus: normalizeVideoSeoStatus(row.seo_status),
    seoTitle: row.seo_title ?? '',
    metaDescription: row.meta_description ?? '',
    h1: row.h1 ?? '',
    videoObjectName: row.video_object_name ?? '',
    shortDescription: row.short_description ?? '',
    editorialPromptBreakdown: row.editorial_prompt_breakdown ?? '',
    targetKeyword: row.target_keyword ?? '',
    intent: normalizeVideoSeoIntent(row.intent),
    modelSlug: row.model_slug ?? '',
    examplesSlug: row.examples_slug ?? '',
    canonicalSlug: row.canonical_slug ?? '',
    showSourceImages: Boolean(row.show_source_images),
    source: 'database' as const,
    rolloutExcluded: Boolean(row.rollout_excluded),
    notes: row.notes ?? null,
    publicUpdatedAt: row.public_updated_at ?? row.updated_at ?? null,
    updatedAt: row.updated_at ?? null,
    updatedBy: row.updated_by ?? null,
  };
  return {
    ...entry,
    canonicalSlug: resolveCanonicalSlug(row.video_id, entry, row.canonical_slug),
  };
}

function withCodeSource(entry: VideoSeoEditorialEntry): PersistedVideoSeoEditorialEntry {
  return {
    ...entry,
    canonicalSlug: resolveCanonicalSlug(entry.id, entry, entry.canonicalSlug),
    source: 'code',
    rolloutExcluded: false,
    notes: null,
    updatedAt: null,
    updatedBy: null,
  };
}

const VIDEO_SEO_PAGE_SELECT = `
SELECT video_id, seo_status, seo_title, meta_description, h1, video_object_name,
               short_description,
               to_jsonb(video_seo_pages)->>'editorial_prompt_breakdown' AS editorial_prompt_breakdown,
               target_keyword, intent, model_slug, examples_slug,
               to_jsonb(video_seo_pages)->>'canonical_slug' AS canonical_slug,
               COALESCE((to_jsonb(video_seo_pages)->>'show_source_images')::boolean, false) AS show_source_images,
               COALESCE((to_jsonb(video_seo_pages)->>'rollout_excluded')::boolean, false) AS rollout_excluded,
               to_jsonb(video_seo_pages)->>'public_updated_at' AS public_updated_at,
               notes, updated_at::text AS updated_at, updated_by::text AS updated_by
        FROM video_seo_pages
`;

export async function listVideoSeoEditorialEntries(): Promise<PersistedVideoSeoEditorialEntry[]> {
  const codeEntries = new Map(VIDEO_SEO_EDITORIAL_ENTRIES.map((entry) => [entry.id, withCodeSource(entry)]));
  if (!isDatabaseConfigured()) {
    return [...codeEntries.values()];
  }

  try {
    const rows = await query<VideoSeoPageRow>(
      `${VIDEO_SEO_PAGE_SELECT} ORDER BY updated_at DESC, video_id ASC`
    );
    for (const row of rows) {
      codeEntries.set(row.video_id, mapVideoSeoPageRow(row));
    }
  } catch (error) {
    if (!isUndefinedTableError(error)) {
      console.warn('[video-seo-editorial] failed to list persisted pages', error);
    }
  }

  return [...codeEntries.values()];
}

export async function listVideoSeoEditorialEntryMap(): Promise<Map<string, PersistedVideoSeoEditorialEntry>> {
  const entries = await listVideoSeoEditorialEntries();
  return new Map(entries.map((entry) => [entry.id, entry] as const));
}

export async function getResolvedVideoSeoEditorialEntry(id?: string | null): Promise<PersistedVideoSeoEditorialEntry | null> {
  if (!id) return null;
  if (isDatabaseConfigured()) {
    try {
      const rows = await query<VideoSeoPageRow>(`${VIDEO_SEO_PAGE_SELECT} WHERE video_id=$1 LIMIT 1`, [id]);
      if (rows[0]) return mapVideoSeoPageRow(rows[0]);
    } catch (error) {
      if (!isUndefinedTableError(error)) console.warn('[video-seo-editorial] failed to read persisted page', error);
    }
  }
  const entry = getVideoSeoEditorialEntry(id);
  return entry ? withCodeSource(entry) : null;
}

export async function getResolvedVideoSeoEditorialEntryByIdentifier(
  identifier?: string | null
): Promise<PersistedVideoSeoEditorialEntry | null> {
  if (!identifier) return null;
  const entries = await listVideoSeoEditorialEntries();
  const directMatch = entries.find((entry) => entry.id === identifier);
  if (directMatch) return directMatch;
  const requestedSlug = normalizeVideoSeoCanonicalSlug(identifier);
  if (!requestedSlug) return null;
  return entries.find((entry) => normalizeVideoSeoCanonicalSlug(entry.canonicalSlug) === requestedSlug) ?? null;
}

type VideoSeoRolloutEntry = {
  id: string;
  rolloutExcluded: boolean;
};

export function resolveVideoSeoRolloutIds(
  baseIds: readonly string[],
  editorialEntries: readonly VideoSeoRolloutEntry[]
): string[] {
  const ids = new Set(baseIds);
  for (const entry of editorialEntries) {
    if (entry.rolloutExcluded) {
      ids.delete(entry.id);
    } else {
      ids.add(entry.id);
    }
  }
  return [...ids];
}

export function canRemoveVideoSeoEditorialEntryFromRollout(
  entry: Pick<PersistedVideoSeoEditorialEntry, 'seoStatus' | 'rolloutExcluded'>
): boolean {
  return (
    !entry.rolloutExcluded &&
    (entry.seoStatus === 'candidate' || entry.seoStatus === 'draft' || entry.seoStatus === 'needs_edits')
  );
}

export function resolveCodeVideoSeoEditorialEntry(id?: string | null): PersistedVideoSeoEditorialEntry | null {
  const entry = getVideoSeoEditorialEntry(id);
  return entry ? withCodeSource(entry) : null;
}

export function buildDraftVideoSeoEditorialEntry(video: GalleryVideo): VideoSeoEditorialEntry {
  const normalizedEngine = normalizeEngineId(video.engineId) ?? video.engineId;
  const modelSlug = normalizedEngine || '';
  const examplesSlug = resolveExampleCanonicalSlug(modelSlug) ?? '';
  const prompt = video.promptExcerpt || video.prompt || FALLBACK_PROMPT;
  const promptSummary = truncate(prompt || FALLBACK_PROMPT, 96);
  const engineLabel = video.engineLabel || modelSlug || 'AI video engine';
  const draftTitle = truncate(`${engineLabel} video SEO candidate`, 80);
  const shortDescription = truncate(
    `Draft watch page for a ${engineLabel} video candidate. Review the prompt, target keyword, model link and examples family before approval.`,
    220
  );

  return {
    id: video.id,
    seoStatus: 'draft',
    seoTitle: draftTitle,
    metaDescription: truncate(`Review this ${engineLabel} video candidate before approving it for Google video indexing. Prompt: ${promptSummary}`, 160),
    h1: truncate(`${engineLabel} video SEO candidate`, 86),
    videoObjectName: draftTitle,
    shortDescription,
    targetKeyword: '',
    intent: 'prompt-example',
    modelSlug,
    examplesSlug,
    canonicalSlug: buildDefaultVideoSeoCanonicalSlug({
      videoId: video.id,
      title: `${engineLabel} ${promptSummary}`,
    }),
  };
}

export function normalizeVideoSeoEditorialInput(
  videoId: string,
  input: EditableInput,
  fallback?: VideoSeoEditorialEntry | null
): VideoSeoEditorialEntry {
  const source = fallback ?? resolveCodeVideoSeoEditorialEntry(videoId);
  const seoTitle = cleanText(input.seoTitle, source?.seoTitle ?? '');
  const h1 = cleanText(input.h1, source?.h1 ?? '');
  const videoObjectName = cleanText(input.videoObjectName, source?.videoObjectName ?? '');
  const targetKeyword = cleanText(input.targetKeyword, source?.targetKeyword ?? '');
  const canonicalSlug =
    normalizeVideoSeoCanonicalSlug(input.canonicalSlug) ||
    normalizeVideoSeoCanonicalSlug(source?.canonicalSlug) ||
    buildDefaultVideoSeoCanonicalSlug({
      videoId,
      title: seoTitle,
      h1,
      videoObjectName,
      targetKeyword,
    });

  return {
    id: videoId,
    seoStatus: normalizeVideoSeoStatus(input.seoStatus, source?.seoStatus ?? 'draft'),
    seoTitle,
    metaDescription: cleanText(input.metaDescription, source?.metaDescription ?? ''),
    h1,
    videoObjectName,
    shortDescription: cleanText(input.shortDescription, source?.shortDescription ?? ''),
    editorialPromptBreakdown: cleanText(input.editorialPromptBreakdown, source?.editorialPromptBreakdown ?? ''),
    targetKeyword,
    intent: normalizeVideoSeoIntent(input.intent, source?.intent ?? 'prompt-example'),
    modelSlug: cleanText(input.modelSlug, source?.modelSlug ?? ''),
    examplesSlug: cleanText(input.examplesSlug, source?.examplesSlug ?? ''),
    canonicalSlug,
    showSourceImages:
      typeof input.showSourceImages === 'boolean'
        ? input.showSourceImages
        : Boolean(source?.showSourceImages),
  };
}

export function validateVideoSeoEditorialUpdatePayload({
  videoId,
  payload,
  fallback,
  qaContext,
  otherEntries,
}: VideoSeoEditorialUpdateValidationOptions): VideoSeoEditorialUpdateValidationResult {
  if (!isEditableInput(payload)) {
    return { ok: false, error: 'Invalid payload' };
  }
  if ('seoStatus' in payload && !isValidSeoStatus(payload.seoStatus)) {
    return { ok: false, error: 'Invalid seoStatus' };
  }
  if ('intent' in payload && !isValidSeoIntent(payload.intent)) {
    return { ok: false, error: 'Invalid intent' };
  }

  const source = fallback ?? resolveCodeVideoSeoEditorialEntry(videoId);
  const entry = normalizeVideoSeoEditorialInput(videoId, payload, source);
  const lockedCanonicalSlug = normalizeVideoSeoCanonicalSlug(source?.canonicalSlug);
  if (
    lockedCanonicalSlug &&
    entry.canonicalSlug !== lockedCanonicalSlug &&
    payload.allowCanonicalSlugChange !== true
  ) {
    return {
      ok: false,
      error: 'Canonical slug is locked. Unlock and confirm the canonical URL change before saving.',
    };
  }

  const duplicateVideoObjectNames =
    qaContext?.duplicateVideoObjectNames ??
    (otherEntries
      ? getDuplicateVideoObjectNames([...otherEntries.filter((otherEntry) => otherEntry.id !== videoId), entry])
      : undefined);
  const qa = validateVideoSeoEditorialEntry(entry, {
    ...qaContext,
    ...(duplicateVideoObjectNames ? { duplicateVideoObjectNames } : {}),
  });
  if (entry.seoStatus !== 'approved') {
    return { ok: true, entry, qa };
  }

  const missingFields = APPROVED_REQUIRED_FIELDS.filter((field) => cleanText(entry[field]).length === 0);
  if (missingFields.length) {
    return {
      ok: false,
      error: `Approved video SEO pages require: ${missingFields.join(', ')}`,
      qa,
    };
  }
  if (!qa.passed) {
    return {
      ok: false,
      error: `Approved video SEO page failed QA: ${qa.errors.join(' ')}`,
      qa,
    };
  }

  return { ok: true, entry, qa };
}

class VideoSeoConflictError extends Error {
  name = 'VideoSeoConflictError';
  constructor() { super('Une fiche existe déjà ou a été modifiée. Rouvre-la avant de continuer.'); }
}

// Compare the values presented by the editor. Older rows can have an implicit
// canonical slug that a save would otherwise materialize as a false revision.
function unchangedPublicCopy(entry: VideoSeoEditorialEntry & { rolloutExcluded?: boolean }, previous: PersistedVideoSeoEditorialEntry) {
  if (previous.id !== entry.id || previous.rolloutExcluded !== Boolean(entry.rolloutExcluded)) return false;
  const before = normalizeVideoSeoEditorialInput(previous.id, previous);
  const after = normalizeVideoSeoEditorialInput(entry.id, entry);
  return (Object.keys(before) as (keyof VideoSeoEditorialEntry)[]).every(key => before[key] === after[key]);
}

async function initialCodeRevision(entry: VideoSeoEditorialEntry): Promise<string | null> {
  const prior = resolveCodeVideoSeoEditorialEntry(entry.id);
  if (!prior || !unchangedPublicCopy(entry, prior)) return null;
  const watch = VIDEO_SEO_WATCHLIST.find(video => video.id === entry.id);
  if (!watch) return null;
  // Only a first save of unchanged code-backed copy needs to seed the clock.
  // Leave older database branches writable while migration 114 rolls out.
  const columns = await query<{ available: boolean }>(`
    SELECT EXISTS (SELECT 1 FROM pg_attribute WHERE attrelid = 'video_seo_pages'::regclass
      AND attname = 'public_updated_at' AND NOT attisdropped) AS available`);
  return columns[0]?.available ? watch.modifiedAt ?? watch.publishedAt : null;
}

export async function upsertVideoSeoEditorialEntry(
  entry: VideoSeoEditorialEntry & { rolloutExcluded?: boolean },
  updatedBy?: string | null,
  notes?: string | null,
  options: {
    mode?: 'edit' | 'create' | 'remove';
    expectedUpdatedAt?: string | null;
    previous?: PersistedVideoSeoEditorialEntry | null;
  } = {}
): Promise<PersistedVideoSeoEditorialEntry> {
  if (!isDatabaseConfigured()) {
    throw new Error('Database unavailable');
  }

  // The create endpoint can restore a removed draft, but must never replace existing copy.
  const mode = options.mode ?? 'edit';
  if (mode === 'create' && getVideoSeoEditorialEntry(entry.id)) {
    const current = await getResolvedVideoSeoEditorialEntry(entry.id);
    if (!current?.rolloutExcluded) throw new VideoSeoConflictError();
  }
  const { previous, expectedUpdatedAt } = options;
  const noteOnly = mode === 'edit' && previous?.source === 'database'
    && expectedUpdatedAt != null && previous.updatedAt === expectedUpdatedAt && unchangedPublicCopy(entry, previous);
  const initialRevision = mode === 'edit' && expectedUpdatedAt == null ? await initialCodeRevision(entry) : null;
  const assignment = noteOnly
    ? 'notes = EXCLUDED.notes, updated_by = EXCLUDED.updated_by, updated_at = NOW()'
    : mode === 'edit' ? `
        seo_status = EXCLUDED.seo_status,
        seo_title = EXCLUDED.seo_title,
        meta_description = EXCLUDED.meta_description,
        h1 = EXCLUDED.h1,
        video_object_name = EXCLUDED.video_object_name,
        short_description = EXCLUDED.short_description,
        editorial_prompt_breakdown = EXCLUDED.editorial_prompt_breakdown,
        target_keyword = EXCLUDED.target_keyword,
        intent = EXCLUDED.intent,
        model_slug = EXCLUDED.model_slug,
        examples_slug = EXCLUDED.examples_slug,
        canonical_slug = EXCLUDED.canonical_slug,
        show_source_images = EXCLUDED.show_source_images,
        rollout_excluded = EXCLUDED.rollout_excluded,
        notes = EXCLUDED.notes,
        updated_by = EXCLUDED.updated_by,
        updated_at = NOW()`
    : 'rollout_excluded = EXCLUDED.rollout_excluded, updated_by = EXCLUDED.updated_by, updated_at = NOW()';
  const checkRevision = mode !== 'create' && options.expectedUpdatedAt !== undefined;
  const guard = mode === 'create'
    ? "WHERE video_seo_pages.rollout_excluded AND video_seo_pages.seo_status IN ('draft','candidate','needs_edits')"
    : checkRevision ? 'WHERE video_seo_pages.updated_at = $18::timestamptz' : '';

  const rows = await query<VideoSeoPageRow>(
    `
      INSERT INTO video_seo_pages (
        video_id, seo_status, seo_title, meta_description, h1, video_object_name,
        short_description, editorial_prompt_breakdown, target_keyword, intent, model_slug,
        examples_slug, canonical_slug, show_source_images, rollout_excluded, notes, updated_by
        ${initialRevision ? ', public_updated_at' : ''}
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17::uuid
              ${initialRevision ? (checkRevision ? ', $19::timestamptz' : ', $18::timestamptz') : ''})
      ON CONFLICT (video_id) DO UPDATE SET ${assignment}
      ${guard}
      RETURNING video_id, seo_status, seo_title, meta_description, h1, video_object_name,
                short_description, editorial_prompt_breakdown, target_keyword, intent, model_slug,
                examples_slug, canonical_slug, show_source_images, rollout_excluded, notes,
                to_jsonb(video_seo_pages)->>'public_updated_at' AS public_updated_at,
                updated_at::text AS updated_at, updated_by::text AS updated_by
    `,
    [
      entry.id,
      entry.seoStatus,
      entry.seoTitle,
      entry.metaDescription,
      entry.h1,
      entry.videoObjectName,
      entry.shortDescription,
      entry.editorialPromptBreakdown ?? '',
      entry.targetKeyword,
      entry.intent,
      entry.modelSlug,
      entry.examplesSlug,
      entry.canonicalSlug ?? '',
      Boolean(entry.showSourceImages),
      Boolean(entry.rolloutExcluded),
      notes ?? null,
      updatedBy ?? null,
      ...(checkRevision ? [options.expectedUpdatedAt] : []),
      ...(initialRevision ? [initialRevision] : []),
    ]
  );

  if (!rows[0]) {
    throw new VideoSeoConflictError();
  }
  return mapVideoSeoPageRow(rows[0]);
}

export async function removeVideoSeoEditorialEntryFromRollout(
  videoId: string,
  updatedBy?: string | null
): Promise<PersistedVideoSeoEditorialEntry> {
  const editorial = await getResolvedVideoSeoEditorialEntry(videoId);
  if (!editorial) {
    throw new Error('Video SEO candidate not found');
  }
  if (!canRemoveVideoSeoEditorialEntryFromRollout(editorial)) {
    throw new Error('Only active candidate, draft, or needs_edits pages can be removed from the rollout');
  }

  return upsertVideoSeoEditorialEntry(
    { ...editorial, rolloutExcluded: true },
    updatedBy,
    'Removed from the Video SEO rollout in admin',
    { mode:'remove',expectedUpdatedAt:editorial.updatedAt }
  );
}
