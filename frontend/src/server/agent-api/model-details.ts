import { VIDEO_IMAGE_ROLE_GUIDE } from '@/lib/video-image-intent';
import { isKlingImageV4EngineId } from '@/lib/image/kling-image-v4';
import { NANO_BANANA_3_ENGINE_ID } from '@/lib/image/nano-banana-3';
import { isKlingV4FalQueueEngineId } from '@/lib/kling-v4-family';
import { resolveMediaFieldMinDuration } from '@/lib/media-field-constraints';
import { isWan3EngineId } from '@/lib/wan3-pricing';
import { hasPromptDirectedNativeAudio } from '@/lib/prompt-directed-audio';
import { isGptImage26EngineId } from '@/lib/image/gptImage26';
import { klingOwnedElementsProperty } from '@/lib/kling-owned-elements';
import { resolveVideoOperationEngine } from '@/lib/video-operation';
import {videoWorkflowPreference} from '@/lib/video-workflow-review';
import {videoDurationPolicy,videoWorkflowNotices,videoInheritsSourceFraming} from '@/lib/video-workflow-capabilities';
import { seedanceWorkflowCandidate } from './seedance-workflow-capabilities';
import { seedanceWorkflowDiscovery } from './seedance-workflow-discovery';
import { agentSeedanceWorkflowEnabled } from './seedance-workflow';
import type { EngineCaps, EngineInputField, EngineModeUiCaps } from '@/types/engines';
import { isGptImageFamilyEngineId } from '@/lib/image/gptImage2';
import type { ImageGenerationMode } from '@/types/image-generation';
import { isLumaRay2EngineId } from '@/lib/luma-ray2';
import {
  getAspectRatioOptions,
  getDefaultResolution,
  getImageCountConstraints,
  getResolutionOptions,
} from '@/lib/image/inputSchema';

import { supportsImageOnlyReferenceBudget } from './project-budget-references';
import { AgentApiError } from './errors';
import { getAgentModelGuidance, getAgentModelEditorialGuidance, type AgentModelGuidance } from './model-guidance';
import { isAgentModelRecommendationEligible } from './model-editorial-policy';
import {
  getAgentModelPromptingSources,
  type AgentModelPromptingSource,
} from './model-prompting-sources';
import {
  listPublicAgentCatalogEngines,
  type AgentModelCatalogDeps,
  type AgentPublicCatalogEngine,
} from './model-catalog';
import type {
  AgentGenerationMode,
  AgentModelAudioPolicy,
  AgentModelDetails,
  AgentModelDurationDetails,
  AgentModelModeDetails,
  AgentModelSettingDetails,
  AgentModelReferenceFieldDetails,
} from './types';
import type { CanonicalGenerationReferenceRole } from './generation-types';
import { toEngineGenerationMode } from './generation-mode-aliases';
import { getRuntimeModelById, type RuntimeModelEntry } from '@/config/model-runtime';
import type { AgentModelAccessContext } from './model-catalog';
import { normalizeVideoDurationOption } from '@/server/video-generation/execution-constraints';
import { resolveEngineMediaFieldConstraint } from '@/lib/media-field-constraints';
import { isNanoBanana3OwnedReferenceMimeType } from './reference-media-policy';

export type AgentModelDetailsDeps = AgentModelCatalogDeps & {
  seedanceWorkflowAvailability?(): { mcp: boolean; web: boolean };
  getGuidance?(engineId: string): AgentModelGuidance | null;
  getPromptingSources?(engineId: string): readonly AgentModelPromptingSource[];
  resolveRuntimeModel?(engineId: string): RuntimeModelEntry | null;
  resolveRuntimeSuccessor?(model: RuntimeModelEntry): RuntimeModelEntry | null;
};

function isReferenceField(
  field: EngineInputField,
): field is EngineInputField & { type: AgentModelReferenceFieldDetails['type'] } {
  return field.type === 'image' || field.type === 'video' || field.type === 'audio';
}

function applicableToMode(field: EngineInputField, mode: AgentGenerationMode, engineId: string): boolean {
  return !field.modes?.length || field.modes.includes(toEngineGenerationMode(engineId, mode));
}

function canonicalRolesForReferenceField(
  fieldId: string,
  mode: AgentGenerationMode,
): readonly CanonicalGenerationReferenceRole[] {
  if (fieldId === 'mask_url') return ['mask'];
  if (fieldId === 'audio_url' && mode === 'a2v') return ['source'];
  if (fieldId === 'video_url' || fieldId === 'extension_source_videos') return ['source'];
  if (fieldId === 'video_urls') return mode === 'extend' ? ['source'] : ['reference'];
  if (fieldId === 'middle_image_url') return ['middle_frame'];
  if (fieldId === 'first_frame_url') return ['first_frame'];
  if (fieldId === 'last_frame_url' || fieldId === 'end_image_url') return ['last_frame'];
  if (fieldId === 'start_image_url') return ['first_frame'];
  if (fieldId === 'image_url') {
    if (mode === 'a2v' || mode === 'ref2v') return ['first_frame'];
    if (mode === 'v2v' || mode === 'reframe') return ['reference'];
    if (mode === 'i2v' || mode === 'i2v_standard') return ['source', 'first_frame'];
  }
  return ['reference'];
}

function requiresOwnedReferenceAsset(
  roles: readonly CanonicalGenerationReferenceRole[],
  mode: AgentGenerationMode,
  engineId: string,
  engine: EngineCaps,
): boolean {
  if(isKlingV4FalQueueEngineId(engineId) || isGptImage26EngineId(engineId))return true;
  const ownedAssetModes = engine.inputSchema?.constraints?.ownedAssetModes;
  if (Array.isArray(ownedAssetModes) && ownedAssetModes.includes(toEngineGenerationMode(engineId, mode))) {
    return true;
  }
  return roles.includes('source') && (
    mode === 'a2v'
    || mode === 'retake'
    || mode === 'reframe'
    || (mode === 'v2v' && (isLumaRay2EngineId(engineId) || engineId === 'luma-ray-3-2'))
  );
}

function conditionalOwnedReferenceAsset(
  roles: readonly CanonicalGenerationReferenceRole[],
  mode: AgentGenerationMode,
  engineId: string,
): AgentModelReferenceFieldDetails['assetRequiredWhen'] | null {
  return isGptImageFamilyEngineId(engineId)
    && mode === 'i2i'
    && !roles.includes('mask')
    ? Object.freeze({ setting: 'resolution' as const, values: Object.freeze(['auto']) })
    : null;
}

function projectReferenceDuration(
  engine: EngineCaps,
  field: EngineInputField,
  mode: AgentGenerationMode,
): AgentModelReferenceFieldDetails['durationSec'] | null {
  if (field.type !== 'video' && field.type !== 'audio') return null;
  const minDurationSec = resolveMediaFieldMinDuration(field, toEngineGenerationMode(engine.id, mode));
  const combinedModes = engine.inputSchema?.constraints?.combinedDurationModes;
  const combinedLimitsApply = !Array.isArray(combinedModes)
    || combinedModes.includes(toEngineGenerationMode(engine.id, mode));
  const combinedMax = !combinedLimitsApply ? undefined : field.type === 'video'
    ? engine.inputSchema?.constraints?.maxCombinedVideoDurationSec
    : engine.inputSchema?.constraints?.maxCombinedAudioDurationSec;
  if (
    typeof minDurationSec !== 'number'
    && typeof field.maxDurationSec !== 'number'
    && typeof combinedMax !== 'number'
  ) return null;
  return Object.freeze({
    min: typeof minDurationSec === 'number' ? minDurationSec : null,
    max: typeof field.maxDurationSec === 'number' ? field.maxDurationSec : null,
    combinedMax: typeof combinedMax === 'number' ? combinedMax : null,
  });
}

function projectReferences(
  engine: EngineCaps,
  mode: AgentGenerationMode,
): readonly AgentModelReferenceFieldDetails[] {
  const fields = [
    ...(engine.inputSchema?.required ?? []).map((field) => ({ field, required: true })),
    ...(engine.inputSchema?.optional ?? []).map((field) => ({ field, required: false })),
  ];
  return Object.freeze(fields.flatMap(({ field, required }) => {
    if (!isReferenceField(field) || !applicableToMode(field, mode, engine.id)) return [];
    const roles = canonicalRolesForReferenceField(field.id, mode);
    const description = mode === 'fl2v' && roles.includes('last_frame')
      ? [field.description, 'Use a different image from first_frame.'].filter(Boolean).join(' ')
      : field.description;
    const assetRequiredWhen = conditionalOwnedReferenceAsset(roles, mode, engine.id);
    const durationSec = projectReferenceDuration(engine, field, mode);
    const mediaConstraint = resolveEngineMediaFieldConstraint({ engine, field });
    const nano3OwnedImage = engine.id === NANO_BANANA_3_ENGINE_ID && field.type === 'image';
    const acceptedMimeTypes = nano3OwnedImage
      ? mediaConstraint.acceptedMimeTypes.filter(isNanoBanana3OwnedReferenceMimeType)
      : mediaConstraint.acceptedMimeTypes;
    const acceptedFileExtensions = nano3OwnedImage
      ? mediaConstraint.acceptedFileExtensions.filter(ext => isNanoBanana3OwnedReferenceMimeType(`image/${ext}`))
      : mediaConstraint.acceptedFileExtensions;
    const minImageSidePx = field.type === 'image' ? engine.inputSchema?.constraints?.minImageSidePx : undefined;
    return [Object.freeze({
      type: field.type,
      ...(description ? { description } : {}),
      roles: Object.freeze([...roles]),
      assetRequired: (field.type === 'image' && isWan3EngineId(engine.id))
        || requiresOwnedReferenceAsset(roles, mode, engine.id, engine) || durationSec !== null || Boolean(field.imageAspectRatio),
      ...(field.imageAspectRatio ? { imageAspectRatio: Object.freeze({ ...field.imageAspectRatio }) } : {}),
      ...(typeof minImageSidePx === 'number' && minImageSidePx > 0 ? { minImageSidePx } : {}),
      ...(assetRequiredWhen ? { assetRequiredWhen } : {}),
      ...(durationSec ? { durationSec } : {}),
      ...(mediaConstraint.maxSizeMB ? { maxSizeMB: mediaConstraint.maxSizeMB } : {}),
      ...(acceptedMimeTypes.length ? { acceptedMimeTypes: Object.freeze([...acceptedMimeTypes]) } : {}),
      ...(acceptedFileExtensions.length ? { acceptedFileExtensions: Object.freeze([...acceptedFileExtensions]) } : {}),
      required: field.requiredInModes
        ? field.requiredInModes.includes(toEngineGenerationMode(engine.id, mode))
        : required,
      min: field.minCount ?? null,
      max: field.maxCount ?? null,
    })];
  }));
}

function projectReferenceRequirement(engine: EngineCaps, mode: AgentGenerationMode): AgentModelModeDetails['referenceRequirement'] | undefined {
  if (mode !== 'i2v' && mode !== 'ref2v') return undefined;
  const requiredFields = engine.inputSchema?.constraints?.atLeastOneReferenceField;
  if (!Array.isArray(requiredFields)) return undefined;
  const alternatives = [...(engine.inputSchema?.required ?? []), ...(engine.inputSchema?.optional ?? [])]
    .filter((field) => requiredFields.includes(field.id) && applicableToMode(field, mode, engine.id))
    .flatMap((field): Array<{ type: 'image' | 'video' | 'audio'; roles: readonly CanonicalGenerationReferenceRole[] } | { setting: string }> => {
      if (isReferenceField(field)) return [{ type: field.type, roles: Object.freeze([...canonicalRolesForReferenceField(field.id, mode)]) }];
      const setting = CANONICAL_SETTING_BY_FIELD_ID[field.id];
      return setting ? [{ setting }] : [];
    });
  return alternatives.length ? Object.freeze({ min: 1, alternatives: Object.freeze(alternatives.map((alternative) => Object.freeze(alternative))) }) : undefined;
}

function projectGuidance(
  guidance: AgentModelGuidance | null,
  includeEvidence = true,
): AgentModelGuidance | null {
  if (!guidance) return null;
  return Object.freeze({
    engineId: guidance.engineId,
    strengths: Object.freeze([...guidance.strengths]),
    bestFor: Object.freeze([...guidance.bestFor]),
    considerations: Object.freeze([...guidance.considerations]),
    evidenceUrls: Object.freeze(includeEvidence ? [...guidance.evidenceUrls] : []),
    reviewedAt: guidance.reviewedAt,
    ...(guidance.sourceAssessments === undefined ? {} : {sourceAssessments: Object.freeze(guidance.sourceAssessments.map(assessment=>Object.freeze({...assessment})))}),
  });
}

function projectPromptingSources(
  sources: readonly AgentModelPromptingSource[],
  publicModes: readonly AgentGenerationMode[],
): readonly AgentModelPromptingSource[] {
  const publicModeSet = new Set<AgentGenerationMode>(publicModes);
  return Object.freeze(sources.flatMap((source) => {
    const modes = source.modes.filter((mode) => publicModeSet.has(mode));
    if (!modes.length) return [];
    return [Object.freeze({
      id: source.id,
      kind: source.kind,
      provider: source.provider,
      title: source.title,
      url: source.url,
      modes: Object.freeze([...modes]),
      reviewedAt: source.reviewedAt,
    })];
  }));
}

function projectDuration(caps: EngineModeUiCaps, engine: EngineCaps): AgentModelDurationDetails | null {
  if (!caps.duration) return null;
  if ('options' in caps.duration) {
    const options = caps.duration.options
      .map(normalizeVideoDurationOption)
      .filter((value): value is number => typeof value === 'number');
    return Object.freeze({
      options: Object.freeze(options),
      range: null,
    });
  }
  return Object.freeze({
    options: null,
    range: Object.freeze({ min: caps.duration.min, max: engine.maxDurationSec }),
  });
}

function projectAudio(caps: EngineModeUiCaps, engine: EngineCaps, mode: string): AgentModelAudioPolicy {
  if (!engine.audio) return 'unavailable';
  if (hasPromptDirectedNativeAudio(engine, mode)) return 'always_generated';
  return caps.audioToggle === true ? 'optional' : 'always_generated';
}

const CANONICAL_SETTING_BY_FIELD_ID: Readonly<Record<string, string>> = Object.freeze({
  keep_audio: 'keepAudio',
  safety_tolerance: 'safetyTolerance',
  audio_setting: 'audioSetting',
  person_generation: 'personGeneration',
  compression_quality: 'compressionQuality',
  prompt_audio_direction: 'promptAudioDirection',
  prompt_camera_direction: 'promptCameraDirection',
  prompt_edit_instruction: 'promptEditInstruction',
  camera_fixed: 'cameraFixed',
  cfg_scale: 'cfgScale',
  context: 'contextSec',
  edit_depth_blur: 'editDepthBlur',
  file_url: 'documentUrl',
  web_url: 'webpageUrl',
  enable_prompt_expansion: 'enablePromptExpansion',
  extend_direction: 'extendDirection',
  edit_face: 'editFace',
  edit_control_mode: 'editControlMode',
  edit_pose_mode: 'editPoseMode',
  edit_depth_mode: 'editDepthMode',
  edit_normals_mode: 'editNormalsMode',
  edit_trajectory_mode: 'editTrajectoryMode',
  edit_face_mode: 'editFaceMode',
  edit_keyframe_indexes: 'editKeyframeIndexes',
  reasoning_level: 'reasoningLevel',
  keyframe_indexes: 'keyframeIndexes',
  edit_normals_augmentation: 'editNormalsAugmentation',
  edit_pose_strength: 'editPoseStrength',
  edit_strength: 'editStrength',
  edit_trajectory_sparsity: 'editTrajectorySparsity',
  enable_safety_checker: 'safetyChecker',
  enable_web_search: 'enableWebSearch',
  exr_export: 'exrExport',
  guidance_scale: 'guidanceScale',
  grid_position_x: 'reframeGridPositionX',
  grid_position_y: 'reframeGridPositionY',
  hdr: 'hdr',
  image_height: 'imageHeight',
  image_width: 'imageWidth',
  limit_generations: 'limitGenerations',
  loop: 'loop',
  mode: 'modifyStrength',
  multi_prompt: 'multiPrompt',
  negative_prompt: 'negativePrompt',
  output_format: 'outputFormat',
  output_compression: 'outputCompression',
  prompt_expansion_mode: 'promptExpansionMode',
  enhance_realism: 'enhanceRealism',
  middle_frame_time: 'middleFrameTime',
  reference_order: 'referenceOrder',
  quality: 'quality',
  complexity: 'complexity',
  background: 'background',
  retake_mode: 'retakeMode',
  seed: 'seed',
  shot_type: 'shotType',
  source_position_h_norm: 'sourcePositionHeight',
  source_position_w_norm: 'sourcePositionWidth',
  source_position_x_norm: 'sourcePositionX',
  source_position_y_norm: 'sourcePositionY',
  start_time: 'startTimeSec',
  style: 'style',
  thinking_level: 'thinkingLevel',
  max_output_tokens: 'maxOutputTokens',
  system_instruction: 'systemInstruction',
  enable_image_search: 'enableImageSearch',
  x_end: 'cropEndX',
  x_start: 'cropStartX',
  y_end: 'cropEndY',
  y_start: 'cropStartY',
});

function projectSettings(
  engine: EngineCaps,
  mode: AgentGenerationMode,
): readonly AgentModelSettingDetails[] {
  const fields = [
    ...(engine.inputSchema?.required ?? []).map((field) => ({ field, required: true })),
    ...(engine.inputSchema?.optional ?? []).map((field) => ({ field, required: false })),
  ];
  return Object.freeze(fields.flatMap(({ field, required }) => {
    const key = field.id === 'mode'
      ? mode === 'extend' ? 'extendPosition' : 'modifyStrength'
      : CANONICAL_SETTING_BY_FIELD_ID[field.id];
    if (!key || isReferenceField(field) || !applicableToMode(field, mode, engine.id)) return [];
    if (!['boolean', 'number', 'text', 'enum'].includes(field.type)) return [];
    // Canonical safety controls are booleans, including historical schemas
    // whose provider enum encoded true/false as strings.
    const booleanSafetyEnum = key === 'safetyChecker' && field.type === 'enum'
      && Boolean(field.values?.length) && field.values!.every(value => value === 'true' || value === 'false');
    const defaultValue = booleanSafetyEnum && (field.default === 'true' || field.default === 'false')
      ? field.default === 'true' : field.default;
    return [Object.freeze({
      key,
      ...(field.description ? { description: field.description } : {}),
      type: field.id === 'multi_prompt'
        ? 'multi_prompt'
        : booleanSafetyEnum ? 'boolean'
          : field.type === 'enum' && !field.values?.length ? 'text'
            : field.type as AgentModelSettingDetails['type'],
      required: field.requiredInModes
        ? field.requiredInModes.includes(toEngineGenerationMode(engine.id, mode))
        : required,
      values: field.values?.length ? Object.freeze(field.values.map(value => booleanSafetyEnum ? value === 'true' : value)) : null,
      min: typeof field.min === 'number' ? field.min : null,
      max: typeof field.max === 'number' ? field.max : null,
      ...(field.type === 'number' && typeof field.step === 'number' && Number.isFinite(field.step)
        ? { step: field.step } : {}),
      default: typeof defaultValue === 'string'
        || typeof defaultValue === 'number'
        || typeof defaultValue === 'boolean'
        ? defaultValue
        : null,
    })];
  }));
}

function projectImageSize(engine: EngineCaps): AgentModelModeDetails['imageSize'] {
  const source = engine.inputSchema?.constraints?.imageSize;
  if (!source || typeof source !== 'object' || Array.isArray(source)) return undefined;
  const keys = ['multipleOf', 'minPixels', 'maxPixels', 'maxEdge', 'maxAspectRatio'] as const;
  const projected: Partial<Record<(typeof keys)[number], number>> = {};
  for (const key of keys) {
    const value = (source as Record<string, unknown>)[key];
    if (typeof value === 'number' && Number.isFinite(value)) projected[key] = value;
  }
  return Object.keys(projected).length ? Object.freeze(projected) : undefined;
}

function projectBaseSettings(details: Pick<AgentModelModeDetails, 'durationPolicy' | 'duration' | 'resolutions' | 'aspectRatios' | 'fps' | 'audio'>): readonly AgentModelSettingDetails[] {
  const controls: AgentModelSettingDetails[] = [];
  const setting = (key: string, type: AgentModelSettingDetails['type'], values: AgentModelSettingDetails['values'] = null): AgentModelSettingDetails =>
    ({key, type, required: false, values, min: null, max: null, default: null});
  if (details.durationPolicy === 'requested' && details.duration) controls.push({
    ...setting('durationSec', 'number', details.duration.options),
    min: details.duration.range?.min ?? null, max: details.duration.range?.max ?? null, step: 1,
  });
  if (details.resolutions.length) controls.push(setting('resolution', 'enum', details.resolutions));
  if (details.aspectRatios.length) controls.push(setting('aspectRatio', 'enum', details.aspectRatios));
  if (details.fps.length) controls.push(setting('fps', 'number', details.fps));
  if (details.audio === 'optional') controls.push(setting('audio', 'boolean'));
  // Null defaults preserve callers' existing default ownership. These entries
  // identify canonical request keys; they never expose provider field aliases.
  return Object.freeze(controls.map(control => Object.freeze(control)));
}

// Callers own authorization and model/mode eligibility; this projects canonical facts only.
export function projectAgentModelModeDetails(
  candidate: Pick<AgentPublicCatalogEngine, 'engine' | 'surface' | 'modeCaps'>,
  mode: AgentGenerationMode,
  includeOperations = true,
): AgentModelModeDetails {
  const caps = candidate.modeCaps[mode];
  if (!caps) {
    throw new AgentApiError('ENGINE_UNAVAILABLE', 'This MaxVideoAI model is not currently available.');
  }
  const fps = caps.fps === undefined ? [] : Array.isArray(caps.fps) ? caps.fps : [caps.fps];
  const isImage = candidate.surface === 'image';
  const imageMode = mode as ImageGenerationMode;
  const imageResolutions = isImage ? getResolutionOptions(candidate.engine, imageMode) : [];
  const imageSize = isImage && imageResolutions.includes('custom') ? projectImageSize(candidate.engine) : undefined;
  const outputCount = isImage
    ? getImageCountConstraints(candidate.engine, imageMode)
    : { min: 1, max: 1, defaultValue: 1 };
  const sourceDerivedVideo = !isImage && (
    (isLumaRay2EngineId(candidate.engine.id) && mode === 'v2v')
    || mode === 'reframe'
    || mode === 'a2v'
  );
  const videoResolutions = caps.resolution?.length
    ? [...caps.resolution]
    : sourceDerivedVideo || !caps.resolution?.length
      ? candidate.engine.resolutions.filter((value) => value !== 'auto').slice(0, 1)
      : [];
  const referenceRequirement = projectReferenceRequirement(candidate.engine, mode);
  const inheritsSourceFraming = videoInheritsSourceFraming(candidate.engine, mode as import('@/types/engines').Mode);
  const baseControls = {
    durationPolicy: isImage ? 'requested' : videoDurationPolicy(candidate.engine,mode as import('@/types/engines').Mode,caps),
    duration: projectDuration(caps, candidate.engine),
    resolutions: Object.freeze(isImage
      ? imageResolutions.length ? imageResolutions : [getDefaultResolution(candidate.engine, imageMode)]
      : videoResolutions),
    aspectRatios: Object.freeze(isImage
      ? getAspectRatioOptions(candidate.engine, imageMode)
      : [...(caps.aspectRatio ?? [])]),
    fps: Object.freeze([...fps]),
    audio: projectAudio(caps, candidate.engine, toEngineGenerationMode(candidate.engine.id, mode)),
  } as const;
  return Object.freeze({
    mode,
    ...(includeOperations && candidate.engine.operationCaps ? { operations: Object.values(candidate.engine.operationCaps).filter(operation => operation.mode === mode).map(operation => {
      const engine = resolveVideoOperationEngine(candidate.engine, mode as import('@/types/engines').Mode, operation.operation);
      return { operation: operation.operation, label: operation.label, ...(operation.operation === 'kling-edit' || operation.operation === 'kling-reference' ? { elements: klingOwnedElementsProperty } : {}), promptRequired: operation.promptRequired,
        ...projectAgentModelModeDetails({ ...candidate, engine, modeCaps: { ...candidate.modeCaps, ...engine.modeCaps } }, mode, false) };
    }) } : {}),
    ...baseControls,
    ...(inheritsSourceFraming ? { inheritsSourceFraming: true as const } : {}),
    ...(candidate.engine.id==='flux-3-draft' && mode==='v2v' ? {sourceGeneration:{required:true as const,requestField:'sourceJobId' as const,outputField:'sourceOutputId' as const,studioReferenceRole:'source' as const,outputAssembly:'unverified' as const,description:'Select an owned completed native FLUX Draft with its paired cache. No cache URL is accepted. Missing cache, invalidated cache and unqualified Draft Extend are unavailable for Enhance; the Draft remains usable. Unknown cache expiry alone is allowed. Exact measured duration up to 21 seconds is the application customer quantity; 1080p with audio, earlier Draft charge separate.'}} : {}),
    ...(candidate.engine.id === 'luma-ray-3-2' && mode === 'extend' ? { sourceGeneration: {
      required: true as const, requestField: 'sourceJobId' as const, outputField: 'sourceOutputId' as const,
      studioReferenceRole: 'source' as const, outputAssembly: 'unverified' as const,
      description: 'Select your completed direct Ray 3.2 generation. Use its application job ID from recent generations, never a provider ID or URL. Studio requires one attached owned source or ready project output. Eligibility is rechecked before spending; five new seconds do not establish the full artifact duration.',
    } } : {}),
    ...(videoWorkflowPreference(candidate.engine.id,mode) ? {editorialPreference:videoWorkflowPreference(candidate.engine.id,mode)} : {}),
    ...(videoWorkflowNotices(candidate.engine.id,mode).length ? {notices:videoWorkflowNotices(candidate.engine.id,mode)} : {}),
    ...(caps.extensionOutput ? {extensionOutput:caps.extensionOutput} : {}),
    outputCount: Object.freeze({
      min: outputCount.min,
      max: outputCount.max,
      default: outputCount.defaultValue,
      ...(isKlingImageV4EngineId(candidate.engine.id)
        ? { description: 'One output makes a single image. Choose 2–10 for one related Image Set returned in order.' } : {}),
    }),
    settings: Object.freeze([...projectBaseSettings(baseControls).filter(setting => !(inheritsSourceFraming && setting.key === 'aspectRatio')), ...projectSettings(candidate.engine, mode),
      ...(candidate.engine.id.startsWith('seedance-2-') && caps.duration && 'options' in caps.duration && caps.duration.options.includes('auto')
        ? [{key: 'durationOption', type: 'enum' as const, required: false, values: Object.freeze(['auto']), min: null, max: null, default: null}]
        : []),
    ]),
    ...(imageSize ? { imageSize } : {}),
    references: projectReferences(candidate.engine, mode),
    ...(supportsImageOnlyReferenceBudget(candidate.engine.id, mode) ? { imageOnlyBudgetRole: 'reference_image' as const } : {}),
    ...((candidate.engine.id === 'kling-v4' && ['ref2v','v2v'].includes(mode)) || (candidate.engine.id === 'kling-v4-flash' && mode === 'ref2v') ? {subjects:{max:7 as const,maxVideo:mode==='ref2v'?3 as const:0 as const,maxVoiced:candidate.engine.id === 'kling-v4' && mode==='ref2v'?3 as const:0 as const,voiceBinding:'unavailable' as const,identity:'owned_reference_slots' as const,imageViews:{min:1 as const,max:3 as const}}} : {}),
    ...(referenceRequirement ? { referenceRequirement } : {}),
  });
}

function listPublicCandidates(
  engineId: string,
  deps?: AgentModelDetailsDeps,
  access?: AgentModelAccessContext,
): Promise<readonly AgentPublicCatalogEngine[]> {
  return deps
    ? listPublicAgentCatalogEngines(deps, { exactId: engineId, access })
    : listPublicAgentCatalogEngines(undefined, { exactId: engineId, access });
}

function resolveDetailsRuntimeModel(
  engineId: string,
  deps?: AgentModelDetailsDeps,
): RuntimeModelEntry | null {
  return (deps?.resolveRuntimeModel ?? getRuntimeModelById)(engineId);
}

function resolveDetailsRuntimeSuccessor(
  runtime: RuntimeModelEntry,
  deps?: AgentModelDetailsDeps,
): RuntimeModelEntry | null {
  if (deps?.resolveRuntimeSuccessor) return deps.resolveRuntimeSuccessor(runtime);
  const resolveRuntimeModel = deps?.resolveRuntimeModel ?? getRuntimeModelById;
  return (runtime.successorId ? resolveRuntimeModel(runtime.successorId) : null)
    ?? (runtime.publicTargetId ? resolveRuntimeModel(runtime.publicTargetId) : null);
}

function projectRetiredModelIdentity(
  runtime: RuntimeModelEntry,
  deps?: AgentModelDetailsDeps,
): AgentModelDetails | null {
  const surface = runtime.category === 'video' || runtime.category === 'image'
    ? runtime.category
    : null;
  if (runtime.lifecycle !== 'retired' || !surface || !runtime.label?.trim()) return null;
  const successor = resolveDetailsRuntimeSuccessor(runtime, deps);
  if (!successor) return null;
  return Object.freeze({
    id: runtime.id,
    label: runtime.label,
    slug: runtime.slug,
    surface,
    availability: 'retired',
    generationEnabled: false,
    lifecycle: 'retired',
    successor: Object.freeze({ id: successor.id, slug: successor.slug }),
    recommendedByDefault: false,
    prelaunch: false,
    modes: Object.freeze([]),
    guidance: null,
    promptingSources: Object.freeze([]),
    links: Object.freeze({ model: null, pricing: null, examples: null }),
    catalogUpdatedAt: null,
  });
}

export async function getAgentModelDetails(
  engineId: string,
  deps?: AgentModelDetailsDeps,
  access?: AgentModelAccessContext,
): Promise<AgentModelDetails> {
  const requestedRuntime = resolveDetailsRuntimeModel(engineId, deps);
  const retiredIdentity = requestedRuntime
    ? projectRetiredModelIdentity(requestedRuntime, deps)
    : null;
  if (retiredIdentity) return retiredIdentity;
  if (requestedRuntime?.lifecycle === 'retired') {
    throw new AgentApiError('ENGINE_UNAVAILABLE', 'This MaxVideoAI model is not currently available.');
  }

  const candidates = await listPublicCandidates(engineId, deps, access);
  const candidate = candidates.find((entry) => entry.engine.id === engineId);
  if (!candidate) {
    throw new AgentApiError('ENGINE_UNAVAILABLE', 'This MaxVideoAI model is not currently available.');
  }

  const runtime = resolveDetailsRuntimeModel(candidate.engine.id, deps);
  const successor = runtime ? resolveDetailsRuntimeSuccessor(runtime, deps) : null;
  const prelaunch = runtime?.publication.app.published === false
    && access?.allowedPrelaunchModelIds.has(candidate.engine.id) === true;
  const guidance = projectGuidance(
    (deps?.getGuidance ?? getAgentModelGuidance)(candidate.engine.id),
    !prelaunch,
  );
  const promptingSources = projectPromptingSources(
    (deps?.getPromptingSources ?? getAgentModelPromptingSources)(candidate.engine.id),
    candidate.publicModes,
  );
  const workflowCandidate = seedanceWorkflowCandidate({ engineId: candidate.engine.id, seedanceWorkflow: { step: 'draft' } }, candidate);
  const workflowAvailability = deps?.seedanceWorkflowAvailability?.() ?? { mcp: agentSeedanceWorkflowEnabled(), web: agentSeedanceWorkflowEnabled() };
  const examples = guidance?.evidenceUrls.find((url) => new URL(url).pathname.includes('/examples/')) ?? null;
  return Object.freeze({
    id: candidate.engine.id,
    label: candidate.engine.label,
    slug: runtime?.slug ?? candidate.engine.id,
    surface: candidate.surface,
    availability: candidate.engine.availability,
    generationEnabled: candidate.generationEnabled,
    lifecycle: runtime?.lifecycle ?? 'current',
    successor: successor ? Object.freeze({ id: successor.id, slug: successor.slug }) : null,
    recommendedByDefault: isAgentModelRecommendationEligible(candidate.engine.id, runtime?.lifecycle),
    prelaunch,
    modes: Object.freeze(candidate.publicModes.map((mode) => projectAgentModelModeDetails(candidate, mode))),
    ...(candidate.surface === 'video' && candidate.publicModes.some(mode => ['i2v', 'ref2v', 'fl2v'].includes(mode))
      ? { videoImageGuidance: VIDEO_IMAGE_ROLE_GUIDE } : {}),
    guidance,
    editorialGuidance: getAgentModelEditorialGuidance(candidate.engine.id),
    promptingSources,
    links: Object.freeze({
      model: prelaunch
        ? null
        : `https://maxvideoai.com/models/${encodeURIComponent(runtime?.slug ?? candidate.engine.id)}`,
      pricing: 'https://maxvideoai.com/pricing',
      examples,
    }),
    ...(candidate.engine.id === 'seedance-2-5' ? { seedanceWorkflow: { ...seedanceWorkflowDiscovery(
      workflowCandidate.publicModes,
      { mcp: candidate.generationEnabled && workflowCandidate.publicModes.length > 0 && workflowAvailability.mcp, web: candidate.generationEnabled && workflowCandidate.publicModes.length > 0 && workflowAvailability.web }),
      modeDetails: workflowCandidate.publicModes
        .map(mode => projectAgentModelModeDetails(workflowCandidate, mode)),
    } } : {}),
    catalogUpdatedAt: candidate.engine.updatedAt,
  });
}
