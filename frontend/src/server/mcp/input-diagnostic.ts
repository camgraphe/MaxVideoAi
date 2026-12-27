import { AUDIO_PACK_VALUES } from '@/lib/audio-generation';
import { CANONICAL_VIDEO_GENERATION_MODES } from '@/server/agent-api/generation-types';
import { calculateProjectBudgetInputSchema } from './tools/calculate-project-budget';
import { importReferenceFilesInputSchema } from './tools/import-reference-files';
import { prepareAudioGenerationInputSchema } from './tools/prepare-audio-generation';

const fields = new Set([
  ...Object.keys(prepareAudioGenerationInputSchema.shape),
  ...Object.keys(prepareAudioGenerationInputSchema.shape.settings.unwrap().shape),
  'files', 'file_id', 'download_url', 'mime_type', 'file_name', 'asset', 'role', 'kind', 'type',
  'proposals', 'lines', 'purpose', 'name', 'referenceRoles', 'resolution', 'aspectRatio',
  'clipCount', 'attemptsPerClip', 'fps', 'audio', 'loop', 'keyframeIndexes',
]);

function record(value: unknown): Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

function item(list: unknown, index: unknown): unknown {
  return Array.isArray(list) && typeof index === 'number' && Number.isInteger(index) && index >= 0
    ? list[index] : undefined;
}

function safeField(path: readonly PropertyKey[]): string {
  return path.filter((part): part is string => typeof part === 'string')
    .map(key => fields.has(key) ? key : 'other').slice(0, 4).join('.') || 'arguments';
}

export function traceInputFor(tool: string, errorCode: string | null): boolean {
  return tool === 'import_reference_files' ||
    ((tool === 'prepare_audio_generation' || tool === 'calculate_project_budget') &&
      (errorCode === 'PARAMETER_INVALID' || errorCode === 'REFERENCE_REQUIRED' || errorCode === 'REFERENCE_INVALID'));
}

// Only counts, public modes and fixed schema names. Never print an argument,
// response, validation issue, media identifier, script, filename or URL.
export function buildInputDiagnostic(
  tool: string, body: unknown, payload: Record<string, unknown>, errorCode: string | null, durationMs: number,
) {
  const transfer = tool === 'import_reference_files';
  const audio = tool === 'prepare_audio_generation';
  if (!traceInputFor(tool, errorCode)) return null;
  const args = record(record(record(body).params).arguments);
  const result = record(record(payload.result).structuredContent);
  const next = record(record(result.error).nextAction);
  const schema = transfer ? importReferenceFilesInputSchema
    : audio ? prepareAudioGenerationInputSchema : calculateProjectBudgetInputSchema;
  const validation = errorCode === 'PARAMETER_INVALID' ? schema.safeParse(args) : null;
  const schemaFields = validation && !validation.success
    ? [...new Set(validation.error.issues.map(issue => safeField(issue.path)))].slice(0, 6) : [];
  const line = next.type === 'edit_project_line'
    ? record(item(record(item(args.proposals, next.proposalIndex)).lines, next.lineIndex)) : {};
  const rawMode = audio ? args.mode : line.mode;
  const modes: readonly string[] = audio ? AUDIO_PACK_VALUES : CANONICAL_VIDEO_GENERATION_MODES;
  return {
    tool,
    schemaFields,
    mode: typeof rawMode === 'string' && modes.includes(rawMode) ? rawMode : null,
    field: typeof next.field === 'string' ? safeField(next.field.split('.')) : null,
    ...(transfer ? {
      requested: Array.isArray(args.files) ? args.files.length : null,
      imported: Array.isArray(result.assets) ? result.assets.length : null,
      failed: Array.isArray(result.failures) ? result.failures.length : null,
      durationMs: Math.max(0, Math.round(durationMs)),
    } : {}),
  };
}
