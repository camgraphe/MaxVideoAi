import authoredSources from '@/config/public-video-sources.json';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { customerPricingSnapshot } from '@/lib/customer-pricing-snapshot';
import { isPurchaseRoutingEngine } from '@/lib/video-purchase-decision';
import { projectRoutedVideoSettings } from '@/server/generations/routed-video-client-fields';
import type { MarketingMediaFile } from '@/lib/marketing-media';
import { normalizeMediaUrl } from '@/lib/media';
import { sanitizePublicRecreationSnapshot } from './public-recreation';
import { sanitizePublicVideoPricingSnapshot } from './public-pricing';
import { canonicalRecipe, type ReferenceAsset } from './canonical-recipe';
import { measuredEditRuntime } from './measured-edit-runtime';

type RecordValue = Record<string, unknown>;
export const MARKETING_PUBLICATION_IMPORT_SCHEMA = 'maxvideoai-marketing-publication/v1';
export const BYTEPLUS_MARKETING_SCHEMA = 'maxvideoai-byteplus-marketing/v1';
export const HAPPYWAN_EXAMPLE_IMPORT_SCHEMA = 'maxvideoai-happywan-example/v1';
export const HAPPYWAN_REVIEWED_EXAMPLE_EVIDENCE_SHA256 = '044c909faf6b0cecf6c1e876c53aa894fde678933c6a50ab106c588c1440d249';
export type MarketingSource = {
  job: RecordValue; output?: RecordValue | null; poster_url?: string | null; referenceAssets?: ReferenceAsset[];
  verifiedSeedanceDraftId?: string;
};
export type MarketingCopyPlan = {
  videoId: string;
  ownerId: string | null;
  fingerprint: string;
  publication: RecordValue;
  recreationSnapshot: RecordValue;
  sourceSnapshot: RecordValue;
  media: { sourceUrl: string; kind: 'image' | 'video' | 'audio'; role: string }[];
};
export class MarketingMediaError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
    this.name = 'MarketingMediaError';
  }
}
export const record = (value: unknown): RecordValue =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as RecordValue) : {};
const text = (value: unknown) => (typeof value === 'string' ? value : '');
const literalKeys = new Set(['prompt', 'negativePrompt', 'negative_prompt', 'name', 'label', 'description']);
function canonical(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonical);
  if (value && typeof value === 'object')
    return Object.fromEntries(
      Object.entries(value)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([key, item]) => [key, canonical(item)]),
    );
  return value;
}
export const marketingSourceFingerprint = (source: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(canonical(source)))
    .digest('hex');

/** Capture generation inputs, not billing/provider execution records. No defaults are invented. */
export function prepareMarketingSnapshot(
  source: MarketingSource,
  options?: { requireConsistentMediaKinds: boolean },
): MarketingCopyPlan {
  const job = source.job;
  const originalUrl = normalizeMediaUrl(text(job.video_url));
  if (originalUrl && authoredSources.sources.some((source) => normalizeMediaUrl(source.url) === originalUrl))
    throw new MarketingMediaError(
      'This authored demo needs an explicit migration that preserves its prepared playback renditions.',
      409,
    );
  if (job.status !== 'completed' || (job.surface && job.surface !== 'video'))
    throw new MarketingMediaError('Only completed videos can be copied.');
  const original = record(job.settings_snapshot);
  const canonical = ('mode' in original && 'settings' in original && 'references' in original) ||
    (job.engine_id === 'seedance-2-5' && 'seedanceWorkflow' in original &&
      ('mode' in original || 'settings' in original || 'references' in original));
  if (canonical && Array.isArray(original.references) && original.references.some(ref => record(ref).kind === 'https'))
    throw new MarketingMediaError('Direct reference URLs cannot establish ownership. This copy requires verified library inputs.');
  const saved = canonical ? canonicalRecipe(job, original, source.referenceAssets ?? [], source.verifiedSeedanceDraftId) : original;
  if (!saved) throw new MarketingMediaError(
    'The recorded settings or references cannot be copied completely. Check the original inputs and their availability.',
  );
  if (
    saved.schemaVersion !== 1 ||
    saved.surface !== 'video' ||
    saved.engineId !== job.engine_id ||
    typeof saved.prompt !== 'string' ||
    !saved.core ||
    !saved.refs ||
    !saved.inputMode
  )
    throw new MarketingMediaError(
      'Complete generation settings are missing. Restore the source settings before copying.',
    );
  const extra = record(record(saved.advanced).extraInputValues);
  if (extra.previous_interaction_id)
    throw new MarketingMediaError(
      'This video depends on a provider interaction. Its complete inputs must be restored before copying.',
    );
  const routed = typeof job.engine_id === 'string' && isPurchaseRoutingEngine(job.engine_id);
  const portableSettings = sanitizePublicRecreationSnapshot(Object.fromEntries(
    [
      'schemaVersion',
      'surface',
      'engineId',
      'engineLabel',
      'inputMode',
      'operation',
      'prompt',
      'negativePrompt',
      'core',
      'advanced',
      'refs',
    ]
      .filter((key) => key in saved)
      .map((key) => [key, structuredClone(saved[key])]),
  )) as RecordValue;
  function rejectCredentials(value: unknown): void {
    if (Array.isArray(value)) {
      value.forEach(rejectCredentials);
      return;
    }
    if (!value || typeof value !== 'object') return;
    for (const [key, item] of Object.entries(value)) {
      if (/secret|password|credential|authorization|api.?key|access.?token|refresh.?token/i.test(key))
        throw new MarketingMediaError('Generation settings contain private credentials and cannot be published.');
      rejectCredentials(item);
    }
  }
  rejectCredentials(portableSettings);
  const recreationSnapshot = routed ? projectRoutedVideoSettings(String(job.engine_id), portableSettings) : portableSettings;
  if (!recreationSnapshot) throw new MarketingMediaError('Generation settings unavailable for publication.');
  if (canonical && !isDeepStrictEqual(recreationSnapshot, saved))
    throw new MarketingMediaError('The complete recorded settings cannot be restored for this model.');
  const publication: RecordValue = Object.fromEntries(
    [
      'job_id',
      'engine_id',
      'engine_label',
      'duration_sec',
      'prompt',
      'thumb_url',
      'video_url',
      'preview_video_url',
      'keyframe_urls',
      'aspect_ratio',
      'has_audio',
      'can_upscale',
      'created_at',
      'visibility',
      'indexable',
      'featured',
      'featured_order',
      'final_price_cents',
      'currency',
      'pricing_snapshot',
    ]
      .filter((key) => key in job)
      .map((key) => [key, structuredClone(job[key])]),
  );
  if (Object.hasOwn(publication, 'pricing_snapshot')) {
    publication.pricing_snapshot = routed ? customerPricingSnapshot(publication.pricing_snapshot)
      : sanitizePublicVideoPricingSnapshot(publication.pricing_snapshot);
  }
  publication.prompt = typeof job.prompt === 'string' ? job.prompt : saved.prompt;
  publication.thumb_url = text(job.thumb_url) || source.poster_url || null;
  publication.user_id = null;
  publication.status = 'completed';
  publication.surface = 'video';
  const media = new Map<string, MarketingCopyPlan['media'][number]>();
  function add(value: unknown, role: string, kind: 'image' | 'video' | 'audio') {
    if (value == null || value === '') return;
    if (typeof value !== 'string') throw new MarketingMediaError('Invalid media reference.');
    let parsed: URL;
    try {
      parsed = new URL(value);
    } catch {
      throw new MarketingMediaError('A media reference is unavailable.');
    }
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password || parsed.hash)
      throw new MarketingMediaError('A media reference is not a portable HTTPS source.');
    const existing = media.get(value);
    if ((canonical || options?.requireConsistentMediaKinds) && existing && existing.kind !== kind)
      throw new MarketingMediaError('A source file has conflicting media roles.');
    if (!existing) media.set(value, { sourceUrl: value, role, kind });
    if (media.size > 64) throw new MarketingMediaError('This video has too many media references to copy together.');
  }
  function visit(value: unknown, path: string, kind: 'image' | 'video' | 'audio' = 'image') {
    if (Array.isArray(value)) {
      value.forEach((item) => visit(item, path, kind));
      return;
    }
    if (value && typeof value === 'object') {
      const ownKind = record(value).kind;
      const hint = ownKind === 'video' || ownKind === 'audio' ? ownKind : kind;
      for (const [key, item] of Object.entries(value))
        if (!literalKeys.has(key))
          visit(item, `${path}.${key}`, /video/i.test(key) ? 'video' : /audio/i.test(key) ? 'audio' : hint);
      return;
    }
    if (typeof value === 'string' && (/^(https?:|blob:|data:|file:)/i.test(value) || /url(s)?$/i.test(path)))
      add(value, path, kind);
  }
  if (!text(job.video_url) || !text(job.job_id)) throw new MarketingMediaError('The original video is missing.');
  add(job.video_url, 'original', 'video');
  add(publication.thumb_url, 'poster', 'image');
  add(job.preview_video_url, 'preview', 'video');
  add(source.output?.playback_video_url ?? job.playback_video_url, 'playback', 'video');
  visit(job.keyframe_urls, 'keyframes');
  visit(recreationSnapshot.refs, 'refs');
  visit(record(recreationSnapshot.advanced).extraInputValues, 'advanced.extraInputValues');
  const runtime = measuredEditRuntime(source);
  if (runtime !== undefined) publication.duration_sec = runtime;
  publication.settings_snapshot = recreationSnapshot;
  publication.marketing_output_width = source.output?.width ?? null;
  publication.marketing_output_height = source.output?.height ?? null;
  return {
    videoId: text(job.job_id),
    ownerId: text(job.user_id) || null,
    fingerprint: marketingSourceFingerprint(source),
    publication,
    recreationSnapshot,
    sourceSnapshot: structuredClone(original),
    media: [...media.values()],
  };
}

export type CopiedMarketingMediaFile = MarketingMediaFile & { hoverPreview?: MarketingMediaFile };

export function storedMarketingFiles(copies: CopiedMarketingMediaFile[]): MarketingMediaFile[] {
  return copies.flatMap(({ hoverPreview, ...copy }) => hoverPreview ? [copy, hoverPreview] : [copy]);
}

export function completeMarketingSnapshot(plan: MarketingCopyPlan, copies: CopiedMarketingMediaFile[]) {
  const map = new Map(copies.map((copy) => [copy.sourceUrl, copy]));
  if (
    plan.media.some(
      (item) =>
        !map.get(item.sourceUrl)?.key.startsWith('marketing-media/') ||
        !map.get(item.sourceUrl)?.url.startsWith('https://') ||
        !(map.get(item.sourceUrl)!.sizeBytes > 0) ||
        !/^[a-f0-9]{64}$/.test(map.get(item.sourceUrl)!.sha256),
    )
  )
    throw new MarketingMediaError('The marketing copy is incomplete.', 409);
  function rewrite(value: unknown, key = ''): unknown {
    if (typeof value === 'string') return literalKeys.has(key) ? value : (map.get(value)?.url ?? value);
    if (Array.isArray(value)) return value.map((item) => rewrite(item, key));
    if (value && typeof value === 'object')
      return Object.fromEntries(Object.entries(value).map(([name, item]) => [name, rewrite(item, name)]));
    return value;
  }
  const publication = rewrite(plan.publication) as RecordValue;
  const original = map.get(text(plan.publication.video_url));
  const hover = original?.hoverPreview;
  if (hover && hover.sourceUrl === publication.video_url) {
    publication.hover_preview = { sourceUrl: hover.sourceUrl, url: hover.url };
  }
  const files = storedMarketingFiles(plan.media.map((item) => map.get(item.sourceUrl)!));
  return {
    publication,
    recreationSnapshot: rewrite(plan.recreationSnapshot) as RecordValue,
    files,
    sizeBytes: files.reduce((sum, item) => sum + item.sizeBytes, 0),
  };
}
