import { seedanceModelArkReferenceLimits } from '@/lib/seedance-model-variants';
import type { AspectRatio, Mode, Resolution } from '@/types/engines';
import {
  evaluateReferenceBudget,
  type ReferenceBudgetMediaItem,
  type ResolvedEngineReferenceBudget,
} from '@/lib/reference-budget';
import {
  BYTEPLUS_SEEDANCE_ASPECT_RATIOS,
  BYTEPLUS_SEEDANCE_DURATION_OPTIONS,
  BYTEPLUS_SEEDANCE_FAST_RESOLUTIONS,
  BYTEPLUS_SEEDANCE_MINI_DEFAULT_MODEL_ID,
  BYTEPLUS_SEEDANCE_MINI_DURATION_OPTIONS,
  BYTEPLUS_SEEDANCE_MODES,
} from './byteplus-modelark-constants';
import { BytePlusModelArkError } from './byteplus-modelark-error';
import { getSeedance26ProfileForModel } from './byteplus-modelark-profiles';

type BytePlusContentItem =
  | { type: 'text'; text: string }
  | {
      type: 'image_url';
      image_url: { url: string };
      role: 'first_frame' | 'last_frame' | 'reference_image';
    }
  | {
      type: 'video_url';
      video_url: { url: string };
      role: 'reference_video';
    }
  | {
      type: 'audio_url';
      audio_url: { url: string };
      role: 'reference_audio';
    };

export type BytePlusSeedanceFastPayload = {
  model: string;
  content: BytePlusContentItem[];
  resolution: '480p' | '720p' | '1080p' | '4k';
  ratio?: 'adaptive' | '21:9' | '16:9' | '4:3' | '1:1' | '3:4' | '9:16';
  omni_reference_task_type?: 'reference' | 'edit' | 'extend';
  duration: number;
  generate_audio: boolean;
  camera_fixed?: boolean;
  seed?: number;
  watermark: false;
  output_format?: 'mp4' | 'mov';
};

export type BytePlusSeedancePayload = BytePlusSeedanceFastPayload;

const BYTEPLUS_PRIMARY_IMAGE_FIELD_IDS = [
  'image_url',
  'input_image',
  'image',
] as const;

function nonEmptyUrls(values: Array<string | null | undefined> | undefined): string[] {
  return (values ?? [])
    .map((value) => (typeof value === 'string' ? value.trim() : ''))
    .filter(Boolean);
}

function uniqueNonEmptyUrls(values: Array<string | null | undefined> | undefined): string[] {
  return Array.from(new Set(nonEmptyUrls(values)));
}

const BYTEPLUS_EXPLICIT_VIDEO_ONE_PATTERN = /(?:<\s*)?video[\s_-]*1(?:\s*>)?/iu;

function makeBytePlusTaskIntentExplicit(
  prompt: string,
  mode: Extract<Mode, 't2v' | 'i2v' | 'ref2v' | 'v2v' | 'extend'>
): string {
  if (BYTEPLUS_EXPLICIT_VIDEO_ONE_PATTERN.test(prompt)) return prompt;
  if (mode === 'v2v') {
    return `Edit Video 1 according to this instruction: ${prompt}`;
  }
  if (mode === 'extend') {
    return `Extend or continue Video 1 according to this instruction: ${prompt}`;
  }
  return prompt;
}

export function buildBytePlusSeedancePayload(params: {
  modelId: string;
  prompt: string;
  durationSec: number;
  durationOption?: number | string | null;
  mode?: Extract<Mode, 't2v' | 'i2v' | 'ref2v' | 'v2v' | 'extend'>;
  transport?: 'modelark' | 'las';
  imageUrl?: string | null;
  endImageUrl?: string | null;
  referenceImageUrls?: string[];
  referenceVideoUrls?: string[];
  referenceAudioUrls?: string[];
  resolution?: string | null;
  ratio?: string | null;
  inheritSourceAspectRatio?: boolean;
  generateAudio?: boolean;
  cameraFixed?: boolean;
  seed?: number;
  outputFormat?: 'mp4' | 'mov';
  // Legacy inputs remain readable; neither option can be enabled on new tasks.
  returnLastFrame?: boolean;
  watermark?: boolean;
  allowedModes?: readonly Mode[];
  allowedAspectRatios?: readonly AspectRatio[];
  allowedResolutions?: Resolution[];
  allowedDurationOptions?: readonly number[];
  referenceBudget?: ResolvedEngineReferenceBudget;
  referenceMediaItems?: ReferenceBudgetMediaItem[];
}): BytePlusSeedancePayload {
  const prompt = params.prompt.trim();
  const duration = Math.trunc(params.durationSec);
  const mode = params.mode ?? 't2v';
  const isSeedance25Flash = params.modelId.trim().toLowerCase().includes('seedance-2-5-flash');
  const isSeedance25 = params.modelId.trim().toLowerCase().includes('seedance-2-5');
  const seedance26 = getSeedance26ProfileForModel(params.modelId);
  if ((params.outputFormat !== undefined && !['mp4', 'mov'].includes(params.outputFormat))
    || (params.returnLastFrame !== undefined && typeof params.returnLastFrame !== 'boolean')
    || (params.watermark !== undefined && typeof params.watermark !== 'boolean')) {
    throw new BytePlusModelArkError('Invalid video output options.', { code: 'BYTEPLUS_OUTPUT_OPTIONS_INVALID' });
  }
  if (params.outputFormat === 'mov' && (!isSeedance25 || params.transport === 'las')) {
    throw new BytePlusModelArkError('MOV output requires a Seedance 2.5 series ModelArk model.', { code: 'BYTEPLUS_OUTPUT_FORMAT_UNSUPPORTED' });
  }
  const imageUrl = typeof params.imageUrl === 'string' ? params.imageUrl.trim() : '';
  const endImageUrl = typeof params.endImageUrl === 'string' ? params.endImageUrl.trim() : '';
  const referenceMediaItems = params.referenceBudget
    ? params.referenceMediaItems ?? []
    : null;
  const budgetFieldIds = params.referenceBudget
    ? new Set(params.referenceBudget.fieldIds)
    : null;
  if (params.referenceBudget) {
    const valuesByField = referenceMediaItems!
      .filter((item) => budgetFieldIds!.has(item.fieldId))
      .reduce<Record<string, string[]>>((acc, item) => {
        (acc[item.fieldId] ??= []).push(item.url);
        return acc;
      }, {});
    const evaluation = evaluateReferenceBudget({
      budget: params.referenceBudget,
      valuesByField,
      getIdentity: (value) => value,
    });
    if (!evaluation.ok) {
      throw new BytePlusModelArkError(
        `BytePlus Seedance supports up to ${evaluation.maxTotal} total references for this mode.`,
        { code: 'BYTEPLUS_REFERENCE_BUDGET_EXCEEDED' }
      );
    }
  }

  const resolveTypedPayloadUrls = (
    kind: ReferenceBudgetMediaItem['kind'],
    requestedUrls: string[] | undefined
  ) => {
    const requested = mode === 'extend' && kind === 'video'
      ? nonEmptyUrls(requestedUrls)
      : uniqueNonEmptyUrls(requestedUrls);
    if (!referenceMediaItems) return requested;
    const typedByUrl = new Map(
      referenceMediaItems
        .filter((item) => item.kind === kind)
        .map((item) => [item.url.trim(), item] as const)
    );
    return requested.map((url) => {
      const item = typedByUrl.get(url);
      if (!item) {
        throw new BytePlusModelArkError(
          'BytePlus reference payload is missing original field provenance.',
          { code: 'BYTEPLUS_REFERENCE_BUDGET_INPUT_MISMATCH' }
        );
      }
      return item.url.trim();
    });
  };

  const referenceImageUrls = uniqueNonEmptyUrls(
    resolveTypedPayloadUrls('image', params.referenceImageUrls)
  );
  const resolvedReferenceVideoUrls = resolveTypedPayloadUrls('video', params.referenceVideoUrls);
  const referenceVideoUrls = mode === 'extend'
    ? resolvedReferenceVideoUrls
    : uniqueNonEmptyUrls(resolvedReferenceVideoUrls);
  const referenceAudioUrls = uniqueNonEmptyUrls(
    resolveTypedPayloadUrls('audio', params.referenceAudioUrls)
  );
  const launch = seedance26 && seedanceModelArkReferenceLimits(seedance26.engineId);
  const mediaLimits = launch ? [launch.image, launch.video, launch.audio] : isSeedance25Flash ? [10, 5, 5] : isSeedance25 ? [30, 10, 10] : [9, 3, 3];
  for (const [index, urls] of [referenceImageUrls, referenceVideoUrls, referenceAudioUrls].entries()) {
    if (urls.length > mediaLimits[index]) {
      throw new BytePlusModelArkError('The model reference limit for this media type was exceeded.', {
        code: 'BYTEPLUS_REFERENCE_TYPE_BUDGET_EXCEEDED',
      });
    }
  }
  const resolveTypedPayloadScalar = (
    kind: ReferenceBudgetMediaItem['kind'],
    fieldIds: readonly string[],
    requestedUrl: string
  ) => {
    const fallbackFieldId = fieldIds[0] ?? '';
    if (!requestedUrl || !referenceMediaItems) {
      return { fieldId: fallbackFieldId, url: requestedUrl };
    }
    const matches = referenceMediaItems.filter(
      (candidate) =>
        candidate.kind === kind &&
        fieldIds.includes(candidate.fieldId) &&
        candidate.url.trim() === requestedUrl
    );
    if (matches.length !== 1) {
      throw new BytePlusModelArkError(
        'BytePlus reference payload is missing original field provenance.',
        { code: 'BYTEPLUS_REFERENCE_BUDGET_INPUT_MISMATCH' }
      );
    }
    return {
      fieldId: matches[0].fieldId,
      url: matches[0].url.trim(),
    };
  };
  const selectedImage =
    mode === 'i2v'
      ? resolveTypedPayloadScalar(
          'image',
          BYTEPLUS_PRIMARY_IMAGE_FIELD_IDS,
          imageUrl
        )
      : { fieldId: 'image_url', url: '' };
  const selectedEndImage =
    mode === 'i2v'
      ? resolveTypedPayloadScalar('image', ['end_image_url'], endImageUrl)
      : { fieldId: 'end_image_url', url: '' };
  const selectedImageUrl = selectedImage.url;
  const selectedEndImageUrl = selectedEndImage.url;
  if (budgetFieldIds && referenceMediaItems) {
    const selectedScalarImageUrlsByField = new Map<string, string>();
    if (selectedImageUrl) {
      selectedScalarImageUrlsByField.set(
        selectedImage.fieldId,
        selectedImageUrl
      );
    }
    if (selectedEndImageUrl) {
      selectedScalarImageUrlsByField.set(
        selectedEndImage.fieldId,
        selectedEndImageUrl
      );
    }
    const selectedByKind = {
      image: new Set(referenceImageUrls),
      video: new Set(referenceVideoUrls),
      audio: new Set(referenceAudioUrls),
    };
    const omittedBudgetItem = referenceMediaItems.find(
      (item) =>
        budgetFieldIds.has(item.fieldId) &&
        selectedScalarImageUrlsByField.get(item.fieldId) !== item.url.trim() &&
        !selectedByKind[item.kind].has(item.url.trim())
    );
    if (omittedBudgetItem) {
      throw new BytePlusModelArkError(
        'BytePlus budgeted reference is missing from the provider payload.',
        { code: 'BYTEPLUS_REFERENCE_BUDGET_INPUT_MISMATCH' }
      );
    }
  }
  const allowedModes = params.allowedModes ?? seedance26?.supportedModes ?? BYTEPLUS_SEEDANCE_MODES;
  const allowedAspectRatios =
    params.allowedAspectRatios ?? seedance26?.aspectRatios ?? BYTEPLUS_SEEDANCE_ASPECT_RATIOS;
  const allowedResolutions =
    params.allowedResolutions ?? seedance26?.resolutions ?? BYTEPLUS_SEEDANCE_FAST_RESOLUTIONS;
  const allowedDurationOptions =
    params.allowedDurationOptions ?? seedance26?.durationOptions ??
    (params.modelId.trim() === BYTEPLUS_SEEDANCE_MINI_DEFAULT_MODEL_ID
      ? BYTEPLUS_SEEDANCE_MINI_DURATION_OPTIONS
      : BYTEPLUS_SEEDANCE_DURATION_OPTIONS);
  const requestedResolution = (typeof params.resolution === 'string' && params.resolution.trim()
    ? params.resolution.trim()
    : '720p') as Resolution;
  if (isSeedance25Flash && (!['480p', '720p'].includes(requestedResolution) || duration < 4 || duration > 30 || params.transport === 'las')) {
    throw new BytePlusModelArkError('Seedance 2.5 Flash requires ModelArk and 480p or 720p output.', { code: 'BYTEPLUS_FLASH_OPTIONS_UNSUPPORTED' });
  }
  const requestedRatio = (typeof params.ratio === 'string' && params.ratio.trim() ? params.ratio.trim() : '16:9') as AspectRatio;
  // A caller may restrict the launch profile, never expand it with 2.5 defaults.
  if (seedance26 && (
    params.transport === 'las' || !seedance26.supportedModes.includes(mode)
    || !seedance26.resolutions.includes(requestedResolution) || !seedance26.aspectRatios.includes(requestedRatio)
    || !seedance26.durationOptions.includes(params.durationSec) || params.durationOption === 'auto'
    || params.inheritSourceAspectRatio || params.cameraFixed !== undefined || params.seed !== undefined
    || (mode !== 'i2v' && (imageUrl || endImageUrl))
    || ((mode === 't2v' || mode === 'i2v') && (referenceImageUrls.length || referenceVideoUrls.length || referenceAudioUrls.length))
    || ((mode === 'v2v' || mode === 'extend') && nonEmptyUrls(params.referenceVideoUrls).length !== 1)
    || (mode === 'extend' && (referenceImageUrls.length || referenceAudioUrls.length))
    || (mode === 'ref2v' && referenceVideoUrls.length !== nonEmptyUrls(params.referenceVideoUrls).length)
  )) {
    throw new BytePlusModelArkError('Unsupported Seedance 2.6 ModelArk options.', {
      code: 'BYTEPLUS_SEEDANCE_26_OPTIONS_UNSUPPORTED',
    });
  }
  // ModelArk rejects fixed ratios for Seedance 2.5 extensions after task creation.
  const isSeedance25Extension =
    mode === 'extend' && params.modelId.trim().toLowerCase().includes('seedance-2-5');
  const isSeedance25ModelArkEdit = mode === 'v2v' && params.transport === 'modelark'
    && params.modelId.trim().toLowerCase().includes('seedance-2-5');
  // ModelArk documents explicit task validation on standard 2.6. Keep
  // Flash on its own contract until its submission options are confirmed.
  const standard26 = seedance26?.engineId === 'seedance-2-6';
  const taskHint = mode === 'ref2v' ? 'reference' : mode === 'v2v' ? 'edit' : mode === 'extend' ? 'extend' : undefined;
  const sourceEdit = seedance26 && mode === 'v2v';
  const sourceExtension = seedance26 && mode === 'extend';
  const inheritsSourceAspectRatio =
    mode === 'i2v' &&
    (params.inheritSourceAspectRatio === true ||
      params.modelId.trim().toLowerCase().includes('seedance-2-5'));
  if (!prompt) {
    throw new BytePlusModelArkError('Prompt is required for BytePlus Seedance.', { code: 'PROMPT_REQUIRED' });
  }
  if (!allowedModes.includes(mode)) {
    throw new BytePlusModelArkError('BytePlus Seedance supports only configured T2V, I2V, reference, video edit, and extension modes.', {
      code: 'BYTEPLUS_MODE_UNSUPPORTED',
    });
  }
  if (mode === 'i2v' && !selectedImageUrl) {
    throw new BytePlusModelArkError('Image URL is required for BytePlus Seedance image-to-video.', {
      code: 'IMAGE_URL_REQUIRED',
    });
  }
  if (mode === 'ref2v' && referenceImageUrls.length + referenceVideoUrls.length + referenceAudioUrls.length === 0) {
    throw new BytePlusModelArkError('At least one reference image, video, or audio URL is required for BytePlus Seedance reference-to-video.', {
      code: 'REFERENCE_URL_REQUIRED',
    });
  }
  if (mode === 'ref2v' && !isSeedance25 && !seedance26 && referenceImageUrls.length + referenceVideoUrls.length === 0) {
    throw new BytePlusModelArkError('At least one reference image or video URL is required for BytePlus Seedance reference-to-video.', {
      code: 'REFERENCE_MEDIA_REQUIRED',
    });
  }
  if ((mode === 'v2v' || mode === 'extend') && referenceVideoUrls.length === 0) {
    throw new BytePlusModelArkError('At least one source video URL is required for BytePlus Seedance video edit and extension modes.', {
      code: 'VIDEO_URL_REQUIRED',
    });
  }
  if (!Number.isFinite(duration) || !allowedDurationOptions.includes(duration as never)) {
    const minDuration = allowedDurationOptions[0] ?? 5;
    const maxDuration = allowedDurationOptions[allowedDurationOptions.length - 1] ?? 15;
    throw new BytePlusModelArkError(`BytePlus Seedance duration must be between ${minDuration} and ${maxDuration} seconds.`, {
      code: 'BYTEPLUS_DURATION_UNSUPPORTED',
    });
  }
  if (!params.modelId.trim()) {
    throw new BytePlusModelArkError('BytePlus Seedance model id is not configured.', {
      code: 'BYTEPLUS_MODEL_MISSING',
    });
  }
  if (params.seed !== undefined && (!Number.isSafeInteger(params.seed) || params.seed < -1)) {
    throw new BytePlusModelArkError('BytePlus Seedance seed is invalid.', {
      code: 'BYTEPLUS_SEED_INVALID',
    });
  }
  if (!allowedResolutions.includes(requestedResolution)) {
    throw new BytePlusModelArkError('BytePlus Seedance resolution is not supported by this model.', {
      code: 'BYTEPLUS_RESOLUTION_UNSUPPORTED',
    });
  }
  if (!inheritsSourceAspectRatio && !isSeedance25Extension && !isSeedance25ModelArkEdit && requestedRatio !== 'auto' && !allowedAspectRatios.includes(requestedRatio)) {
    throw new BytePlusModelArkError('BytePlus Seedance aspect ratio is not supported.', {
      code: 'BYTEPLUS_RATIO_UNSUPPORTED',
    });
  }

  const content: BytePlusContentItem[] = [
    { type: 'text', text: makeBytePlusTaskIntentExplicit(prompt, mode) },
  ];
  if (mode === 'i2v') {
    content.push({
      type: 'image_url',
      image_url: { url: selectedImageUrl },
      role: 'first_frame',
    });
    if (selectedEndImageUrl) {
      content.push({
        type: 'image_url',
        image_url: { url: selectedEndImageUrl },
        role: 'last_frame',
      });
    }
  }
  if (mode === 'ref2v' || mode === 'v2v' || mode === 'extend') {
    for (const url of referenceImageUrls) {
      content.push({
        type: 'image_url',
        image_url: { url },
        role: 'reference_image',
      });
    }
    for (const url of referenceVideoUrls) {
      content.push({
        type: 'video_url',
        video_url: { url },
        role: 'reference_video',
      });
    }
    for (const url of referenceAudioUrls) {
      content.push({
        type: 'audio_url',
        audio_url: { url },
        role: 'reference_audio',
      });
    }
  }

  return {
    model: params.modelId.trim(),
    content,
    resolution: requestedResolution as BytePlusSeedancePayload['resolution'],
    ...(standard26 && taskHint ? { omni_reference_task_type: taskHint } : {}),
    ...(sourceEdit || sourceExtension || (standard26 && mode === 'i2v')
      ? { ratio: 'adaptive' as const }
      : isSeedance25ModelArkEdit
      ? { ratio: 'adaptive' as const, omni_reference_task_type: 'edit' as const }
      : isSeedance25Extension
      ? { ratio: 'adaptive' as const, omni_reference_task_type: 'extend' as const }
      : inheritsSourceAspectRatio
        ? {}
        : { ratio: requestedRatio === 'auto' ? 'adaptive' : requestedRatio as BytePlusSeedancePayload['ratio'] }),
    duration: sourceEdit || isSeedance25ModelArkEdit || params.durationOption === 'auto' ? -1 : duration,
    generate_audio: params.generateAudio === true,
    ...(typeof params.cameraFixed === 'boolean' ? { camera_fixed: params.cameraFixed } : {}),
    ...(params.seed !== undefined ? { seed: params.seed } : {}),
    watermark: false,
    ...(params.outputFormat !== undefined ? { output_format: params.outputFormat } : {}),
  };
}

export function buildBytePlusSeedanceFastPayload(params: Parameters<typeof buildBytePlusSeedancePayload>[0]): BytePlusSeedanceFastPayload {
  return buildBytePlusSeedancePayload(params);
}
