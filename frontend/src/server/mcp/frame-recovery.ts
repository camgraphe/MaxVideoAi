import type { AgentApiFailure } from '@/server/agent-api/errors';
import type { McpRuntimeCapabilities } from './operational-access';
import { recognizedComparisonSettings } from './comparison-settings';
import { omitNullishToolInput } from './optional-tool-input';

export type FrameCapabilities = Pick<McpRuntimeCapabilities, 'paidGeneration' | 'referenceUploads'>;

export type FrameRecovery = FrameCapabilities & {
  settings: Record<string, unknown> | null;
};

export function guideMissingFrame(
  error: AgentApiFailure['error'],
  tool: 'compare_generation_prices' | 'prepare_generation',
  context: FrameRecovery,
): AgentApiFailure['error'] {
  const next = error.nextAction;
  if (error.code !== 'REFERENCE_REQUIRED' || !next) return error;
  const missingFrame = tool === 'compare_generation_prices'
    ? next.type === 'generation_comparison' && next.frameImageRequired === true
    : next.type === 'add_frame_image';
  if (!missingFrame) return error;

  const steps = [
    'This image-to-video setup needs a frame image.',
    'For planning before upload, use calculate_project_budget with supported referenceRoles where pricing allows. Use first_frame for a supported starting image. No quote was created.',
    'For a comparison or quote, reuse an image already imported for this request in the intended supported frame role.',
  ];
  if (context.referenceUploads) {
    if (context.paidGeneration) {
      steps.push('Before collecting a file solely for a paid render, check get_account_status. At zero credits, pause and keep planning.');
    }
    steps.push('If a new import is needed, check review_reference_rights before transfer unless already accepted. Wait for user consent.');
  }
  steps.push('Keep the original model and all requested settings, including framing and sound. Revalidate with the image. Ask before changing any incompatible constraint.');
  // A reminder for the next turn, never a validated preset or an executable retry.
  const settings = omitNullishToolInput(recognizedComparisonSettings(context.settings ?? {}));
  return {
    ...error,
    message: steps.join(' '),
    nextAction: { ...next, ...(Object.keys(settings).length ? { requestedSettings: settings } : {}) },
  };
}
