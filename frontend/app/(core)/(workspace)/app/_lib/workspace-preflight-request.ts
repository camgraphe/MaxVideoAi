import { isKlingV4FalQueueEngineId, isKlingV4SubjectEngineId } from '@/lib/kling-v4-family';
import { isKlingV45EngineId } from '@/lib/kling-v4-5-preview-controls';
import { isHappyWanEngineId } from '@/lib/happywan';
import { getWorkspaceKlingV4ActiveAssets, getWorkspaceKlingV4MediaError } from './workspace-kling-v4-media';
import type { KlingElementState } from '@/components/KlingElementsBuilder';
import { filterVideoOperationValues } from '@/lib/video-operation';
import type { EngineCaps, Mode, PreflightClientRequest } from '@/types/engines';
import type { FormState } from './workspace-form-state';
import type { ReferenceAsset } from './workspace-assets';
import { buildKlingElementsPayload, buildWorkspacePreflightInputs, omitUnusedMiddleFrameTime } from './workspace-generation-inputs';
import { workspaceModeSupportsRequestField } from './workspace-mode-request-fields';
import { getAlternateCreateOpeningFrame } from './workspace-multimodal-workflow';

export type WorkspacePreflightRequestOptions = {
  form: FormState;
  selectedEngine: EngineCaps;
  submissionMode: Mode;
  effectiveDurationSec: number;
  supportsAudioToggle: boolean;
  voiceControlEnabled: boolean;
  inputAssets: Record<string, (ReferenceAsset | null)[]>;
  klingElements?: KlingElementState[];
  memberTier: 'Member' | 'Plus' | 'Pro';
};

export function buildWorkspacePreflightRequest({
  form, selectedEngine, submissionMode, effectiveDurationSec, supportsAudioToggle,
  voiceControlEnabled, inputAssets, klingElements = [], memberTier,
}: WorkspacePreflightRequestOptions): PreflightClientRequest {
  const isKlingV4 = isKlingV4FalQueueEngineId(selectedEngine.id);
  const isTake = isKlingV45EngineId(selectedEngine.id);
  const elements = isKlingV4SubjectEngineId(selectedEngine.id) ? buildKlingElementsPayload({
    selectedEngineId: selectedEngine.id, submissionMode, supportsKlingV3Controls: false, klingElements,
  }) : undefined;
  if (elements && !elements.ok) throw new Error(elements.message);
  const mediaError = isKlingV4 ? getWorkspaceKlingV4MediaError({ engineId: selectedEngine.id, mode: submissionMode, inputAssets, klingElements }) : null;
  if (mediaError) throw new Error(mediaError);
  const activeAssets = isKlingV4 ? getWorkspaceKlingV4ActiveAssets(submissionMode, inputAssets, selectedEngine.id) : inputAssets;
  const allowedMedia = new Set([...(selectedEngine.inputSchema?.required ?? []), ...(selectedEngine.inputSchema?.optional ?? [])]
    .filter(field => !field.modes?.length || field.modes.includes(submissionMode)).map(field => field.id));
  const quoteAssets = form.operation || selectedEngine.id === 'luma-ray-3-2' ? Object.fromEntries(Object.entries(activeAssets).filter(([field]) => allowedMedia.has(field))) : activeAssets;
  // Max quotes need no media. URL-only public recipes still reach generation.
  const quoteInputs = selectedEngine.id === 'flux-3-max' ? [] : buildWorkspacePreflightInputs(quoteAssets);
  // Quote the same opening role that generation resolves for a lone canonical first frame.
  const opening = getAlternateCreateOpeningFrame(selectedEngine, submissionMode);
  const inputs = opening && !quoteAssets[opening.primary.id]?.some(Boolean)
    ? quoteInputs.map(input => input.slotId === opening.alternate.id ? { ...input, slotId: opening.primary.id } : input)
    : quoteInputs;
  const extraInputValues = isTake ? {} : omitUnusedMiddleFrameTime(
    selectedEngine.inputSchema, filterVideoOperationValues(selectedEngine, submissionMode, form.extraInputValues), inputs,
  );
  const capability = selectedEngine.modeCaps?.[submissionMode];
  // Match generation: the editor's frame clock is not an unsupported provider control.
  const shouldSendFps = !capability
    || (Array.isArray(capability.fps) ? capability.fps.length > 0 : typeof capability.fps === 'number');
  const shouldSendResolution = workspaceModeSupportsRequestField({
    inputSchema: selectedEngine.inputSchema,
    capability,
    fieldId: 'resolution',
    mode: submissionMode,
  });
  const shouldSendAspectRatio = workspaceModeSupportsRequestField({
    inputSchema: selectedEngine.inputSchema,
    capability,
    fieldId: 'aspect_ratio',
    mode: submissionMode,
  });
  // Duration controls retain provider enums such as "5s"; the API accepts seconds or auto.
  const durationSeconds = typeof form.durationOption === 'string'
    ? form.durationOption.trim().match(/^(\d+(?:\.\d+)?)s?$/)
    : null;
  const durationOption = isKlingV4 ? effectiveDurationSec : durationSeconds
    ? Number(durationSeconds[1])
    : form.durationOption;

  const shared: Omit<PreflightClientRequest, 'engine' | 'mode' | 'durationSec' | 'durationOption'> = {
    ...(form.operation ? { operation: form.operation } : {}),
    ...((form.operation === 'flux-draft-enhance' || (form.engineId === 'luma-ray-3-2' && submissionMode === 'extend')) && form.extraInputValues.source_job_id ? {sourceJobId:String(form.extraInputValues.source_job_id),...(form.extraInputValues.source_output_id ? {sourceOutputId:String(form.extraInputValues.source_output_id)} : {})} : {}),
    ...(shouldSendResolution
      ? { resolution: form.resolution as PreflightClientRequest['resolution'] }
      : {}),
    ...(shouldSendAspectRatio && (!isTake || submissionMode === 't2v')
      ? { aspectRatio: form.aspectRatio as PreflightClientRequest['aspectRatio'] }
      : {}),
    ...(!isTake && shouldSendFps ? { fps: form.fps } : {}),
    ...(!isKlingV4 ? { seedLocked: Boolean(form.seedLocked), loop: form.loop } : {}),
    ...(isTake ? { audio: true } : supportsAudioToggle ? { audio: form.audio } : {}),
    ...(!isTake && voiceControlEnabled ? { voiceControl: true } : {}),
    inputs,
    ...(Object.keys(extraInputValues).length ? { extraInputValues } : {}),
    ...(elements?.ok && elements.klingElementsPayload ? { elements: elements.klingElementsPayload } : {}),
    user: { memberTier },
  };
  if (isHappyWanEngineId(form.engineId) && submissionMode === 'v2v') {
    return { ...shared, engine: form.engineId, mode: 'v2v' };
  }
  return {
    ...shared,
    engine: form.engineId,
    mode: submissionMode,
    durationSec: effectiveDurationSec,
    ...(durationOption !== undefined && durationOption !== null ? { durationOption } : {}),
  };
}
