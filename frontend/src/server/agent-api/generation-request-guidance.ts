import { AgentApiError } from './errors';
import { GenerationNormalizationError } from './generation-normalization';

export const SOURCE_FRAMING_GUIDANCE = 'This edit inherits the framing of the source video. To preserve it, omit settings.aspectRatio. If the aspect ratio must change, keep the requested target and discuss reframing before proceeding.';

export const SOURCE_TIMING_GUIDANCE = 'This edit takes its timing from the source video. To preserve its length, omit settings.durationSec. If a different length is required, keep that constraint and discuss a cut or another compatible mode first.';

// Validation messages may contain arbitrary user fields. Only fixed public
// corrections belong in tool results. Never echo the original value or index.
export function generationInputCorrection(error: unknown): AgentApiError | null {
  if (!(error instanceof GenerationNormalizationError)) return null;
  if (error.field === 'references.source.slot') {
    return new AgentApiError('PARAMETER_INVALID',
      'Omit slot on the source video in v2v. Keep guides in their original order and number only the guides from zero if needed.',
      false, { type: 'revise_request', field: 'references.slot' });
  }
  if (/^references\[\d+\]\.slot$/u.test(error.field)) {
    return new AgentApiError('PARAMETER_INVALID',
      'For ordered guides, let the tool assign slots or number guides from zero in their original order. In a source edit, the source video is separate from the guides.',
      false, { type: 'revise_request', field: 'references.slot' });
  }
  if (/^references(?:\[\d+\](?:\.(?:assetId|kind|role|mediaKind|url))?)?$/u.test(error.field)) {
    return new AgentApiError('PARAMETER_INVALID',
      'Check the selected mode’s reference roles in get_model_details. Keep the original media order, omit slots on fixed frames and avoid duplicate entries. Use only actual imported asset IDs.',
      false, { type: 'revise_request', field: 'references' });
  }
  return null;
}
