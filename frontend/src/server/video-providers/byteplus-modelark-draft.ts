import {
  BYTEPLUS_SEEDANCE_2_5_DURATION_OPTIONS,
  BYTEPLUS_SEEDANCE_2_5_MODES,
} from './byteplus-modelark-constants';
import { BytePlusModelArkError } from './byteplus-modelark-error';
import { getSeedance26ProfileForModel } from './byteplus-modelark-profiles';
import {
  buildBytePlusSeedancePayload,
  type BytePlusSeedancePayload,
} from './byteplus-modelark-payload';

import { isSeedanceFinalResolution, type SeedanceFinalResolution } from '@/lib/seedance-workflow-contract';

type DraftInput = Parameters<typeof buildBytePlusSeedancePayload>[0];

export type Seedance25DraftRequest = BytePlusSeedancePayload & { draft: true };

export type Seedance25FinalRequest = {
  model: string;
  content: [{ type: 'draft_task'; draft_task: { id: string } }];
  resolution: SeedanceFinalResolution;
  watermark: false;
  output_format?: 'mp4' | 'mov';
};

export function buildSeedance25DraftRequest(input: DraftInput): Seedance25DraftRequest {
  if (input.resolution && input.resolution !== '480p') {
    throw new BytePlusModelArkError('Seedance 2.5 Draft requires 480p.', {
      code: 'BYTEPLUS_DRAFT_RESOLUTION_UNSUPPORTED',
    });
  }
  return {
    ...buildBytePlusSeedancePayload({
      ...input,
      resolution: '480p',
      allowedResolutions: ['480p'],
      allowedDurationOptions: BYTEPLUS_SEEDANCE_2_5_DURATION_OPTIONS,
      allowedModes: BYTEPLUS_SEEDANCE_2_5_MODES,
      inheritSourceAspectRatio: true,
    }),
    draft: true,
  };
}

export function buildSeedance25FinalRequest(input: {
  modelId: string;
  draftProviderTaskId: string;
  resolution?: SeedanceFinalResolution;
  outputFormat?: 'mp4' | 'mov';
  // Legacy inputs remain readable; neither option can be enabled on new tasks.
  returnLastFrame?: boolean;
  watermark?: boolean;
}): Seedance25FinalRequest {
  const resolution = input.resolution === undefined ? '1080p' : input.resolution;
  if (!isSeedanceFinalResolution(resolution)) {
    throw new BytePlusModelArkError('Unsupported final resolution.', { code: 'BYTEPLUS_FINAL_RESOLUTION_UNSUPPORTED' });
  }
  const model = input.modelId.trim();
  const draftProviderTaskId = input.draftProviderTaskId.trim();
  if (!model || getSeedance26ProfileForModel(model) || !draftProviderTaskId || draftProviderTaskId.length > 255 || /\s/u.test(draftProviderTaskId)
    || (input.outputFormat !== undefined && !['mp4', 'mov'].includes(input.outputFormat))
    || (input.returnLastFrame !== undefined && typeof input.returnLastFrame !== 'boolean')
    || (input.watermark !== undefined && typeof input.watermark !== 'boolean')) {
    throw new BytePlusModelArkError('Seedance 2.5 Draft reference is invalid.', {
      code: 'BYTEPLUS_DRAFT_REFERENCE_INVALID',
    });
  }
  return {
    model,
    content: [{ type: 'draft_task', draft_task: { id: draftProviderTaskId } }],
    resolution,
    watermark: false,
    ...(input.outputFormat !== undefined ? { output_format: input.outputFormat } : {}),
  };
}
