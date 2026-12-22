import { isSeedance25Or26EngineId } from '@/lib/seedance-model-variants';
import { isKlingV4FalQueueEngineId, isKlingV4SubjectEngineId } from '@/lib/kling-v4-family';
import { workspaceKlingSubjectsActive } from '@/lib/kling-subject-mode';
import { isKlingV45EngineId } from '@/lib/kling-v4-5-preview-controls';
import { klingTakeFrameError, klingTakeInputError, klingTakeCopy } from './workspace-kling-v45';
import { getWorkspaceKlingV4ActiveAssets, getWorkspaceKlingV4MediaError } from './workspace-kling-v4-media';
import { getWorkspaceMultiPromptState } from './workspace-multi-prompt-state';
import type { MultiPromptScene } from '@/components/Composer';
import type { KlingElementAsset, KlingElementState } from '@/components/KlingElementsBuilder';
import type { EngineCaps, Mode, PreflightMediaInput } from '@/types/engines';
import {
  getKlingO3AssetState,
  isKlingO3FrameFieldId,
  KLING_O3_END_FRAME_REQUIRES_START_FRAME_MESSAGE,
  shouldIgnoreKlingO3FrameAssets,
} from './kling-o3-unified-workflow';
import { isHappyHorseEngineId, supportsHappyHorseVideoEdit } from '@/lib/happy-horse-workflow';
import { getImageDimensionViolation, normalizeMinimumImageSide } from '@/lib/image-dimension-constraints';
import { evaluateReferenceBudget, resolveEngineReferenceBudget } from '@/lib/reference-budget';
import type { ReferenceAsset } from './workspace-assets';
import { normalizeExtraInputValue, type FormState } from './workspace-form-state';
import type { WorkspaceInputFieldEntry, WorkspaceInputSchemaSummary } from './workspace-input-schema';
import { resolveActiveVideoInputField, VIDEO_MEDIA_FIELD_CANDIDATES } from '@/lib/video-input-schema';
import { isUnifiedSeedanceEngineId } from '@/lib/seedance-workflow';
import { hasMultimodalReferenceFields, workspaceAssetsSupportMode } from './workspace-multimodal-workflow';

export type GenerationAttachmentPayload = {
  name: string;
  type: string;
  size: number;
  kind: 'image' | 'video' | 'audio';
  slotId?: string;
  label?: string;
  url: string;
  width?: number | null;
  height?: number | null;
  durationSec?: number | null;
  assetId?: string;
};

export function omitUnusedMiddleFrameTime(
  schema: EngineCaps['inputSchema'] | null,
  values: Record<string, unknown>,
  inputs: readonly { slotId?: string }[] | undefined,
): Record<string, unknown> {
  if (!Object.hasOwn(values, 'middle_frame_time')) return values;
  const hasOptionalMiddleFrame = schema?.optional?.some(field => field.id === 'middle_image_url' && field.type === 'image');
  if (!hasOptionalMiddleFrame || inputs?.some(input => input.slotId === 'middle_image_url')) return values;

  const activeValues = { ...values };
  delete activeValues.middle_frame_time;
  return activeValues;
}

export function buildWorkspacePreflightInputs(
  inputAssets: Record<string, (ReferenceAsset | null)[]>,
): PreflightMediaInput[] {
  return Object.entries(inputAssets).flatMap(([fieldId, assets]) =>
    assets.flatMap((asset) => {
      if (!asset || asset.status !== 'ready' || !asset.url) return [];
      return [{
        // Preserve an unresolved reference in the quote payload so the strict
        // server boundary fails closed instead of silently under-counting it.
        assetId: asset.assetId ?? '',
        slotId: fieldId,
        kind: asset.kind,
        url: asset.url,
      }];
    })
  );
}

export type GenerationKlingElementPayload = {
  id?: string;
  frontalImageUrl?: string;
  frontalAssetId?: string;
  referenceImageUrls?: string[];
  referenceAssetIds?: string[];
  videoUrl?: string;
  videoAssetId?: string;
};

export type GenerationInputPreparationResult =
  | {
      ok: true;
      inputsPayload?: GenerationAttachmentPayload[];
      primaryAttachment: GenerationAttachmentPayload | null;
      referenceImageUrls: string[];
      referenceVideoUrls: string[];
      referenceAudioUrls: string[];
      primaryImageUrl?: string;
      primaryAudioUrl?: string;
      endImageUrl?: string;
      extraInputValues: Record<string, unknown>;
      klingElementsPayload?: GenerationKlingElementPayload[];
      multiPromptPayload?: Array<{ prompt: string; duration: number }>;
    }
  | {
      ok: false;
      message: string;
    };

export type PrepareGenerationInputsOptions = {
  selectedEngineId: string;
  selectedEngineLabel?: string;
  activeMode: Mode;
  submissionMode: Mode;
  form: FormState;
  inputSchema: EngineCaps['inputSchema'] | null | undefined;
  inputSchemaSummary: Pick<WorkspaceInputSchemaSummary, 'assetFields'>;
  extraInputFields: WorkspaceInputFieldEntry[];
  inputAssets: Record<string, (ReferenceAsset | null)[]>;
  primaryAssetFieldIds: ReadonlySet<string>;
  referenceAssetFieldIds: ReadonlySet<string>;
  genericImageFieldIds: ReadonlySet<string>;
  frameAssetFieldIds: ReadonlySet<string>;
  referenceAudioFieldIds: ReadonlySet<string>;
  supportsKlingV3Controls: boolean;
  klingElements: KlingElementState[];
  multiPromptActive: boolean;
  multiPromptScenes: MultiPromptScene[];
};

function uniqueValues(values: string[]): string[] {
  return values.filter((value, index, self) => self.indexOf(value) === index);
}

function buildAttachmentPayload(
  field: { id: string; label?: string },
  asset: ReferenceAsset & { url: string }
): GenerationAttachmentPayload {
  return {
    name: asset.name,
    type: asset.type || (asset.kind === 'image' ? 'image/*' : asset.kind === 'audio' ? 'audio/*' : 'video/*'),
    size: asset.size,
    kind: asset.kind,
    slotId: field.id,
    label: field.label,
    url: asset.url,
    width: asset.width,
    height: asset.height,
    ...(typeof asset.durationSec === 'number' ? { durationSec: asset.durationSec } : {}),
    assetId: asset.assetId,
  };
}

type KlingElementsMode = Pick<PrepareGenerationInputsOptions, 'selectedEngineId' | 'supportsKlingV3Controls' | 'submissionMode'>;

export { workspaceKlingSubjectsActive };

export function buildKlingElementsPayload(
  options: KlingElementsMode & Pick<PrepareGenerationInputsOptions, 'klingElements'>,
): GenerationInputPreparationResult {
  const isKlingV4 = isKlingV4SubjectEngineId(options.selectedEngineId);
  if (!workspaceKlingSubjectsActive(options)) {
    return {
      ok: true,
      primaryAttachment: null,
      referenceImageUrls: [],
      referenceVideoUrls: [],
      referenceAudioUrls: [],
      extraInputValues: {},
    };
  }

  let videoCount = 0;
  const collected: GenerationKlingElementPayload[] = [];
  for (const element of options.klingElements) {
    const frontal = element.frontal;
    const references = element.references.filter((asset): asset is KlingElementAsset => Boolean(asset));
    const video = element.video;
    const hasAnyAsset = Boolean(frontal || references.length || video || (isKlingV4 && element.voiceId));
    if (!hasAnyAsset) {
      continue;
    }

    if (isKlingV4 && element.voiceId !== undefined) {
      return { ok: false, message: 'This subject voice is not a verified owned fal binding. Remove the subject and recreate it without a voice before generating.' };
    }
    if (isKlingV4 && (references.length > 3 || (video && (frontal || references.length)))) {
      return { ok: false, message: 'Each Kling 4.0 subject uses one video OR a frontal image with 1–3 reference images.' };
    }
    if (isKlingV4 && options.submissionMode === 'v2v' && video) {
      return { ok: false, message: 'Kling 4.0 Edit accepts image subjects only. Remove video subjects or switch to Reference to video.' };
    }
    if (isKlingV4 && (frontal?.kind === 'video' || references.some((asset) => asset.kind !== 'image') || (video && video.kind !== 'video'))) {
      return { ok: false, message: 'Subject image views must be images, and a video subject must use video.' };
    }
    const assetsToCheck = [frontal, ...references, video].filter(Boolean) as KlingElementAsset[];
    for (const asset of assetsToCheck) {
      if (isKlingV4 && !asset.assetId?.trim()) return { ok: false, message: 'Kling 4.0 subject references must be saved in your owned media library. Select them again from the library.' };
      if (asset.status === 'uploading') {
        return { ok: false, message: 'Please wait for reference uploads to finish before generating.' };
      }
      if (asset.status === 'error' || !asset.url) {
        return { ok: false, message: 'One of your subject references failed to upload. Remove it and try again.' };
      }
    }

    const frontalUrl = frontal?.url;
    const referenceUrls = references.map((asset) => asset.url).filter((url): url is string => Boolean(url));
    const videoUrl = video?.url;
    if (videoUrl) {
      videoCount += 1;
    }
    const hasImageSet = Boolean(frontalUrl && referenceUrls.length > 0);
    const hasVideoReference = Boolean(videoUrl);
    if (!hasImageSet && !hasVideoReference) {
      return {
        ok: false,
        message: 'Each subject reference needs a frontal image plus at least one reference image, or one video reference.',
      };
    }
    const referenceAssetIds = references
      .map((asset) => asset.assetId)
      .filter((assetId): assetId is string => Boolean(assetId));
    collected.push({
      id: element.id,
      frontalImageUrl: frontalUrl,
      frontalAssetId: frontal?.assetId,
      referenceImageUrls: referenceUrls.length ? referenceUrls : undefined,
      referenceAssetIds: referenceAssetIds.length ? referenceAssetIds : undefined,
      videoUrl,
      videoAssetId: video?.assetId,
    });
  }

  if (isKlingV4 && collected.length > 7) return { ok: false, message: 'Kling 4.0 supports at most seven subjects.' };
  if (isKlingV4 && videoCount > 3) return { ok: false, message: 'Kling 4.0 supports at most three video subjects.' };
  if (!isKlingV4 && videoCount > 1) {
    return { ok: false, message: 'Only one subject reference can include a video reference.' };
  }

  return {
    ok: true,
    primaryAttachment: null,
    referenceImageUrls: [],
    referenceVideoUrls: [],
    referenceAudioUrls: [],
    extraInputValues: {},
    klingElementsPayload: collected.length ? collected : undefined,
  };
}

export function prepareGenerationInputs(options: PrepareGenerationInputsOptions): GenerationInputPreparationResult {
  const isKlingV4 = isKlingV4FalQueueEngineId(options.selectedEngineId);
  if (isKlingV45EngineId(options.selectedEngineId)) {
    const message = options.multiPromptActive ? klingTakeCopy().unsupported
      : klingTakeInputError(options.form.durationSec) ?? klingTakeFrameError(options.submissionMode, options.inputAssets);
    if (message) return { ok: false, message };
  } else if (isKlingV4) {
    if (options.selectedEngineId === 'kling-v4-flash' && options.multiPromptActive) return {ok:false,message:'Flash does not support a structured shot plan.'};
    const mediaError = getWorkspaceKlingV4MediaError({ engineId: options.selectedEngineId, mode: options.submissionMode, inputAssets: options.inputAssets, klingElements: options.klingElements });
    if (mediaError) return { ok: false, message: mediaError };
    if (options.multiPromptActive && options.submissionMode === 'v2v') return { ok: false, message: 'Kling 4.0 Edit does not support a shot plan.' };
    const shots = getWorkspaceMultiPromptState({ active: options.multiPromptActive, scenes: options.multiPromptScenes, minDurationSec: 3, maxDurationSec: 30, strictIntegerDurations: true });
    if (shots.invalid) return { ok: false, message: shots.error! };
    if (!options.multiPromptActive && (!Number.isInteger(options.form.durationSec) || options.form.durationSec < 3 || options.form.durationSec > (options.selectedEngineId === 'kling-v4-flash' ? 20 : 30))) return { ok: false, message: options.selectedEngineId === 'kling-v4-flash' ? 'Kling 4.0 Flash output duration must be 3–20 whole seconds.' : 'Kling 4.0 output duration must be 3–30 whole seconds.' };
  }
  const schemaFields = [...(options.inputSchema?.required ?? []), ...(options.inputSchema?.optional ?? [])];
  if (((!isUnifiedSeedanceEngineId(options.selectedEngineId) && hasMultimodalReferenceFields(schemaFields))
      || (isSeedance25Or26EngineId(options.selectedEngineId) && options.submissionMode === 'v2v'))
    && !workspaceAssetsSupportMode(schemaFields, options.inputAssets, options.submissionMode)) {
    return { ok: false, message: 'Remove incompatible media before running this mode.' };
  }
  const referenceBudget = resolveEngineReferenceBudget(
    options.inputSchema,
    options.submissionMode
  );
  if (referenceBudget) {
    const evaluation = evaluateReferenceBudget({
      budget: referenceBudget,
      valuesByField: options.inputAssets,
      getIdentity: (asset) => asset?.url ?? asset?.previewUrl ?? null,
    });
    if (!evaluation.ok) {
      return {
        ok: false,
        message: `This engine mode supports up to ${evaluation.maxTotal} total references.`,
      };
    }
  }

  const minimumImageSidePx = normalizeMinimumImageSide(
    options.inputSchema?.constraints?.minImageSidePx
  );
  const fieldIndex = new Map<string, { id: string; label?: string }>();
  if (options.inputSchema) {
    [...(options.inputSchema.required ?? []), ...(options.inputSchema.optional ?? [])].forEach((field) => {
      fieldIndex.set(field.id, field);
    });
  }

  const orderedAttachments: Array<{ field: { id: string; label?: string }; asset: ReferenceAsset }> = [];
  const activeKlingV4Fields = isKlingV4 ? new Set(Object.keys(getWorkspaceKlingV4ActiveAssets(options.submissionMode, options.inputAssets, options.selectedEngineId))) : null;
  const ignoreKlingO3FrameAssets = shouldIgnoreKlingO3FrameAssets(options.selectedEngineId, options.submissionMode);
  options.inputSchemaSummary.assetFields.forEach(({ field }) => {
    if (activeKlingV4Fields && !activeKlingV4Fields.has(field.id)) return;
    if (ignoreKlingO3FrameAssets && isKlingO3FrameFieldId(field.id)) return;
    const items = options.inputAssets[field.id] ?? [];
    items.forEach((asset) => {
      if (!asset) return;
      orderedAttachments.push({ field, asset });
    });
  });

  Object.entries(options.inputAssets).forEach(([fieldId, items]) => {
    if (ignoreKlingO3FrameAssets && isKlingO3FrameFieldId(fieldId)) return;
    // V4 keeps other modes' media in the draft; only the active fields are submitted.
    if (isKlingV4) return;
    if (orderedAttachments.some((entry) => entry.field.id === fieldId)) return;
    const field = fieldIndex.get(fieldId);
    if (!field) return;
    items.forEach((asset) => {
      if (!asset) return;
      orderedAttachments.push({ field, asset });
    });
  });

  const activeI2vPrimaryField = options.submissionMode === 'i2v'
    ? resolveActiveVideoInputField({
        inputSchema: options.inputSchema,
        mode: 'i2v',
        type: 'image',
        candidateFieldIds: VIDEO_MEDIA_FIELD_CANDIDATES.firstFrame,
      })
    : null;
  const unifiedFirstFrameField = activeI2vPrimaryField
    ? resolveActiveVideoInputField({
        inputSchema: options.inputSchema,
        mode: 'fl2v',
        type: 'image',
        candidateFieldIds: VIDEO_MEDIA_FIELD_CANDIDATES.firstFrame,
      })
    : null;
  const shouldPromoteUnifiedFirstFrame = Boolean(
    activeI2vPrimaryField
    && unifiedFirstFrameField
    && activeI2vPrimaryField.id !== unifiedFirstFrameField.id
    && !orderedAttachments.some(({ field }) => field.id === activeI2vPrimaryField.id)
  );

  let inputsPayload: GenerationAttachmentPayload[] | undefined;
  if (orderedAttachments.length) {
    const collected: GenerationAttachmentPayload[] = [];
    for (const { field, asset } of orderedAttachments) {
      const assetUrl = asset.url;
      if (asset.status === 'uploading') {
        return { ok: false, message: 'Please wait for uploads to finish before generating.' };
      }
      if (asset.status === 'error' || !assetUrl) {
        return { ok: false, message: 'One of your reference files is unavailable. Remove it and try again.' };
      }
      if (asset.kind === 'image' && minimumImageSidePx != null) {
        const violation = getImageDimensionViolation({
          width: asset.width,
          height: asset.height,
          minimumSidePx: minimumImageSidePx,
          engineLabel: options.selectedEngineLabel ?? options.selectedEngineId,
        });
        if (violation) {
          return { ok: false, message: violation.message };
        }
      }
      const payloadField = shouldPromoteUnifiedFirstFrame && field.id === unifiedFirstFrameField?.id
        ? activeI2vPrimaryField
        : field;
      collected.push(buildAttachmentPayload(payloadField ?? field, { ...asset, url: assetUrl }));
    }
    if (collected.length) {
      inputsPayload = collected;
    }
  }

  const referenceSlots = options.referenceAssetFieldIds.size > 0
    ? options.referenceAssetFieldIds
    : options.genericImageFieldIds;
  const activeReferenceSlots =
    isHappyHorseEngineId(options.selectedEngineId)
      ? options.submissionMode === 'v2v'
        ? supportsHappyHorseVideoEdit(options.selectedEngineId)
          ? new Set(['reference_image_urls'])
          : referenceSlots
        : options.submissionMode === 'ref2v'
          ? new Set(['image_urls'])
          : referenceSlots
      : referenceSlots;
  const effectivePrimaryAssetFieldIds = new Set(options.primaryAssetFieldIds);
  if (activeI2vPrimaryField) effectivePrimaryAssetFieldIds.add(activeI2vPrimaryField.id);
  if (unifiedFirstFrameField) effectivePrimaryAssetFieldIds.add(unifiedFirstFrameField.id);
  const schemaPrimaryAttachment =
    inputsPayload?.find(
      (attachment) =>
        typeof attachment.slotId === 'string'
        && effectivePrimaryAssetFieldIds.has(attachment.slotId)
    ) ?? null;
  const firstFrameAttachment = options.submissionMode === 'fl2v'
    ? inputsPayload?.find(
        (attachment) =>
          typeof attachment.slotId === 'string'
          && VIDEO_MEDIA_FIELD_CANDIDATES.firstFrame.includes(attachment.slotId as never)
      ) ?? null
    : null;
  const primaryAttachment = firstFrameAttachment ?? schemaPrimaryAttachment;
  const referenceImageCandidates = inputsPayload
    ?         inputsPayload
          .filter((attachment) => {
            if (attachment.kind !== 'image' || typeof attachment.url !== 'string') return false;
            const slotId = attachment.slotId;
            // Creation keyframes travel only as ordered slotted inputs; generic references are a different provider input.
            if (options.selectedEngineId === 'luma-ray-3-2' && options.submissionMode === 't2v' && slotId === 'keyframe_urls') return false;
            if (slotId && effectivePrimaryAssetFieldIds.has(slotId)) return false;
            if (slotId && options.frameAssetFieldIds.has(slotId)) return false;
            if (!slotId) return activeReferenceSlots.size === 0;
            if (activeReferenceSlots.size === 0) {
              return !effectivePrimaryAssetFieldIds.has(slotId);
            }
            return activeReferenceSlots.has(slotId);
          })
          .map((attachment) => attachment.url)
    : [];
  // V4 prompt tokens identify ordered occurrences, including repeated references.
  // Keep direct URLs identical to the attachment projection before the server merges them.
  const referenceImageUrls = isKlingV4 ? referenceImageCandidates : uniqueValues(referenceImageCandidates);
  let referenceVideoUrls = inputsPayload
    ? uniqueValues(
        inputsPayload
          .filter((attachment) => attachment.kind === 'video' && typeof attachment.url === 'string')
          .map((attachment) => attachment.url)
      )
    : [];
  const referenceAudioUrls = inputsPayload
    ? uniqueValues(
        inputsPayload
          .filter(
            (attachment) =>
              attachment.kind === 'audio' &&
              typeof attachment.url === 'string' &&
              typeof attachment.slotId === 'string' &&
              options.referenceAudioFieldIds.has(attachment.slotId)
          )
          .map((attachment) => attachment.url)
      )
    : [];

  const primaryImageUrl = options.submissionMode === 'fl2v'
    ? undefined
    : schemaPrimaryAttachment?.url ??
    (options.activeMode === 'i2v' || options.activeMode === 'i2i' ? referenceImageUrls[0] : undefined);
  const primaryAudioUrl =
    inputsPayload?.find(
      (attachment) =>
        attachment.kind === 'audio' &&
        typeof attachment.url === 'string' &&
        !(typeof attachment.slotId === 'string' && options.referenceAudioFieldIds.has(attachment.slotId))
    )?.url ?? undefined;
  const endImageUrl = options.submissionMode === 'fl2v'
    ? undefined
    : inputsPayload?.find(
        (attachment) =>
          typeof attachment.slotId === 'string'
          && VIDEO_MEDIA_FIELD_CANDIDATES.lastFrame.includes(attachment.slotId as never)
          && typeof attachment.url === 'string'
      )?.url ?? undefined;
  if (options.selectedEngineId.startsWith('kling-o3-') && options.submissionMode === 'ref2v') {
    const assetState = getKlingO3AssetState({
      inputAssets: options.inputAssets,
      klingElements: options.klingElements,
    });
    if (assetState.hasEndFrame && !assetState.hasOpeningFrame) {
      return { ok: false, message: KLING_O3_END_FRAME_REQUIRES_START_FRAME_MESSAGE };
    }
  }
  const extraInputValues = options.extraInputFields.reduce<Record<string, unknown>>((acc, { field }) => {
    const normalized = normalizeExtraInputValue(field, options.form.extraInputValues[field.id] ?? field.default);
    if (normalized !== undefined) {
      acc[field.id] = normalized;
    }
    return acc;
  }, {});

  const klingResult = buildKlingElementsPayload(options);
  if (!klingResult.ok) {
    return klingResult;
  }

  if (options.selectedEngineId.startsWith('kling-o3-') && options.submissionMode === 'v2v') {
    const hasSourceVideoInput = inputsPayload?.some(
      (attachment) => attachment.kind === 'video' && attachment.slotId === 'video_url'
    );
    const subjectVideo = options.klingElements
      .map((element) => element.video)
      .find((asset): asset is KlingElementAsset => Boolean(asset?.url));
    if (!hasSourceVideoInput && subjectVideo?.url) {
      const syntheticSourceVideo: GenerationAttachmentPayload = {
        name: subjectVideo.name,
        type: 'video/*',
        size: 0,
        kind: 'video',
        slotId: 'video_url',
        label: 'Source video',
        url: subjectVideo.url,
        assetId: subjectVideo.assetId,
      };
      inputsPayload = [...(inputsPayload ?? []), syntheticSourceVideo];
      referenceVideoUrls = uniqueValues([...referenceVideoUrls, subjectVideo.url]);
    }
  }

  const multiPromptPayload = options.multiPromptActive && isKlingV4
    ? options.multiPromptScenes.map((scene) => ({ prompt: scene.prompt, duration: scene.duration }))
    : options.multiPromptActive
    ? options.multiPromptScenes
        .filter((scene) => scene.prompt.trim().length)
        .map((scene) => ({ prompt: scene.prompt.trim(), duration: Math.round(scene.duration || 0) }))
    : undefined;

  return {
    ok: true,
    inputsPayload,
    primaryAttachment,
    referenceImageUrls,
    referenceVideoUrls,
    referenceAudioUrls,
    primaryImageUrl,
    primaryAudioUrl,
    endImageUrl,
    extraInputValues: omitUnusedMiddleFrameTime(options.inputSchema, extraInputValues, inputsPayload),
    klingElementsPayload: klingResult.klingElementsPayload,
    multiPromptPayload,
  };
}
