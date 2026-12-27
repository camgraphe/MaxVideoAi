/** Only fixed categories may reach persistent storage. Never store request or response values. */
export const MCP_DIAGNOSTIC_CODES = [
  'input_shape', 'reference_type', 'reference_timing', 'reference_frame_rate', 'reference_size',
  'duration', 'resolution', 'framing', 'audio_toggle', 'audio_mood', 'audio_variant',
  'audio_voice', 'audio_text', 'price_lookup', 'model_constraints', 'model_selection',
] as const;
export type McpDiagnosticCode = typeof MCP_DIAGNOSTIC_CODES[number];
export function isMcpDiagnosticCode(value: unknown): value is McpDiagnosticCode {
  return typeof value === 'string' && (MCP_DIAGNOSTIC_CODES as readonly string[]).includes(value);
}

type Trace = {
  reason?: string;
  schemaFields: string[];
  field: string | null;
  candidateFailures?: { field: string | null; reason: string | null }[];
};

export function diagnosticCodeFor(trace: Trace): McpDiagnosticCode | undefined {
  const failures = trace.candidateFailures ?? [];
  const first = failures[0];
  if (first && failures.some(row => row.field !== first.field || row.reason !== first.reason)) return 'model_constraints';
  switch (first?.reason) {
    case 'video_frame_rate_unsupported': return 'reference_frame_rate';
    case 'duration_unverified': case 'duration_unsupported': case 'combined_duration_exceeded': return 'reference_timing';
    case 'size_exceeded': case 'video_dimensions_too_small': case 'image_dimensions_too_small': return 'reference_size';
  }
  const field = trace.field ?? first?.field ?? trace.schemaFields[0];
  switch (field?.replace(/^settings\./, '')) {
    case 'references': case 'referenceRoles': case 'references.slot': case 'files': return 'reference_type';
    case 'durationSec': return 'duration';
    case 'resolution': return 'resolution';
    case 'aspectRatio': return 'framing';
    case 'audio': case 'musicEnabled': return 'audio_toggle';
    case 'mood': case 'intensity': return 'audio_mood';
    case 'musicModel': case 'musicBpm': case 'soundModel': return 'audio_variant';
    case 'voiceModel': case 'voiceGender': case 'elevenVoiceId': case 'voiceBitrateKbps': return 'audio_voice';
    case 'script': case 'lyrics': return 'audio_text';
    case 'engineId': case 'mode': case 'baselineModelId': return 'model_selection';
  }
  if (trace.schemaFields.length) return 'input_shape';
  switch (trace.reason) {
    case 'baseline_model_required': return 'model_selection';
    case 'price_lookup': case 'no_verified_price': return 'price_lookup';
    case 'single_clip_duration': return 'duration';
    case 'candidate_constraints': return 'model_constraints';
    default: return undefined;
  }
}
