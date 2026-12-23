import {
  getLumaRay2DurationInfo,
  getLumaRay2ResolutionInfo,
  isLumaRay2AspectRatio,
  isLumaRay2EngineId,
  isLumaRay2GenerateMode,
  LUMA_RAY2_ERROR_UNSUPPORTED,
} from '@/lib/luma-ray2';
import { isHappyHorseEngineId } from '@/lib/happy-horse-workflow';
import { isKlingV45EngineId } from '@/lib/kling-v4-5-preview-controls';
import { klingTakeCopy } from './workspace-kling-v45';
import { isSeedance25Or26EngineId } from '@/lib/seedance-model-variants';
import { isArchivedGenerationModel, archivedGenerationMessage } from '@/lib/model-generation-policy';
import { getEngineModeUnavailableMessage } from '@/lib/engine-mode-availability';
import type { EngineCaps, EngineInputSchema, Mode } from '@/types/engines';
import type { GenerationAttachmentPayload } from './workspace-generation-inputs';
import { normalizeExtraInputValue, type FormState } from './workspace-form-state';
import type { WorkspaceInputFieldEntry, WorkspaceInputSchemaSummary } from './workspace-input-schema';
import type { ReferenceAsset } from './workspace-assets';
import { VIDEO_MEDIA_FIELD_CANDIDATES } from '@/lib/video-input-schema';
import { fieldAcceptsMode, hasMultimodalReferenceFields } from './workspace-multimodal-workflow';

export function getWorkspaceGenerationModeMessage(engine: EngineCaps, mode: Mode, locale: string): string | null {
  return isArchivedGenerationModel(engine.id)
    ? archivedGenerationMessage(locale)
    : getEngineModeUnavailableMessage(engine, mode, locale);
}

export type LumaRay2GenerationContext = {
  isLumaRay2: boolean;
  isLumaRay2GenerateWorkflow: boolean;
  isLumaRay2ReframeWorkflow: boolean;
  lumaDuration: ReturnType<typeof getLumaRay2DurationInfo> | null;
  lumaResolution: ReturnType<typeof getLumaRay2ResolutionInfo> | null;
  lumaAspectOk: boolean;
};

export type GetLumaRay2GenerationContextOptions = {
  selectedEngineId: string;
  submissionMode: string;
  form: Pick<FormState, 'durationOption' | 'durationSec' | 'resolution' | 'aspectRatio'>;
};

export type StartRenderValidationOptions = {
  audioWorkflowUnsupported: boolean;
  audioUnsupportedMessage: string;
  multiPromptActive: boolean;
  multiPromptInvalid: boolean;
  multiPromptError?: string | null;
  promptLength: number;
  promptCharLimitExceeded: boolean;
  promptMaxChars?: number | null;
  selectedEngineLabel: string;
  trimmedPrompt: string;
  trimmedNegativePrompt: string;
  inputSchemaSummary: Pick<
    WorkspaceInputSchemaSummary,
    | 'promptRequired'
    | 'negativePromptField'
    | 'negativePromptRequired'
    | 'assetFields'
  >;
  inputAssets: Record<string, (ReferenceAsset | null)[]>;
  extraInputFields: WorkspaceInputFieldEntry[];
  form: Pick<FormState, 'extraInputValues'> & Partial<Pick<FormState, 'engineId'>>;
  lumaContext: LumaRay2GenerationContext;
};

export type GenerationIterationGuardOptions = {
  selectedEngineId: string;
  inputSchema?: EngineInputSchema;
  extraInputValues?: Record<string, unknown>;
  submissionMode: Mode | string;
  allowsUnifiedVeoFirstLast: boolean;
  hasLastFrameInput: boolean;
  isUnifiedSeedance: boolean;
  primaryImageUrl?: string;
  primaryAudioUrl?: string;
  primaryAssetFieldLabel: string;
  referenceImageUrls: string[];
  referenceVideoUrls: string[];
  referenceAudioUrls: string[];
  inputsPayload?: GenerationAttachmentPayload[];
  primaryAttachment: GenerationAttachmentPayload | null;
  hasKlingElements?: boolean;
  addReferenceMediaBeforeAudioMessage?: string;
  extendOrRetakeSourceVideoMessage: string;
};

export function getLumaRay2GenerationContext({
  selectedEngineId,
  submissionMode,
  form,
}: GetLumaRay2GenerationContextOptions): LumaRay2GenerationContext {
  const isLumaRay2 = isLumaRay2EngineId(selectedEngineId);
  const isLumaRay2GenerateWorkflow = isLumaRay2 && isLumaRay2GenerateMode(submissionMode);
  const isLumaRay2ReframeWorkflow = isLumaRay2 && submissionMode === 'reframe';
  const lumaDuration = isLumaRay2 ? getLumaRay2DurationInfo(form.durationOption ?? form.durationSec) : null;
  const lumaResolution = isLumaRay2 ? getLumaRay2ResolutionInfo(form.resolution) : null;
  const lumaAspectOk =
    !isLumaRay2 || isLumaRay2AspectRatio(form.aspectRatio, { includeSquare: isLumaRay2ReframeWorkflow });

  return {
    isLumaRay2,
    isLumaRay2GenerateWorkflow,
    isLumaRay2ReframeWorkflow,
    lumaDuration,
    lumaResolution,
    lumaAspectOk,
  };
}

export function supportsNegativePromptInput(
  inputSchemaSummary: Pick<WorkspaceInputSchemaSummary, 'negativePromptField'>
): boolean {
  return Boolean(inputSchemaSummary.negativePromptField);
}

export function getStartRenderValidationMessage(options: StartRenderValidationOptions): string | null {
  if (options.audioWorkflowUnsupported) {
    return options.audioUnsupportedMessage;
  }

  if (options.multiPromptActive && options.multiPromptInvalid) {
    return options.multiPromptError ?? 'Multi-prompt requires a prompt per scene and a valid total duration.';
  }

  if (options.promptCharLimitExceeded && typeof options.promptMaxChars === 'number') {
    if (isKlingV45EngineId(options.form.engineId)) return klingTakeCopy().prompt;
    const overflow = options.promptLength - options.promptMaxChars;
    return `Prompt is ${overflow} character${overflow === 1 ? '' : 's'} over the ${options.promptMaxChars}-character limit for ${options.selectedEngineLabel}.`;
  }

  if (options.inputSchemaSummary.promptRequired && !options.trimmedPrompt) {
    return 'A prompt is required for this engine and mode.';
  }

  const supportsNegativePrompt = supportsNegativePromptInput(options.inputSchemaSummary);
  if (
    supportsNegativePrompt &&
    options.inputSchemaSummary.negativePromptRequired &&
    !options.trimmedNegativePrompt
  ) {
    const label = options.inputSchemaSummary.negativePromptField?.label ?? 'Negative prompt';
    return `${label} is required before generating.`;
  }

  const missingAssetField = options.inputSchemaSummary.assetFields.find(({ field, required }) => {
    if (!required) return false;
    const minCount = field.minCount ?? 1;
    const current = options.inputAssets[field.id]?.filter((asset) => asset !== null).length ?? 0;
    return current < minCount;
  });
  if (missingAssetField) {
    return `${missingAssetField.field.label} is required before generating.`;
  }

  const missingGenericField = options.extraInputFields.find(({ field, required }) => {
    if (!required) return false;
    const value = normalizeExtraInputValue(field, options.form.extraInputValues[field.id] ?? field.default);
    return value === undefined;
  });
  if (missingGenericField) {
    return `${missingGenericField.field.label} is required before generating.`;
  }

  if (
    (options.lumaContext.isLumaRay2GenerateWorkflow &&
      (!options.lumaContext.lumaDuration || !options.lumaContext.lumaResolution || !options.lumaContext.lumaAspectOk)) ||
    (options.lumaContext.isLumaRay2ReframeWorkflow && !options.lumaContext.lumaAspectOk)
  ) {
    return LUMA_RAY2_ERROR_UNSUPPORTED;
  }

  return null;
}

export function getGenerationIterationGuardMessage(options: GenerationIterationGuardOptions): string | null {
  const isImageDrivenMode = options.submissionMode === 'i2v' || options.submissionMode === 'i2i';
  const isReferenceImageMode = options.submissionMode === 'ref2v';
  const isFirstLastMode = options.submissionMode === 'fl2v';
  const schemaFields = [...(options.inputSchema?.required ?? []), ...(options.inputSchema?.optional ?? [])];
  const usesSchemaReferences = !options.isUnifiedSeedance && hasMultimodalReferenceFields(schemaFields);
  const activeSchemaInputs = (options.inputsPayload ?? []).filter((input) => schemaFields.some((field) =>
    field.id === input.slotId && field.type === input.kind && fieldAcceptsMode(field, options.submissionMode as Mode)));
  const missingRequiredImage = schemaFields.some((field) => field.type === 'image'
    && fieldAcceptsMode(field, options.submissionMode as Mode)
    && (field.requiredInModes ? field.requiredInModes.includes(options.submissionMode as Mode) : options.inputSchema?.required?.includes(field))
    && !activeSchemaInputs.some((input) => input.slotId === field.id));
  const hasSchemaImage = usesSchemaReferences && !missingRequiredImage
    && activeSchemaInputs.some((input) => input.kind === 'image');
  const firstFrameAttachment = isFirstLastMode
    ? options.inputsPayload?.find(
        (attachment) =>
          typeof attachment.slotId === 'string'
          && VIDEO_MEDIA_FIELD_CANDIDATES.firstFrame.includes(attachment.slotId as never)
      ) ?? options.primaryAttachment
    : null;
  const lastFrameAttachment = isFirstLastMode
    ? options.inputsPayload?.find(
        (attachment) =>
          typeof attachment.slotId === 'string'
          && VIDEO_MEDIA_FIELD_CANDIDATES.lastFrame.includes(attachment.slotId as never)
      ) ?? null
    : null;

  if (
    options.allowsUnifiedVeoFirstLast
    && options.hasLastFrameInput
    && !options.primaryImageUrl
    && !firstFrameAttachment
  ) {
    return 'Add a start image before using Last frame with Veo.';
  }

  if (isImageDrivenMode && !options.primaryImageUrl && !hasSchemaImage) {
    return options.selectedEngineId.startsWith('sora-2')
      ? 'Ajoutez une image (URL ou fichier) pour lancer Image → Video avec Sora.'
      : `Add at least one ${options.primaryAssetFieldLabel.toLowerCase()} (URL or upload) before running this mode.`;
  }

  if (isReferenceImageMode) {
    if (options.isUnifiedSeedance) {
      if (options.referenceImageUrls.length === 0 && options.referenceVideoUrls.length === 0
        && !(isSeedance25Or26EngineId(options.selectedEngineId) && options.referenceAudioUrls.length > 0)) {
        return options.referenceAudioUrls.length > 0
          ? options.addReferenceMediaBeforeAudioMessage ?? 'Add reference media before adding audio.'
          : isSeedance25Or26EngineId(options.selectedEngineId)
            ? 'Add at least one reference image, video or audio clip before running Seedance Reference → Video.'
            : 'Add at least one reference image or reference video before running Seedance Reference → Video.';
      }
    } else if (usesSchemaReferences) {
      const constraints = options.inputSchema?.constraints;
      const referenceFieldIds = Array.isArray(constraints?.atLeastOneReferenceField)
        ? constraints.atLeastOneReferenceField.filter((value): value is string => typeof value === 'string')
        : schemaFields.filter((field) => fieldAcceptsMode(field, 'ref2v')).map((field) => field.id);
      const hasReference = referenceFieldIds.some((fieldId) => activeSchemaInputs.some((input) => input.slotId === fieldId)
        || (schemaFields.some((field) => field.id === fieldId && field.type === 'text' && fieldAcceptsMode(field, 'ref2v'))
          && typeof options.extraInputValues?.[fieldId] === 'string' && (options.extraInputValues[fieldId] as string).trim().length > 0));
      if (!hasReference) return 'Add at least one reference before running this mode.';
      if (constraints?.referenceAudioRequiresVisual
        && activeSchemaInputs.some((input) => input.kind === 'audio')
        && !activeSchemaInputs.some((input) => input.kind === 'image' || input.kind === 'video')) {
        return 'Reference audio requires at least one image or video reference.';
      }
    } else if (options.referenceImageUrls.length === 0) {
      if (options.selectedEngineId.startsWith('kling-o3-') && options.hasKlingElements) {
        return null;
      }
      return isHappyHorseEngineId(options.selectedEngineId)
        ? 'Add 1–9 reference images before running Happy Horse R2V.'
        : 'Add 1–4 reference images before running Reference → Video.';
    }
  }

  if (options.submissionMode === 'r2v' && options.referenceVideoUrls.length === 0) {
    return 'Add 1–3 reference videos (MP4/MOV) before running Reference → Video.';
  }

  if (options.submissionMode === 'a2v' && !options.primaryAudioUrl) {
    return 'Add an audio file before running Audio → Video.';
  }

  if (
    (options.submissionMode === 'extend' || options.submissionMode === 'retake') &&
    options.referenceVideoUrls.length === 0
    && !(options.selectedEngineId === 'luma-ray-3-2' && options.submissionMode === 'extend' && options.extraInputValues?.source_job_id)
  ) {
    return options.extendOrRetakeSourceVideoMessage;
  }

  if (isFirstLastMode) {
    if (!firstFrameAttachment || !lastFrameAttachment) {
      return 'Upload both a start image and last frame before generating with Veo.';
    }
    const sameSource =
      firstFrameAttachment.assetId && lastFrameAttachment.assetId
        ? firstFrameAttachment.assetId === lastFrameAttachment.assetId
        : firstFrameAttachment.url === lastFrameAttachment.url;
    if (sameSource) {
      return 'First and last frames must be two different images for this engine.';
    }
  }

  return null;
}
