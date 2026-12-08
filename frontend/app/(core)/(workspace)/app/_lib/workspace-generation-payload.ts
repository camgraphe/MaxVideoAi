import { isKlingV4FalQueueEngineId } from '@/lib/kling-v4-family';
import { isHappyWanEngineId } from '@/lib/happywan';
import { withoutRetiredOutputControls } from '@/lib/generation-output-policy';
import { isFluxLtxSourceOperation } from '@/lib/flux-ltx-operations';
import { isH3SourceOperation } from '@/lib/h3-source-operations';
import { effectiveLumaEditValues } from '@/lib/luma-edit-controls';
import type { runGenerate } from '@/lib/api';
import { toLumaRay2DurationLabel } from '@/lib/luma-ray2';
import type { EngineCaps, EngineModeUiCaps, Mode } from '@/types/engines';
import type {
  GenerationAttachmentPayload,
  GenerationKlingElementPayload,
} from './workspace-generation-inputs';
import type { FormState } from './workspace-form-state';
import type { LumaRay2GenerationContext } from './workspace-generation-guards';
import { workspaceModeSupportsRequestField } from './workspace-mode-request-fields';

export type WorkspaceGeneratePayload = Parameters<typeof runGenerate>[0] & {
  imageUrl?: string;
  referenceImages?: string[];
};

export type WorkspaceGeneratePayloadBuildResult = {
  payload: WorkspaceGeneratePayload;
  resolvedDurationSeconds: number;
};

export type BuildWorkspaceGeneratePayloadOptions = {
  selectedEngineId: string;
  activeMode: Mode;
  submissionMode: Mode | string;
  form: FormState;
  trimmedPrompt: string;
  trimmedNegativePrompt: string;
  effectiveDurationSec: number;
  memberTier?: string;
  paymentMode: 'wallet' | 'platform';
  creatorCreditsOnly?: boolean;
  cfgScale?: number | null;
  capability?: EngineModeUiCaps | null;
  inputSchema?: EngineCaps['inputSchema'] | null;
  supportsNegativePrompt: boolean;
  supportsAudioToggle: boolean;
  isSeedance: boolean;
  supportsKlingV3Controls: boolean;
  supportsKlingV3VoiceControl: boolean;
  voiceIds: string[];
  voiceControlEnabled: boolean;
  shotType: 'customize' | 'intelligent';
  localKey: string;
  batchId: string;
  iterationIndex: number;
  iterationCount: number;
  friendlyMessage: string;
  etaSeconds?: number | null;
  etaLabel?: string | null;
  lumaContext: Pick<LumaRay2GenerationContext, 'isLumaRay2GenerateWorkflow' | 'lumaDuration' | 'lumaResolution'>;
  inputsPayload?: GenerationAttachmentPayload[];
  primaryImageUrl?: string;
  primaryAudioUrl?: string;
  referenceImageUrls: string[];
  endImageUrl?: string;
  extraInputValues: Record<string, unknown>;
  multiPromptPayload?: Array<{ prompt: string; duration: number }>;
  klingElementsPayload?: GenerationKlingElementPayload[];
};

function schemaSupportsField(inputSchema: EngineCaps['inputSchema'] | null | undefined, fieldId: string, mode: Mode): boolean {
  if (!inputSchema) return false;
  const fields = [...(inputSchema.required ?? []), ...(inputSchema.optional ?? [])];
  return fields.some((field) => {
    if (field.id !== fieldId) return false;
    if (!field.modes && !field.requiredInModes) return true;
    return Boolean(field.modes?.includes(mode) || field.requiredInModes?.includes(mode));
  });
}

export function workspaceGenerateResolution(
  options: Pick<BuildWorkspaceGeneratePayloadOptions, 'submissionMode' | 'capability' | 'inputSchema' | 'lumaContext' | 'form'>
): string | undefined {
  const supported = workspaceModeSupportsRequestField({
    inputSchema: options.inputSchema,
    capability: options.capability,
    fieldId: 'resolution',
    mode: options.submissionMode as Mode,
  });
  if (!supported) return undefined;
  return options.lumaContext.isLumaRay2GenerateWorkflow && options.lumaContext.lumaResolution
    ? options.lumaContext.lumaResolution.value
    : options.form.resolution;
}

export function buildWorkspaceGeneratePayload(
  options: BuildWorkspaceGeneratePayloadOptions
): WorkspaceGeneratePayloadBuildResult {
  options = { ...options, extraInputValues: withoutRetiredOutputControls(options.extraInputValues) };
  const requestMode = options.submissionMode as Mode;
  if (options.form.engineId === 'luma-ray-3-2') options = { ...options, extraInputValues: effectiveLumaEditValues(Object.fromEntries(Object.entries(options.extraInputValues).filter(([key]) => [...(options.inputSchema?.required ?? []), ...(options.inputSchema?.optional ?? [])].some(field => field.id === key && (!field.modes || field.modes.includes(requestMode)))))) };
  if (options.form.operation || options.form.engineId === 'luma-ray-3-2') {
    const fields = [...(options.inputSchema?.required ?? []), ...(options.inputSchema?.optional ?? [])]
      .filter(field => !field.modes?.length || field.modes.includes(requestMode));
    const allowed = new Set(fields.map(field => field.id));
    options = { ...options, extraInputValues: Object.fromEntries(Object.entries(options.extraInputValues).filter(([key]) => allowed.has(key))),
      inputsPayload: options.inputsPayload?.filter(input => !input.slotId || allowed.has(input.slotId)),
      ...((options.form.operation === 'kling-edit' || isH3SourceOperation(options.form.operation) || isFluxLtxSourceOperation(options.form.operation) || (options.form.engineId === 'luma-ray-3-2' && requestMode === 'extend')) ? { referenceImageUrls: [], primaryImageUrl: undefined, primaryAudioUrl: undefined, endImageUrl: undefined, multiPromptPayload: undefined, shotType: 'customize' as const } : {}) };
  }
  const shouldSendAspectRatio = workspaceModeSupportsRequestField({
    inputSchema: options.inputSchema,
    capability: options.capability,
    fieldId: 'aspect_ratio',
    mode: requestMode,
  });
  const resolvedDurationSeconds =
    options.lumaContext.isLumaRay2GenerateWorkflow && options.lumaContext.lumaDuration
      ? options.lumaContext.lumaDuration.seconds
      : options.effectiveDurationSec;
  const resolvedDurationLabel =
    options.lumaContext.isLumaRay2GenerateWorkflow && options.lumaContext.lumaDuration
      ? options.lumaContext.lumaDuration.label
      : options.selectedEngineId === 'kling-v4' ? options.effectiveDurationSec
      : options.selectedEngineId === 'luma-ray-3-2'
        ? toLumaRay2DurationLabel(options.effectiveDurationSec) ??
          options.form.durationOption ??
          options.effectiveDurationSec
        : options.form.durationOption ?? options.effectiveDurationSec;
  const shouldSendDuration = !options.capability || Boolean(options.capability.duration || options.capability.frames);
  const resolution = workspaceGenerateResolution(options);
  const shouldSendFps =
    !options.capability ||
    (Array.isArray(options.capability.fps) ? options.capability.fps.length > 0 : typeof options.capability.fps === 'number');
  const seedNumber =
    typeof options.form.seed === 'number' && Number.isFinite(options.form.seed)
      ? Math.trunc(options.form.seed)
      : undefined;
  const cameraFixed = typeof options.form.cameraFixed === 'boolean' ? options.form.cameraFixed : undefined;
  const safetyChecker = typeof options.form.safetyChecker === 'boolean' ? options.form.safetyChecker : undefined;
  const supportsSeed = options.isSeedance || schemaSupportsField(options.inputSchema, 'seed', requestMode);
  const supportsCameraFixed =
    options.isSeedance || schemaSupportsField(options.inputSchema, 'camera_fixed', requestMode);
  const supportsSafetyChecker =
    options.isSeedance || schemaSupportsField(options.inputSchema, 'enable_safety_checker', requestMode);

  const payload: WorkspaceGeneratePayload = {
    engineId: options.selectedEngineId,
    prompt: (options.selectedEngineId === 'kling-v4' && options.multiPromptPayload?.length) || options.form.operation && !schemaSupportsField(options.inputSchema, 'prompt', requestMode) ? '' : options.trimmedPrompt,
    mode: options.submissionMode,
    ...(options.form.operation ? { operation: options.form.operation } : {}),
    ...((options.form.operation === 'kling-edit' || isH3SourceOperation(options.form.operation) || isFluxLtxSourceOperation(options.form.operation)
      || (isHappyWanEngineId(options.selectedEngineId) && requestMode === 'v2v')) ? {} : { durationSec: resolvedDurationSeconds }),
    ...((options.form.operation === 'flux-draft-enhance' || (options.form.engineId === 'luma-ray-3-2' && requestMode === 'extend')) && options.form.extraInputValues.source_job_id ? {sourceJobId:String(options.form.extraInputValues.source_job_id),...(options.form.extraInputValues.source_output_id ? {sourceOutputId:String(options.form.extraInputValues.source_output_id)} : {})} : {}),
    membershipTier: 'Member',
    payment: { mode: options.paymentMode },
    ...(options.creatorCreditsOnly ? { creatorCreditsOnly: true } : {}),
    cfgScale: !isKlingV4FalQueueEngineId(options.selectedEngineId) && typeof options.cfgScale === 'number' ? options.cfgScale : undefined,
    ...(options.selectedEngineId.startsWith('sora-2')
      ? { variant: options.selectedEngineId === 'sora-2-pro' ? 'sora2pro' : 'sora2' }
      : {}),
    ...(shouldSendDuration ? { durationOption: resolvedDurationLabel } : {}),
    ...(shouldSendDuration && options.form.numFrames != null ? { numFrames: options.form.numFrames } : {}),
    ...(resolution ? { resolution } : {}),
    ...(shouldSendFps ? { fps: options.form.fps } : {}),
    ...(shouldSendAspectRatio ? { aspectRatio: options.form.aspectRatio } : {}),
    ...(options.supportsNegativePrompt && options.trimmedNegativePrompt
      ? { negativePrompt: options.trimmedNegativePrompt }
      : {}),
    ...(options.supportsAudioToggle ? { audio: options.form.audio } : {}),
    ...(options.inputsPayload ? { inputs: options.inputsPayload } : {}),
    ...(options.primaryImageUrl ? { imageUrl: options.primaryImageUrl } : {}),
    ...(options.primaryAudioUrl ? { audioUrl: options.primaryAudioUrl } : {}),
    ...(options.referenceImageUrls.length ? { referenceImages: options.referenceImageUrls } : {}),
    ...(options.endImageUrl ? { endImageUrl: options.endImageUrl } : {}),
    ...(Object.keys(options.extraInputValues).length ? { extraInputValues: options.extraInputValues } : {}),
    ...(options.multiPromptPayload && options.multiPromptPayload.length ? { multiPrompt: options.multiPromptPayload } : {}),
    ...(isKlingV4FalQueueEngineId(options.selectedEngineId) && options.klingElementsPayload ? { elements: options.klingElementsPayload } : {}),
    ...(options.supportsKlingV3Controls
      ? {
          shotType: options.activeMode === 'i2v' ? 'customize' : options.shotType,
          ...(options.supportsKlingV3VoiceControl && options.voiceIds.length ? { voiceIds: options.voiceIds } : {}),
          ...(options.voiceControlEnabled ? { voiceControl: true } : {}),
          ...(options.klingElementsPayload ? { elements: options.klingElementsPayload } : {}),
        }
      : {}),
    ...(supportsSeed && typeof seedNumber === 'number' ? { seed: seedNumber } : {}),
    ...(supportsCameraFixed && typeof cameraFixed === 'boolean' ? { cameraFixed } : {}),
    ...(supportsSafetyChecker && typeof safetyChecker === 'boolean' ? { safetyChecker } : {}),
    idempotencyKey: options.localKey,
    batchId: options.batchId,
    groupId: options.batchId,
    iterationIndex: options.iterationIndex,
    iterationCount: options.iterationCount,
    localKey: options.localKey,
    message: options.friendlyMessage,
    etaSeconds: options.etaSeconds,
    etaLabel: options.etaLabel,
    visibility: 'private',
    indexable: false,
    ...(!isKlingV4FalQueueEngineId(options.selectedEngineId) && typeof options.form.loop === 'boolean' ? { loop: options.form.loop } : {}),
  };

  return {
    payload,
    resolvedDurationSeconds,
  };
}
