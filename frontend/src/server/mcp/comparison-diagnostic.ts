import { getFalEngineById } from '@/config/falEngines';
import { CANONICAL_GENERATION_MODES } from '@/server/agent-api/generation-types';
import { compareGenerationPricesInputSchema } from './tools/compare-generation-prices';
import { canonicalSettingsSchema, prepareGenerationInputSchema } from './tools/prepare-generation';

const ROLES = ['source', 'first_frame', 'middle_frame', 'last_frame', 'reference', 'mask'];
const SETTING_KEYS = Object.keys(canonicalSettingsSchema.shape);
const FIELDS = [
  ...SETTING_KEYS, ...Object.keys(compareGenerationPricesInputSchema.shape), 'assets', 'assetId',
  'engineId', 'outputCount', 'role', 'slot', 'kind',
];
const REASONS = [
  'parameter_invalid', 'reference_invalid', 'reference_required', 'metadata_unverified',
  'dimensions_unverified', 'duration_unverified', 'duration_unsupported', 'combined_duration_exceeded',
  'size_exceeded', 'format_unsupported', 'image_aspect_ratio_unsupported', 'image_dimensions_too_small',
  'video_dimensions_too_small',
];

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function known(value: unknown, values: readonly string[]): string | null {
  return typeof value === 'string' && values.includes(value) ? value : null;
}

function model(value: unknown): string | null {
  return typeof value === 'string' ? getFalEngineById(value)?.id ?? null : null;
}

// A pattern helps distinguish clients numbering fixed endpoints from bad guide
// order. Never log asset IDs, source URLs, individual indices or media content.
function fixedFrameSlotPattern(references: readonly unknown[]): string {
  const frames = references.map(record).filter(ref => ['first_frame', 'middle_frame', 'last_frame'].includes(typeof ref.role === 'string' ? ref.role : ''));
  if (!frames.length) return 'none';
  if (frames.every(ref => ref.slot == null)) return 'omitted';
  if (frames.every(ref => ref.slot == null || ref.slot === 0)) return 'zero';
  if (references.length === 2 && frames.length === 2 && frames[0].role === 'first_frame' && frames[0].slot === 0
    && frames[1].role === 'last_frame' && frames[1].slot === 1) return 'numbered_pair';
  return 'other';
}

// Only reviewed categories, counts and catalog IDs may leave the tool boundary.
// Never serialize an argument, a result, a schema issue, or an exception verbatim.
export function buildComparisonDiagnostic(tool: 'compare_generation_prices' | 'prepare_generation', body: unknown, payload: Record<string, unknown>, errorCode: string | null) {
  const args = record(record(record(body).params).arguments);
  const comparison = tool === 'compare_generation_prices';

  const result = record(record(payload.result).structuredContent);
  const error = record(result.error);
  const next = record(error.nextAction);
  const settings = record(args.settings);
  const baselineSettings = record(args.baselineSettings);
  const baselineFields = SETTING_KEYS.filter(key => baselineSettings[key] != null);
  const candidates = Array.isArray(args.candidateModelIds) ? args.candidateModelIds : [];
  const references = Array.isArray(args.references) ? args.references : [];
  const schema = comparison ? compareGenerationPricesInputSchema : prepareGenerationInputSchema;
  const validation = errorCode && !error.code ? schema.safeParse(args) : null;
  const schemaFields = validation && !validation.success
    ? [...new Set(validation.error.issues.map(issue => issue.path.filter(part => typeof part === 'string')
      .map(part => known(part, FIELDS) ?? 'other').slice(0, 2).join('.') || 'arguments'))].slice(0, 6)
    : [];
  const failures = Array.isArray(next.validationFailures) ? next.validationFailures : [];
  const options = Array.isArray(result.options) ? result.options : [];
  const fieldMessage = typeof error.message === 'string'
    ? /^The generation field "([a-zA-Z]+)" is invalid or missing for the selected model\.$/u.exec(error.message) : null;

  let reason = errorCode ? 'tool_error' : 'compared';
  if (schemaFields.length) reason = 'input_schema';
  else if (payload.error) reason = 'protocol';
  else if (next.type === 'generation_comparison') {
    if (next.durationMismatch === true) reason = 'single_clip_duration';
    else if (next.priceLookupRejected === true) reason = 'price_lookup';
    else if (next.constraintMismatch === true) reason = 'candidate_constraints';
    else if (Array.isArray(next.models) && !next.models.length) reason = 'no_mode_facts';
    else reason = 'no_verified_price';
  } else if (fieldMessage) reason = 'generation_field';
  else if (comparison && error.message === 'Original settings require a baselineModelId for comparison.') {
    reason = 'baseline_model_required';
  }

  return {
    tool, reason, errorCode,
    mode: known(args.mode, CANONICAL_GENERATION_MODES), surface: known(args.surface, ['image', 'video']),
    model: model(args.engineId), baseline: model(args.baselineModelId),
    baselineFields, requestedCount: candidates.length, requestedModels: candidates.slice(0, 8).map(model),
    referenceCount: references.length, fixedFrameSlots: fixedFrameSlotPattern(references),
    roles: Object.fromEntries(ROLES.map(role => [role, references.filter(ref => record(ref).role === role).length])
      .filter(([, count]) => count !== 0)),
    settings: SETTING_KEYS.filter(key => settings[key] != null),
    durationSec: typeof settings.durationSec === 'number' && Number.isInteger(settings.durationSec)
      && settings.durationSec >= 1 && settings.durationSec <= 86400 ? settings.durationSec : null,
    resolution: known(settings.resolution, ['480p', '540p', '720p', '1080p', '1440p', '2160p', '4k', '4K', 'auto']),
    aspectRatio: known(settings.aspectRatio, ['1:1', '16:9', '9:16', '21:9', '9:21', '3:2', '2:3', '4:3', '3:4', '4:5', '5:4']),
    audio: typeof settings.audio === 'boolean' ? settings.audio : null,
    schemaFields, field: known(fieldMessage?.[1], FIELDS)
      ?? known(next.field, ['references.slot', 'references', 'settings.durationSec']),
    candidateFailures: failures.slice(0, 8).map(value => {
      const failure = record(value);
      return { model: model(failure.modelId), field: known(failure.field, FIELDS), reason: known(failure.reason, REASONS) };
    }),
    returnedModels: options.slice(0, 3).map(value => model(record(value).modelId)),
  };
}
